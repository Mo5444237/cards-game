from flask import Flask, jsonify, request
from flask_migrate import Migrate
import os
import uuid
from flask_sqlalchemy import SQLAlchemy
import requests
from sqlalchemy.dialects.postgresql import UUID
from data_validator import Validator
from hashlib import sha256
from sqlalchemy import text, ForeignKey
import jwt
from jwt.utils import base64url_encode
from cryptography.hazmat.primitives import serialization
from datetime import datetime, timezone, timedelta, date
from argon2 import PasswordHasher

def get_secret(secret_name, default=None):
    secret_path = get_secret_path(secret_name)
    
    if os.path.exists(secret_path):
        try:
            with open(secret_path, 'r') as file:
                return file.read().strip()
        except IOError as e:
            print(f"Could not read secret from file {secret_path}: {e}")
            
    secret_env = os.environ.get(secret_name.upper())
    if secret_env:
        return secret_env
        
    return default

def get_secret_path(secret_name):
    return os.path.join('/run/secrets/', secret_name)

def get_jwks_key():
    public_key = serialization.load_pem_public_key(JWT_PUBLIC_KEY.encode('utf-8'))

    public_numbers = public_key.public_numbers()

    def int_to_base64url(num: int) -> str:
        byte_length = (num.bit_length() + 7) // 8
        data = num.to_bytes(byte_length, "big")
        return base64url_encode(data).decode("ascii")

    n_b64 = int_to_base64url(public_numbers.n)
    e_b64 = int_to_base64url(public_numbers.e)

    return {
        "kid": date.today().isoformat(),
        "kty": "RSA",
        "use": "sig",
        "alg": "RS256",
        "n": n_b64,
        "e": e_b64,
    }

AUTH_SERVICE_NAME = 'auth-service'
PLAYER_SERVICE_NAME = 'player-service' 

MIN_PASSWORD_LENGTH = 8
TOKEN_EXPIRATION_TIME = 900 # in seconds

PLAYER_SERVICE_URL = os.getenv('PLAYER_SERVICE_URL', 'https://player-service:5000')
PLAYER_SERVICE_CERT = get_secret_path('player-cert')

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['SECRET_KEY'] = get_secret('auth-key')

JWT_PRIVATE_KEY = get_secret('jwt-private')
JWT_PUBLIC_KEY = get_secret('jwt-public')

JWKS_KEY = get_jwks_key()

password_hasher = PasswordHasher()


db = SQLAlchemy(app)
migrate = Migrate(app, db)


class User(db.Model):
    __tablename__ = 'user'
    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = db.Column(db.Text, nullable=False, unique=True)
    password_hash = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())
    updated_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now(), onupdate=db.func.now())
    password = None

    sessions = db.relationship(
        'UserSession',
        backref='user',
        passive_deletes=True,
        cascade="all, delete-orphan"
    )

    def validate(self):
        validation_raport = []

        if not Validator.validate_email(self.email):
            validation_raport.append("Invalid email format.")
        
        if not Validator.validate_string_min_length(self.password, MIN_PASSWORD_LENGTH):
            validation_raport.append(f"Invalid password length. Must be at least {MIN_PASSWORD_LENGTH} characters.")

        return '. '.join(validation_raport) if len(validation_raport) > 0 else None
    
    def hash_password(self):
        self.password_hash = password_hasher.hash(self.password)
        self.password = None
    
class UserSession(db.Model):
    __tablename__ = 'user_session'
    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = db.Column(UUID(as_uuid=True), ForeignKey('user.id', ondelete='CASCADE'), nullable=False)
    refresh_token_hash = db.Column(db.Text, nullable=False)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())

def is_email_already_registered(email: str) -> bool:
    existing_user = User.query.filter_by(email=email).first()
    return existing_user is not None

def create_token(issuer: str, aud: str, user_id: str) -> str:
    issued_at = datetime.now(timezone.utc)
    expires_at = issued_at + timedelta(seconds=TOKEN_EXPIRATION_TIME)
    payload = {
        "iss": issuer,
        "aud": aud,
        "sub": user_id,
        "iat": issued_at,
        "exp": expires_at
    }

    kid = date.today().isoformat()
    headers = {"kid": kid}

    return jwt.encode(payload, JWT_PRIVATE_KEY, algorithm="RS256", headers=headers), issued_at, expires_at

def create_internal_token(audience: str,  kid: str) -> str:
    issued_at = datetime.now(timezone.utc)
    expires_at = issued_at + timedelta(seconds=60)
    
    payload = {
        "iss": AUTH_SERVICE_NAME,
        "aud": audience,
        "sub": AUTH_SERVICE_NAME,
        "iat": issued_at,
        "exp": expires_at
    }
    headers = {"kid": kid}
    
    return jwt.encode(payload, JWT_PRIVATE_KEY, algorithm="RS256", headers=headers)

def notify_player_service(user_id, email, display_name, max_attempts=2):
    try:
        internal_jwt = create_internal_token(
            audience=PLAYER_SERVICE_NAME,
            kid=JWKS_KEY.get("kid")
        )
    except Exception as e:
        return jsonify({"error": "Failed to create internal token", "details": str(e)}), 500

    headers = {
        "Authorization": f"Bearer {internal_jwt}",
        "Content-Type": "application/json"
    }

    for attempt in range(1, max_attempts+1):       
        internal_post_request = requests.post(
            f'{PLAYER_SERVICE_URL}/internal/on-user-created',
            json={
                "userId": str(user_id),
                "email": email,
                "displayName": display_name
            },
            verify=PLAYER_SERVICE_CERT,
            headers=headers,
            timeout=5
        )
        try:
            internal_post_request.raise_for_status()
        except requests.exceptions.RequestException as e:
            if attempt >= max_attempts:
                return jsonify({"error": "Failed to notify player service", "details": str(e)}), 500
    return None

@app.route('/auth/register', methods=['POST'])
def register():
    data = request.get_json()

    user = User(
        email=data.get('email'),
        password=data.get('password')
    )    
    validation_raport = user.validate()
    user.hash_password()

    if validation_raport:
        return jsonify({"Validation error": validation_raport}), 422

    if is_email_already_registered(user.email):
        return jsonify({"error": "E-mail address already registered in the system."}), 409
    
    db.session.add(user)
    db.session.commit()

    error = notify_player_service(user.id, user.email, data.get('displayName'))
    if error:
        return error

    return jsonify({
        "id": str(user.id),
    }), 201

@app.route('/auth/token', methods=['POST'])
def token():
    data = request.get_json()

    email = data.get('email')
    password = data.get('password')

    if not email or not password:
        return jsonify({"error": "Invalid input."}), 422
    
    user = User.query.filter_by(email=email).first()
    if not user:
        return jsonify({"error": "Invalid credentials."}), 401
    
    try:
        password_hasher.verify(user.password_hash, password)
    except:
        return jsonify({"error": "Invalid credentials."}), 401
    
    jwt, issued_at, expires_at = create_token(AUTH_SERVICE_NAME, PLAYER_SERVICE_NAME, str(user.id))
    opaque = uuid.uuid4()

    user_session = UserSession(
        user_id=user.id,
        refresh_token_hash=str(sha256(bytes(str(opaque), 'utf-8')).hexdigest()),
        created_at=issued_at,
        expires_at=expires_at
    )
    db.session.add(user_session)
    db.session.commit()

    return jsonify({
        "accessToken": jwt,
        "tokenType": "Bearer",
        "expiresIn": TOKEN_EXPIRATION_TIME,
        "refreshToken": opaque
    }), 201

@app.route('/auth/refresh', methods=['POST'])
def refresh():
    data = request.get_json()

    refreshToken = data.get('refreshToken')

    if not refreshToken:
        return jsonify({"error": "Invalid credentials"}), 422
    
    refresh_token_hash = str(sha256(bytes(str(refreshToken), 'utf-8')).hexdigest())
    user_session = UserSession.query.filter_by(refresh_token_hash=refresh_token_hash).first()
    if not user_session or user_session.expires_at < datetime.now(timezone.utc):
        return jsonify({"error": "Invalid credentials"}), 401
   
    JWT, issued_at, expires_at = create_token(AUTH_SERVICE_NAME, PLAYER_SERVICE_NAME, str(user_session.user_id))
    opaque = uuid.uuid4()

    user_session.refresh_token_hash = str(sha256(bytes(str(opaque), 'utf-8')).hexdigest())
    user_session.created_at = issued_at
    user_session.expires_at = expires_at
    db.session.commit()

    return jsonify({
        "accessToken": JWT,
        "tokenType": "Bearer",
        "expiresIn": TOKEN_EXPIRATION_TIME,
        "refreshToken": opaque
    }), 201

@app.route('/auth/logout', methods=['POST'])
def logout():
    data = request.get_json()

    refreshToken = data.get('refreshToken')

    if not refreshToken:
        return jsonify({"error": "Invalid credentials"}), 422
    
    refresh_token_hash = str(sha256(bytes(str(refreshToken), 'utf-8')).hexdigest())
    user_session = UserSession.query.filter_by(refresh_token_hash=refresh_token_hash).first()
    if not user_session:
        return jsonify({"error": "Invalid credentials"}), 401

    db.session.delete(user_session)
    db.session.commit()

    return '', 204

@app.route('/auth/.well-known/jwks.json', methods=['GET'])
def jwks():  
    if not JWKS_KEY:
        return jsonify({"error": "JWKS key not available"}), 500
    
    return jsonify({"keys": [JWKS_KEY]}), 200

@app.route("/api/health", methods=["GET"])
def health():
    try:
        db.session.execute(text("SELECT 1"))
        return jsonify({"status": "ok", "database": "connected"}), 200
    except Exception as e:
        return jsonify({"status": "error", "database": str(e)}), 500


with app.app_context():
    db.create_all()
