from flask import Blueprint, request, jsonify
from pymongo import ReturnDocument
from werkzeug.security import check_password_hash, generate_password_hash

from database.mongo import get_next_sequence, users_collection

user_blueprint = Blueprint('user', __name__)


def serialize_user(user):
    return {
        'id': user['id'],
        'name': user['name'],
        'role': user.get('role', 'user'),
        'points': user.get('points', 0),
        'upi_id': user.get('upi_id', ''),
    }


def find_user(name, role=None):
    query = {
        'normalized_name': (name or '').strip().lower(),
    }
    if role:
        query['role'] = (role or '').strip().lower()
    return users_collection.find_one(query)


@user_blueprint.route('/auth', methods=['POST'])
def auth_user():
    data = request.json or {}
    name = (data.get('name') or '').strip()
    role = (data.get('role') or 'user').strip().lower()
    mode = (data.get('mode') or 'login').strip().lower()
    upi_id = (data.get('upi_id') or '').strip()
    password = (data.get('password') or '').strip()

    if not name:
        return jsonify({'error': 'name required'}), 400
    if not password:
        return jsonify({'error': 'password required'}), 400
    if role not in {'user', 'vendor'}:
        return jsonify({'error': 'role must be user or vendor'}), 400
    if mode not in {'login', 'register'}:
        return jsonify({'error': 'mode must be login or register'}), 400

    existing_user = find_user(name, role)

    if mode == 'login':
        if not existing_user:
            return jsonify({'error': 'account not found, please register first'}), 404
        password_hash = existing_user.get('password_hash', '')
        if not password_hash or not check_password_hash(password_hash, password):
            return jsonify({'error': 'invalid password'}), 401
        if role == 'vendor' and upi_id:
            users_collection.update_one({'_id': existing_user['_id']}, {'$set': {'upi_id': upi_id}})
            existing_user['upi_id'] = upi_id
        return jsonify(serialize_user(existing_user))

    if existing_user:
        return jsonify({'error': 'account already exists, please login instead'}), 409

    new_user = {
        'id': get_next_sequence('user_id'),
        'name': name,
        'normalized_name': name.lower(),
        'role': role,
        'points': 0,
        'upi_id': upi_id if role == 'vendor' else '',
        'password_hash': generate_password_hash(password),
    }
    users_collection.insert_one(new_user)
    return jsonify(serialize_user(new_user))


@user_blueprint.route('/create', methods=['POST'])
def create_user():
    data = request.json or {}
    name = (data.get('name') or '').strip()
    role = (data.get('role') or 'user').strip().lower()
    upi_id = (data.get('upi_id') or '').strip()
    password = (data.get('password') or '').strip()

    if not name:
        return jsonify({'error': 'name required'}), 400
    if not password:
        return jsonify({'error': 'password required'}), 400
    if role not in {'user', 'vendor'}:
        return jsonify({'error': 'role must be user or vendor'}), 400

    existing_user = find_user(name, role)
    if existing_user:
        password_hash = existing_user.get('password_hash', '')
        if not password_hash or not check_password_hash(password_hash, password):
            return jsonify({'error': 'invalid password'}), 401
        if role == 'vendor' and upi_id:
            users_collection.update_one({'_id': existing_user['_id']}, {'$set': {'upi_id': upi_id}})
            existing_user['upi_id'] = upi_id
        return jsonify(serialize_user(existing_user))

    new_user = {
        'id': get_next_sequence('user_id'),
        'name': name,
        'normalized_name': name.lower(),
        'role': role,
        'points': 0,
        'upi_id': upi_id if role == 'vendor' else '',
        'password_hash': generate_password_hash(password),
    }
    users_collection.insert_one(new_user)
    return jsonify(serialize_user(new_user))


@user_blueprint.route('/<int:user_id>/points', methods=['POST'])
def add_points(user_id):
    data = request.json or {}
    points = data.get('points')
    if points is None:
        return jsonify({'error': 'points required'}), 400

    user = users_collection.find_one_and_update(
        {'id': user_id},
        {'$inc': {'points': int(points)}},
        return_document=ReturnDocument.AFTER,
    )
    if not user:
        return jsonify({'error': 'user not found'}), 404

    return jsonify(serialize_user(user))
