from flask import Blueprint, request, jsonify

user_blueprint = Blueprint('user', __name__)
users = {}
user_counter = 1


def serialize_user(user_id, user):
    return {
        'id': user_id,
        'name': user['name'],
        'role': user.get('role', 'user'),
        'points': user.get('points', 0),
        'upi_id': user.get('upi_id', ''),
    }


def find_user(name, role=None):
    normalized_name = (name or '').strip().lower()
    normalized_role = (role or '').strip().lower()

    for uid, user in users.items():
        if user['name'].strip().lower() != normalized_name:
            continue
        if normalized_role and user.get('role', 'user') != normalized_role:
            continue
        return uid, user
    return None, None


@user_blueprint.route('/auth', methods=['POST'])
def auth_user():
    global user_counter
    data = request.json or {}
    name = (data.get('name') or '').strip()
    role = (data.get('role') or 'user').strip().lower()
    mode = (data.get('mode') or 'login').strip().lower()
    upi_id = (data.get('upi_id') or '').strip()

    if not name:
        return jsonify({'error': 'name required'}), 400
    if role not in {'user', 'vendor'}:
        return jsonify({'error': 'role must be user or vendor'}), 400
    if mode not in {'login', 'register'}:
        return jsonify({'error': 'mode must be login or register'}), 400

    user_id, existing_user = find_user(name, role)

    if mode == 'login':
        if not existing_user:
            return jsonify({'error': 'account not found, please register first'}), 404
        if role == 'vendor' and upi_id:
            existing_user['upi_id'] = upi_id
        return jsonify(serialize_user(user_id, existing_user))

    if existing_user:
        return jsonify({'error': 'account already exists, please login instead'}), 409

    users[user_counter] = {
        'name': name,
        'role': role,
        'points': 0,
        'upi_id': upi_id if role == 'vendor' else '',
    }
    created_id = user_counter
    user_counter += 1
    return jsonify(serialize_user(created_id, users[created_id]))

@user_blueprint.route('/create', methods=['POST'])
def create_user():
    global user_counter
    data = request.json or {}
    name = data.get('name')
    role = (data.get('role') or 'user').strip().lower()
    upi_id = (data.get('upi_id') or '').strip()
    if not name:
        return jsonify({'error':'name required'}), 400
    if role not in {'user', 'vendor'}:
        return jsonify({'error': 'role must be user or vendor'}), 400
    uid, user = find_user(name, role)
    if user:
        if role == 'vendor' and upi_id:
            user['upi_id'] = upi_id
        return jsonify(serialize_user(uid, user))
    users[user_counter] = {'name': name, 'role': role, 'points': 0, 'upi_id': upi_id if role == 'vendor' else ''}
    user_counter += 1
    return jsonify(serialize_user(user_counter - 1, users[user_counter - 1]))

@user_blueprint.route('/<int:user_id>/points', methods=['POST'])
def add_points(user_id):
    data = request.json or {}
    points = data.get('points')
    if points is None:
        return jsonify({'error': 'points required'}), 400
    if user_id not in users:
        return jsonify({'error': 'user not found'}), 404
    users[user_id]['points'] += int(points)
    return jsonify(serialize_user(user_id, users[user_id]))
