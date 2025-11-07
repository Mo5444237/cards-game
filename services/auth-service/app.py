from flask import Flask, jsonify, request
from flask_migrate import Migrate
import os
import uuid
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.dialects.postgresql import UUID
from data_validator import Validator
from hashlib import sha256

app = Flask(__name__)

# PostgreSQL configuration via environment variables
POSTGRES_USER = os.getenv('POSTGRES_USER', 'postgres')
POSTGRES_PASSWORD = os.getenv('POSTGRES_PASSWORD', 'postgres')
POSTGRES_DB = os.getenv('POSTGRES_DB', 'players_db')
POSTGRES_HOST = os.getenv('POSTGRES_HOST', 'localhost')
POSTGRES_PORT = os.getenv('POSTGRES_PORT', '5432')

PASSWORD_SALT = bytes(os.getenv('PASSWORD_SALT', ''))

TOKEN_EXPIRATION_TIME = 900 # in seconds

app.config['SQLALCHEMY_DATABASE_URI'] = (
    f'postgresql://{POSTGRES_USER}:{POSTGRES_PASSWORD}@{POSTGRES_HOST}:{POSTGRES_PORT}/{POSTGRES_DB}'
)
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False


db = SQLAlchemy(app)
migrate = Migrate(app, db)

class User(db.Model):
    __tablename__ = 'user'
    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = db.Column(db.Text, nullable=False, unique=True)
    password_hash = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())
    updated_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now(), onupdate=db.func.now())

    def validate(self):
        validation_raport = []

        if not Validator.validate_email(self.email):
            validation_raport.append("Invalid email format.")
        
        if not Validator.validate_string(self.password_hash, 32):
            validation_raport.append("Invalid password hash.")

        return '. '.join(validation_raport) if len(validation_raport) > 0 else None
    
    def apply_salt(self):
        self.password_hash = sha256(bytes(self.password_hash) + PASSWORD_SALT)

class UserSession(db.Model):
    __tablename__ = 'user_session'
    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = db.Column(UUID(as_uuid=True), nullable=False)
    refresh_token_hash = db.Column(db.Text, nullable=False)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())

@app.route('/auth/register', methods=['POST'])
def register():
    data = request.get_json()

    user = User(
        email=data['email'],
        password_hash=data['password_hash']
    )

    validation_raport = user.validate()
    if validation_raport:
        return jsonify({"Validation error": validation_raport}), 422

    user.apply_salt()

    # TODO check if email already registered
    if False:
        return jsonify({"Invalid data:" "E-mail address already registered in the system."}), 409
    
    db.session.add(user)
    db.session.commit()

    # TODO send POST to player service (on-user-created)
    # ...

    return jsonify({
        "id": str(user.id),
    }), 201

@app.route('/auth/token', methods=['POST'])
def token():
    data = request.get_json()

    email = data['email']
    password_hash = data['password_hash']

    if not email or not password_hash:
        return jsonify("Input error:", "Invalid input."), 422
    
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
        "refreshToken": opaque"
    }), 201

@app.route('/auth/refresh', methods=['POST'])
def refresh():
    data = request.get_json()

    refreshToken = data['refreshToken']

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
        "refreshToken": opaque"
    }), 201



if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
