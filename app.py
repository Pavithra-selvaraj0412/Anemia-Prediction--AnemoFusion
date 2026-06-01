import os
from flask import Flask, request, jsonify, send_from_directory, session, redirect
from werkzeug.utils import secure_filename
from werkzeug.security import generate_password_hash, check_password_hash
from model_utils import load_my_model, predict_from_images
import json, uuid, datetime

BASE = os.path.dirname(__file__)
UPLOAD_FOLDER = os.path.join(BASE, 'uploads')
DATA_FOLDER = os.path.join(BASE, '..', 'data')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(DATA_FOLDER, exist_ok=True)

USERS_FILE = os.path.join(DATA_FOLDER, 'users.json')
HISTORY_FILE = os.path.join(DATA_FOLDER, 'history.json')

def load_json(path, default):
    if not os.path.exists(path):
        with open(path, 'w') as f:
            json.dump(default, f)
    with open(path, 'r') as f:
        return json.load(f)
def save_json(path, data):
    with open(path, 'w') as f:
        json.dump(data, f, indent=2)

app = Flask(__name__, static_folder='../frontend', static_url_path='/')
app.secret_key = os.environ.get('FLASK_SECRET', 'change-me-in-prod')
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['MAX_CONTENT_LENGTH'] = 8 * 1024 * 1024  # 8MB

# Load model (if available)
MODEL = load_my_model()

@app.route('/')
def index():
    return app.send_static_file('index.html')

@app.route('/api/register', methods=['POST'])
def register():
    data = request.json or {}
    username = data.get('username', '').strip()
    password = data.get('password', '')
    if not username or not password:
        return jsonify({'ok': False, 'error': 'username and password required'}), 400
    users = load_json(USERS_FILE, {})
    if username in users:
        return jsonify({'ok': False, 'error': 'username exists'}), 400
    users[username] = {'password': generate_password_hash(password)}
    save_json(USERS_FILE, users)
    return jsonify({'ok': True})

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json or {}
    username = data.get('username', '').strip()
    password = data.get('password', '')
    users = load_json(USERS_FILE, {})
    user = users.get(username)
    if not user or not check_password_hash(user['password'], password):
        return jsonify({'ok': False, 'error': 'invalid credentials'}), 401
    session['user'] = username
    return jsonify({'ok': True, 'username': username})

@app.route('/api/logout', methods=['POST'])
def logout():
    session.pop('user', None)
    return jsonify({'ok': True})

@app.route('/api/upload', methods=['POST'])
def upload_and_predict():
    if 'user' not in session:
        return jsonify({'ok': False, 'error': 'not logged in'}), 401
    user = session['user']
    # Expect 'eye' and/or 'nail' files
    eye = request.files.get('eye')
    nail = request.files.get('nail')
    if not eye and not nail:
        return jsonify({'ok': False, 'error': 'no files uploaded'}), 400
    saved = {}
    files = []
    for label, f in (('eye', eye), ('nail', nail)):
        if f:
            filename = secure_filename(f.filename)
            uid = str(uuid.uuid4())[:8]
            name = f"{uid}_{label}_{filename}"
            path = os.path.join(app.config['UPLOAD_FOLDER'], name)
            f.save(path)
            saved[label] = path
            files.append(path)
    # Predict
    try:
        hb_estimates, severity, avg_hb = predict_from_images(MODEL, saved)
    except Exception as e:
        return jsonify({'ok': False, 'error': 'prediction failed', 'detail': str(e)}), 500
    # Save history
    history = load_json(HISTORY_FILE, {})
    user_hist = history.get(user, [])
    entry = {'time': datetime.datetime.utcnow().isoformat(), 'files': list(saved.values()), 'hb_estimates': hb_estimates, 'severity': severity, 'avg_hb': avg_hb}
    user_hist.insert(0, entry)
    history[user] = user_hist[:50]  # keep last 50
    save_json(HISTORY_FILE, history)
    # Build response with public paths (served by /uploads/<name>)
    public_files = [os.path.basename(p) for p in entry['files']]
    return jsonify({'ok': True, 'hb_estimates': hb_estimates, 'severity': severity, 'avg_hb': avg_hb, 'files': public_files})

@app.route('/uploads/<path:filename>')
def uploaded_file(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

@app.route('/api/history', methods=['GET'])
def get_history():
    if 'user' not in session:
        return jsonify({'ok': False, 'error': 'not logged in'}), 401
    user = session['user']
    history = load_json(HISTORY_FILE, {})
    return jsonify({'ok': True, 'history': history.get(user, [])})

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=int(os.environ.get('PORT', 5000)))
