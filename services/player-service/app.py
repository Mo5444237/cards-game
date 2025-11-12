from flask import Flask, jsonify, request
from flask_migrate import Migrate
import os
import uuid
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.dialects.postgresql import UUID
from data_validator import Validator
import psycopg2
from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT

# PostgreSQL configuration via environment variables
POSTGRES_USER = os.getenv('POSTGRES_USER', 'postgres')
POSTGRES_PASSWORD = os.getenv('POSTGRES_PASSWORD', 'postgres')
POSTGRES_DB = os.getenv('POSTGRES_DB', 'players_db')
POSTGRES_HOST = os.getenv('POSTGRES_HOST', 'localhost')
POSTGRES_PORT = os.getenv('POSTGRES_PORT', '5432')

app = Flask(__name__)

app.config['SQLALCHEMY_DATABASE_URI'] = (
    f'postgresql://{POSTGRES_USER}:{POSTGRES_PASSWORD}@{POSTGRES_HOST}:{POSTGRES_PORT}/{POSTGRES_DB}'
)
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

        if not Validator.validate_country_code(self.country_code):
            validation_raport.append("Invalid country code.")

        if self.avatar_url and not Validator.validate_url(self.avatar_url):
            validation_raport.append("Avatar URL must start with http:// or https://")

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

with app.app_context():
    db.create_all()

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

    if 'id' in data.keys():
        player_uuid = uuid.UUID(data['id'])
        return update_existing_player(player_uuid, data)
    else:
        # Create new player
        player = Player(
            email=data['email'].lower(),
            display_name=data['display_name'],
            avatar_url=data.get('avatar_url'),
            country_code=data.get('country_code').upper()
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

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)