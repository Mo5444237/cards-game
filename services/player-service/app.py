from flask import Flask, jsonify, request
from flask_migrate import Migrate
import os
import uuid
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.dialects.postgresql import UUID
from data_validator import Validator

app = Flask(__name__)

# PostgreSQL configuration via environment variables
POSTGRES_USER = os.getenv('POSTGRES_USER', 'postgres')
POSTGRES_PASSWORD = os.getenv('POSTGRES_PASSWORD', 'postgres')
POSTGRES_DB = os.getenv('POSTGRES_DB', 'players_db')
POSTGRES_HOST = os.getenv('POSTGRES_HOST', 'localhost')
POSTGRES_PORT = os.getenv('POSTGRES_PORT', '5432')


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
    

@app.route('/players', methods=['POST'])
def create_player():
    data = request.get_json()
    player = Player(
        email=data['email'].lower() if isinstance(data['email'], str) else None,
        display_name=data['display_name'],
        avatar_url=data.get('avatar_url'),
        country_code=data.get('country_code').upper() if isinstance(data.get('country_code'), str) else None
    )

    validation_raport = player.validate()
    if validation_raport:
        return jsonify({"Validation error": validation_raport}), 422

    db.session.add(player)
    db.session.commit()
    return jsonify({
        "id": str(player.id),
        "email": player.email,
        "display_name": player.display_name,
        "avatar_url": player.avatar_url,
        "country_code": player.country_code,
        "created_at": player.created_at.isoformat() if player.created_at else None,
        "updated_at": player.updated_at.isoformat() if player.updated_at else None
    }), 201

@app.route('/players/<uuid>', methods=['GET'])
def get_player(uuid):
    player = Player.query.get(uuid)
    if not player:
        return jsonify({"error": "Player not found"}), 404
    return jsonify({
        "id": str(player.id),
        "email": player.email,
        "display_name": player.display_name,
        "avatar_url": player.avatar_url,
        "country_code": player.country_code,
        "created_at": player.created_at.isoformat() if player.created_at else None,
        "updated_at": player.updated_at.isoformat() if player.updated_at else None
    }), 200

@app.route('/players/me', methods=['GET'])
def get_current_player():
    
    current_player_uuid = None
    player = Player.query.get(current_player_uuid)

    if not player:
        return jsonify({"error": "Player not found"}), 404
    return jsonify({
        "id": str(player.id),
        "email": player.email,
        "display_name": player.display_name,
        "avatar_url": player.avatar_url,
        "country_code": player.country_code,
        "created_at": player.created_at.isoformat() if player.created_at else None,
        "updated_at": player.updated_at.isoformat() if player.updated_at else None
    }), 200

@app.route('/players/<uuid>', methods=['PUT'])
def update_player(uuid):
    player = Player.query.get(uuid)
    if not player:
        return jsonify({"error": "Player not found"}), 404
    data = request.get_json()
    player.email = data.get('email', player.email).lower()
    player.display_name = data.get('display_name', player.display_name)
    player.avatar_url = data.get('avatar_url', player.avatar_url)
    player.country_code = data.get('country_code', player.country_code).upper()
    
    validation_raport = player.validate()
    if validation_raport:
        return jsonify({"Validation error": validation_raport}), 422

    db.session.commit()
    return jsonify({
        "id": str(player.id),
        "email": player.email,
        "display_name": player.display_name,
        "avatar_url": player.avatar_url,
        "country_code": player.country_code,
        "created_at": player.created_at.isoformat() if player.created_at else None,
        "updated_at": player.updated_at.isoformat() if player.updated_at else None
    }), 200

@app.route('/players/<uuid>', methods=['DELETE'])
def delete_player(uuid):
    player = Player.query.get(uuid)
    if not player:
        return jsonify({"error": "Player not found"}), 404
    db.session.delete(player)
    db.session.commit()
    return jsonify({"message": "Player deleted"}), 200

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)