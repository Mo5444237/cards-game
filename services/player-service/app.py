from flask import Flask, jsonify, request
from flask_migrate import Migrate
import os
import uuid
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.dialects.postgresql import UUID
from data_validator import Validator
from sqlalchemy import text


app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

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
            "display_name": self.display_name,
            "avatar_url": self.avatar_url,
            "country_code": self.country_code,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None
        }

    def public_dict(self):
        return {
            "id": str(self.id),
            "display_name": self.display_name,
            "avatar_url": self.avatar_url,
            "country_code": self.country_code,
        }

@app.route('/players/<uuid>/public', methods=['GET'])
def get_player_public(uuid):
    player = Player.query.get(uuid)
    if not player:
        return jsonify({"error": "Player not found"}), 404
    return jsonify(player.public_dict()), 200

def update_existing_player(uuid: uuid.UUID, data: dict):
    existing_player = Player.query.get(uuid)
    if existing_player:
        existing_player.email = data['email'].lower() if isinstance(data['email'], str) else existing_player.email
        existing_player.display_name = data['display_name']
        existing_player.avatar_url = data.get('avatar_url', existing_player.avatar_url)
        existing_player.country_code = data.get('country_code').upper() if isinstance(data.get('country_code'), str) else existing_player.country_code

        validation_raport = existing_player.validate()
        if validation_raport:
            return jsonify({"Validation error": validation_raport}), 422

        db.session.commit()
        return jsonify(existing_player.full_dict()), 200
    
@app.route('/internal/on-user-created', methods=['POST'])
def on_user_created():
    data = request.get_json()

    player_id = data.get('user_id')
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

        display_name = data.get('display_name')

        avatar_url = data.get('avatar_url', None)
        country_code = data.get('country_code', None)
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
    data = request.get_json()

    # TODO authorization 
    # ...

    # TODO get current player
    current_player_uuid = None
    player = Player.query.get(current_player_uuid)

    if not player:
        return jsonify({"error": "Player not found"}), 404
    
    if request.method == 'GET':
        return jsonify(player.full_dict()), 200
    elif request.method == 'PATCH':
        update_existing_player(current_player_uuid, data)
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
