"""CXRaide local research API. Run it on your own machine only: it has no sign-in."""

import logging
import os

from dotenv import load_dotenv
from flask import Flask, jsonify
from flask_cors import CORS

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)

load_dotenv()

try:
    # Running from the server directory.
    from model_service import model_bp
except ImportError:
    # Imported as a package from the repository root.
    from server.model_service import model_bp

app = Flask(__name__)
app.register_blueprint(model_bp, url_prefix='/api')

allowed_origins = ["http://localhost:5173", "http://127.0.0.1:5173"]
frontend_url = os.getenv('FRONTEND_URL', '').strip()
if frontend_url and frontend_url not in allowed_origins:
    allowed_origins.append(frontend_url)

CORS(app, resources={r"/*": {"origins": allowed_origins}})


@app.get('/health')
def health_check():
    return jsonify({"status": "healthy"})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.getenv("PORT", "5000")))
