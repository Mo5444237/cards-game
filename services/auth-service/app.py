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
from datetime import datetime, timezone, timedelta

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

PASSWORD_SALT = bytes(get_secret('password-salt'), 'utf-8')
TOKEN_EXPIRATION_TIME = 900 # in seconds

PLAYER_SERVICE_URL = os.getenv('PLAYER_SERVICE_URL', 'https://player-service:5000')
PLAYER_SERVICE_CERT = get_secret_path('player-cert')

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['SECRET_KEY'] = get_secret('auth-key')


db = SQLAlchemy(app)
migrate = Migrate(app, db)


class User(db.Model):
    __tablename__ = 'user'
    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = db.Column(db.Text, nullable=False, unique=True)
    password_hash = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())
    updated_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now(), onupdate=db.func.now())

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
        
        if not Validator.validate_string(self.password_hash, 64):
            validation_raport.append(f"Invalid password hash: {self.password_hash} (length: {len(self.password_hash)})")

        return '. '.join(validation_raport) if len(validation_raport) > 0 else None
    
    def apply_salt(self):
        self.password_hash = add_salt_to_password(self.password_hash)

class UserSession(db.Model):
    __tablename__ = 'user_session'
    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = db.Column(UUID(as_uuid=True), ForeignKey('user.id', ondelete='CASCADE'), nullable=False)
    refresh_token_hash = db.Column(db.Text, nullable=False)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())

def add_salt_to_password(password: str) -> str:
    return sha256(bytes(password, 'utf-8') + PASSWORD_SALT).hexdigest()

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
    return jwt.encode(payload, app.config['SECRET_KEY'], algorithm="RS256"), issued_at, expires_at

def verify_token(token: str):
    try:
        payload = jwt.decode(token, app.config['SECRET_KEY'], algorithms=["RS256"])
        return payload, "OK"
    except jwt.ExpiredSignatureError:
        return None, "Token has expired"
    except jwt.InvalidTokenError:
        return None, "Invalid token"

@app.route('/auth/register', methods=['POST'])
def register():
    data = request.get_json()

    user = User(
        email=data.get('email'),
        password_hash=data.get('password')
    )    
    user.apply_salt()

    validation_raport = user.validate()
    if validation_raport:
        return jsonify({"Validation error": validation_raport}), 422

    if is_email_already_registered(user.email):
        return jsonify({"error": "E-mail address already registered in the system."}), 409
    
    db.session.add(user)
    db.session.commit()

    internal_post_request = requests.post(
        f'{PLAYER_SERVICE_URL}/internal/on-user-created',
        json={
            "userId": str(user.id),
            "email": user.email,
            "displayName": data.get('displayName')
        },
        verify=PLAYER_SERVICE_CERT
    )
    try:
        internal_post_request.raise_for_status()
    except requests.exceptions.RequestException as e:
        return jsonify({"error": "Failed to notify player service", "details": str(e)}), 500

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
    
    if user.password_hash != add_salt_to_password(password):
        return jsonify({"error": "Invalid credentials."}), 401
    
    JWT, issued_at, expires_at = create_token('auth-service', 'auth-service', str(user.id))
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
        "accessToken": JWT,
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
   
    JWT, issued_at, expires_at = create_token('auth-service', 'auth-service', str(user_session.user_id))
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
    with open(os.getenv('JWT_PUBLIC_KEY_PATH'), 'r') as public_key_file:
        public_key = public_key_file.read()
    
    public_numbers = jwt.algorithms.RSAAlgorithm.from_jwk(jwt.algorithms.RSAAlgorithm.to_jwk(jwt.algorithms.RSAAlgorithm.from_pem(bytes(public_key, 'utf-8'))))
    e = public_numbers.e
    n = public_numbers.n

    jwk = {
        "kty": "RSA",
        "kid": "auth-service-key",
        "use": "sig",
        "alg": "RS256",
        "n": jwt.utils.base64url_encode(jwt.utils.long_to_bytes(n)).decode('utf-8'),
        "e": jwt.utils.base64url_encode(jwt.utils.long_to_bytes(e)).decode('utf-8')
    }

    return jsonify({"keys": [jwk]}), 200

@app.route("/api/health", methods=["GET"])
def health():
    try:
        db.session.execute(text("SELECT 1"))
        return jsonify({"status": "ok", "database": "connected"}), 200
    except Exception as e:
        return jsonify({"status": "error", "database": str(e)}), 500


with app.app_context():
    db.create_all()
