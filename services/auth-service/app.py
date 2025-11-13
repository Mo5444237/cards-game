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

def get_secret(secret_name, default=None):
    """
    Pobiera sekret z pliku Docker Secret LUB ze zmiennej środowiskowej.
    """
    secret_path = os.path.join('/run/secrets/', secret_name)
    
    # 1. Spróbuj odczytać z pliku (metoda Docker Secrets)
    if os.path.exists(secret_path):
        try:
            with open(secret_path, 'r') as file:
                return file.read().strip()
        except IOError as e:
            print(f"Błąd odczytu sekretu z pliku {secret_path}: {e}")
            # Przechodzimy dalej, aby spróbować zmiennej środowiskowej
            
    # 2. Jeśli plik nie istnieje lub był błąd, spróbuj ze zmiennej środowiskowej
    secret_env = os.environ.get(secret_name.upper()) # np. auth-secret-key -> AUTH-SECRET-KEY
    if secret_env:
        return secret_env
        
    # 3. Jeśli obie metody zawiodą, zwróć wartość domyślną (jeśli podano)
    return default

PASSWORD_SALT = bytes(get_secret('password-salt'), 'utf-8')
TOKEN_EXPIRATION_TIME = 900 # in seconds

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['SECRET_KEY'] = get_secret('auth-secret-key')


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
        self.password_hash = sha256(bytes(self.password_hash, 'utf-8') + PASSWORD_SALT).hexdigest()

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


@app.route('/auth/register', methods=['POST'])
def register():
    data = request.get_json()

    user = User(
        email=data.get('email'),
        password_hash=data.get('password_hash')
    )

    validation_raport = user.validate()
    if validation_raport:
        return jsonify({"Validation error": validation_raport}), 422

    user.apply_salt()

    if is_email_already_registered(user.email):
        return jsonify({"error": "E-mail address already registered in the system."}), 409
    
    db.session.add(user)
    db.session.commit()

    internal_post_request = requests.post(
        'http://player-service:5000/internal/on-user-created',
        json={
            "user_id": str(user.id),
            "email": user.email,
            "display_name": data.get('display_name')
        }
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
    password_hash = data.get('password_hash')

    if not email or not password_hash:
        return jsonify({"error": "Invalid input."}), 422
    
    user = User.query.filter_by(email=email).first()
    if not user:
        return jsonify({"error": "Invalid credentials."}), 401
    
    password_hash_with_salt = sha256(bytes(password_hash, 'utf-8') + PASSWORD_SALT).hexdigest()
    if user.password_hash != password_hash_with_salt:
        return jsonify({"error": "Invalid credentials."}), 401
    
    # TODO issue a token for given user
    JWT = None
    opaque = None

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
        return jsonify("Input error:", "Invalid credentials"), 422
    
    # TODO check if user exists and password is correct
    if False:
        return jsonify("Authentication error:", "Invalid credentials."), 401

    # TODO issue a token for given user
    JWT = None
    opaque = None

    return jsonify({
        "accessToken": JWT,
        "tokenType": "Bearer",
        "expiresIn": TOKEN_EXPIRATION_TIME,
        "refreshToken": opaque
    }), 201

@app.route("/api/health", methods=["GET"])
def health():
    try:
        db.session.execute(text("SELECT 1"))
        return jsonify({"status": "ok", "database": "connected"}), 200
    except Exception as e:
        return jsonify({"status": "error", "database": str(e)}), 500


with app.app_context():
    db.create_all()
