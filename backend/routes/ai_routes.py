from flask import Blueprint, request, jsonify
from services.carbon_service import predict_carbon
from services.groq_service import suggest_alternatives, generate_spending_advice

ai_blueprint = Blueprint('ai', __name__)

@ai_blueprint.route('/analyze', methods=['POST'])
def analyze():
    data = request.json or {}
    item = data.get('item', '').strip()
    if not item:
        return jsonify({'error': 'item is required'}), 400

    result = predict_carbon(item)
    if 'error' in result:
        return jsonify(result), 404

    if result['category'] == 'High':
        result['alternatives'] = suggest_alternatives(item)
    else:
        result['alternatives'] = []

    return jsonify(result)


@ai_blueprint.route('/spending-advice', methods=['POST'])
def spending_advice():
    data = request.json or {}
    report = data.get('report', {})
    if not isinstance(report, dict):
        return jsonify({'error': 'report must be an object'}), 400

    advice = generate_spending_advice(report)
    return jsonify(advice)
