import ssl
from flask import Flask, jsonify, request
from flask_migrate import Migrate
import os
import uuid
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.dialects.postgresql import UUID
from data_validator import Validator
from sqlalchemy import text
import jwt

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

def get_jwks_client():
    jwks_url = AUTH_SERVICE_URL + "/auth/.well-known/jwks.json"
    ssl_context = ssl.create_default_context(cafile=AUTH_SERVICE_CERT)
    return jwt.PyJWKClient(jwks_url, ssl_context=ssl_context)

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['SECRET_KEY'] = get_secret('player-key')

AUTH_SERVICE_CERT = get_secret_path('auth-cert')
AUTH_SERVICE_URL = os.getenv('AUTH_SERVICE_URL', 'https://auth-service:5000')
THIS_AUDIENCE = 'player-service'
JWKS_CLIENT = get_jwks_client()


db = SQLAlchemy(app)
migrate = Migrate(app, db)


class Player(db.Model):
    __tablename__ = 'players'
    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = db.Column(db.Text, nullable=False)
    display_name = db.Column(db.Text, nullable=False)
    avatar_url = db.Column(db.Text, nullable=True)
    country_code = db.Column(db.String(2), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())
    updated_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now(), onupdate=db.func.now())

    def validate(self):
        validation_raport = []

        if not Validator.validate_email(self.email):
            validation_raport.append("Invalid email format.")
        
        if not Validator.validate_string(self.display_name, 2, 50):
            validation_raport.append("Name must be between 2 and 50 characters.")

        if self.country_code and not Validator.validate_country_code(self.country_code):
            validation_raport.append("Invalid country code.")

        if self.avatar_url and not Validator.validate_url(self.avatar_url):
            validation_raport.append("Invalid Avatar URL. Make sure it starts with http:// or https://")

        return '. '.join(validation_raport) if len(validation_raport) > 0 else None
    
    def full_dict(self):
        return {
            "id": str(self.id),
            "email": self.email,
            "displayName": self.display_name,
            "avatarUrl": self.avatar_url,
            "countryCode": self.country_code,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "updatedAt": self.updated_at.isoformat() if self.updated_at else None
        }

    def public_dict(self):
        return {
            "id": str(self.id),
            "displayName": self.display_name,
            "avatarUrl": self.avatar_url,
            "countryCode": self.country_code,
        }

def update_existing_player(uuid: uuid.UUID, data: dict):
    existing_player = Player.query.get(uuid)
    if existing_player:
        input_email = data.get('email')
        if input_email and isinstance(input_email, str):
            existing_player.email = input_email.lower()

        existing_player.display_name = data.get('displayName', existing_player.display_name)  
        existing_player.avatar_url = data.get('avatarUrl', existing_player.avatar_url) 

        input_country_code = data.get('countryCode')
        if input_country_code and isinstance(input_country_code, str):
            existing_player.country_code = input_country_code.upper()

        validation_raport = existing_player.validate()
        if validation_raport:
            return jsonify({"Validation error": validation_raport}), 422

        db.session.commit()
        return jsonify(existing_player.full_dict()), 200

def validate_token(token: str):
    try:
        decoded_token = decode_jwt(token)
        return decoded_token, None
    except jwt.ExpiredSignatureError:
        return None, "Token has expired."
    except jwt.InvalidTokenError as e:
        return None, f"Invalid token: {str(e)}"

def decode_jwt(token: str) -> dict:  
    signing_key = JWKS_CLIENT.get_signing_key_from_jwt(token)
    decoded = jwt.decode(
        token,
        signing_key.key, 
        algorithms=["RS256"],
        audience=THIS_AUDIENCE,
        options={"verify_exp": True}
    )
    return decoded 

@app.route('/players/<uuid>/public', methods=['GET'])
def get_player_public(uuid):
    player = Player.query.get(uuid)
    if not player:
        return jsonify({"error": "Player not found"}), 404
    return jsonify(player.public_dict()), 200
 
@app.route('/internal/on-user-created', methods=['POST'])
def on_user_created():
    header_auth = request.headers.get('Authorization', None)
    if not header_auth or not header_auth.startswith('Bearer '):
        return jsonify({"error": "Missing or invalid Authorization header"}), 401
    token = header_auth.split(' ')[1]
    validated_token, err_msg = validate_token(token)
    if err_msg:
        return jsonify({"error": err_msg}), 401

    data = request.get_json()

    player_id = data.get('userId')
    if not player_id:
        return jsonify({"error": "Missing User Id."}), 400

    player_id = uuid.UUID(player_id)

    if Player.query.get(player_id):        
        return update_existing_player(player_id, data)
    else:
        email = data.get('email')
        if not email:
            return jsonify({"error": "Email is required to create a player."}), 400
        email = email.lower()

        display_name = data.get('displayName')

        avatar_url = data.get('avatarUrl', None)
        country_code = data.get('countryCode', None)
        if country_code:
            country_code = country_code.upper()
        
        player = Player(
            id=player_id,
            email=email,
            display_name=display_name,
            avatar_url=avatar_url,
            country_code=country_code
        )

        validation_raport = player.validate()
        if validation_raport:
            return jsonify({"Validation error": validation_raport}), 422

        db.session.add(player)
        db.session.commit()
        return jsonify(player.full_dict()), 201

@app.route('/players/me', methods=['GET', 'PATCH'])
def get_player_protected():
    header_auth = request.headers.get('Authorization', None)
    if not header_auth or not header_auth.startswith('Bearer '):
        return jsonify({"error": "Missing or invalid Authorization header"}), 401

    token = header_auth.split(' ')[1]
    validated_token, err_msg = validate_token(token)
    if err_msg:
        return jsonify({"error": err_msg}), 401

    current_player_uuid = uuid.UUID(validated_token["sub"])
    player = Player.query.get(current_player_uuid)

    if not player:
        return jsonify({"error": "Player not found"}), 404
    
    if request.method == 'GET':
        return jsonify(player.full_dict()), 200
    elif request.method == 'PATCH':
        data = request.get_json()
        return update_existing_player(current_player_uuid, data)
    else:
        raise ValueError("Unsupported method: " + request.method)

@app.route("/api/health", methods=["GET"])
def health():
    try:
        db.session.execute(text("SELECT 1"))
        return jsonify({"status": "ok", "database": "connected"}), 200
    except Exception as e:
        return jsonify({"status": "error", "database": str(e)}), 500
    

with app.app_context():
    db.create_all()
