from flask import Blueprint, request, jsonify

from database.mongo import get_next_sequence, orders_collection
from services.carbon_service import list_catalog

shop_blueprint = Blueprint('shop', __name__)


@shop_blueprint.route('/catalog', methods=['GET'])
def catalog():
    search = request.args.get('q', '').strip()
    items = list_catalog(search)
    return jsonify({
        'count': len(items),
        'items': items,
    })


@shop_blueprint.route('/create_order', methods=['POST'])
def create_order():
    data = request.json or {}
    user_id = data.get('user_id')
    item = data.get('item')
    carbon = data.get('carbon')
    rating = data.get('rating')
    if not all([user_id, item, carbon is not None, rating is not None]):
        return jsonify({'error': 'user_id, item, carbon, rating required'}), 400

    order = {
        'id': get_next_sequence('order_id'),
        'type': 'order',
        'user_id': int(user_id),
        'item': item,
        'carbon': float(carbon),
        'rating': int(rating),
    }
    orders_collection.insert_one(order)
    return jsonify({'ok': True, 'order': {'id': order['id']}})


@shop_blueprint.route('/checkout', methods=['POST'])
def create_checkout():
    data = request.json or {}
    user_id = data.get('user_id')
    receipt_id = data.get('receipt_id')
    total = data.get('total')
    points_earned = data.get('points_earned', 0)
    carbon_total = data.get('carbon_total', 0)
    items = data.get('items', [])
    vendor_name = data.get('vendor_name', '')

    if user_id is None or total is None:
        return jsonify({'error': 'user_id and total are required'}), 400

    checkout = {
        'id': get_next_sequence('checkout_id'),
        'type': 'checkout',
        'user_id': int(user_id),
        'receipt_id': receipt_id or f'RCPT-{get_next_sequence("receipt_id")}',
        'total': float(total),
        'points_earned': int(points_earned),
        'carbon_total': float(carbon_total),
        'items': items if isinstance(items, list) else [],
        'vendor_name': vendor_name,
    }
    orders_collection.insert_one(checkout)
    return jsonify({'ok': True, 'checkout': {'id': checkout['id'], 'receipt_id': checkout['receipt_id']}})


@shop_blueprint.route('/user/<int:user_id>/report', methods=['GET'])
def user_spending_report(user_id):
    user_orders = list(orders_collection.find(
        {'type': 'checkout', 'user_id': user_id},
        {'_id': 0}
    ).sort('id', -1))

    total_spent = round(sum(entry.get('total', 0.0) for entry in user_orders), 2)
    total_points = int(sum(entry.get('points_earned', 0) for entry in user_orders))
    total_transactions = len(user_orders)
    average_order = round(total_spent / total_transactions, 2) if total_transactions else 0.0
    avg_carbon = round(
        sum(entry.get('carbon_total', 0.0) for entry in user_orders) / total_transactions,
        2
    ) if total_transactions else 0.0

    return jsonify({
        'user_id': user_id,
        'total_spent': total_spent,
        'total_points': total_points,
        'total_transactions': total_transactions,
        'average_order_value': average_order,
        'average_carbon': avg_carbon,
        'orders': user_orders,
    })
