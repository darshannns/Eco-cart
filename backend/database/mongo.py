import os
from pathlib import Path

from pymongo import MongoClient, ReturnDocument


def load_local_env():
    env_path = Path(__file__).resolve().parents[1] / '.env'
    if not env_path.exists():
        return

    for raw_line in env_path.read_text(encoding='utf-8').splitlines():
        line = raw_line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        key, value = line.split('=', 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


load_local_env()

mongo_uri = os.getenv('MONGODB_URI', '').strip()
if not mongo_uri:
    raise RuntimeError('MONGODB_URI is not configured')

client = MongoClient(mongo_uri)
db = client.get_database('ecocart')
users_collection = db['users']
orders_collection = db['orders']
counters_collection = db['counters']


def get_next_sequence(name):
    counter = counters_collection.find_one_and_update(
        {'_id': name},
        {'$inc': {'value': 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    return int(counter['value'])
