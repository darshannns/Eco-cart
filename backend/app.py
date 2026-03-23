from flask import Flask, jsonify
from flask_cors import CORS
from routes.ai_routes import ai_blueprint
from routes.shop_routes import shop_blueprint
from routes.user_routes import user_blueprint

app = Flask(__name__)
CORS(app)
app.register_blueprint(ai_blueprint, url_prefix="/api/ai")
app.register_blueprint(shop_blueprint, url_prefix="/api/shop")
app.register_blueprint(user_blueprint, url_prefix="/api/user")

@app.route("/")
def home():
    return jsonify({"message": "EcoCart API is running"})

if __name__ == "__main__":
    app.run(debug=True, port=5000)
