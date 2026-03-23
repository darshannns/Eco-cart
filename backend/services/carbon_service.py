import csv
from pathlib import Path

dataset_dir = Path(__file__).resolve().parents[2] / 'dataset'
primary_dataset = dataset_dir / 'grocery_carbon_footprint.csv'
fallback_dataset = dataset_dir / 'Food_Production.csv'


def normalize_name(value):
    return (value or '').strip().lower()


def carbon_to_rating(carbon_value):
    if carbon_value >= 20:
        return 2, 'Very High'
    if carbon_value >= 10:
        return 4, 'High'
    if carbon_value >= 5:
        return 6, 'Medium-High'
    if carbon_value >= 2:
        return 8, 'Low-Medium'
    return 10, 'Low'


def load_catalog():
    items = {}

    if primary_dataset.exists():
        with primary_dataset.open(newline='', encoding='utf-8-sig') as handle:
            reader = csv.DictReader(handle)
            for row in reader:
                name = (row.get('Food Product') or '').strip()
                carbon_text = row.get('Total Footprint (kg CO2e/kg)') or '0'
                if not name:
                    continue
                try:
                    carbon_value = float(carbon_text)
                except ValueError:
                    continue
                rating, category = carbon_to_rating(carbon_value)
                items[normalize_name(name)] = {
                    'id': normalize_name(name).replace(' ', '-').replace('.', '').replace('/', '-'),
                    'name': name.title(),
                    'carbon': round(carbon_value, 2),
                    'rating': rating,
                    'category': category,
                    'source': 'grocery_carbon_footprint',
                }

    if fallback_dataset.exists():
        with fallback_dataset.open(newline='', encoding='utf-8-sig') as handle:
            reader = csv.DictReader(handle)
            for row in reader:
                name = (row.get('Food product') or '').strip()
                carbon_text = row.get('Total emissions per kg') or '0'
                if not name:
                    continue
                try:
                    carbon_value = float(carbon_text)
                except ValueError:
                    continue
                rating, category = carbon_to_rating(carbon_value)
                items[normalize_name(name)] = {
                    'id': normalize_name(name).replace(' ', '-').replace('.', '').replace('/', '-'),
                    'name': name.title(),
                    'carbon': round(carbon_value, 2),
                    'rating': rating,
                    'category': category,
                    'source': 'food_production',
                }

    return list(items.values())


catalog_items = load_catalog()
catalog_lookup = {normalize_name(item['name']): item for item in catalog_items}


def list_catalog(search=''):
    query = normalize_name(search)
    if not query:
        return catalog_items
    return [
        item for item in catalog_items
        if query in normalize_name(item['name'])
    ]


def predict_carbon(item_name):
    query = normalize_name(item_name)
    if not query:
        return {'error': 'Item not found'}

    if query in catalog_lookup:
        item = catalog_lookup[query]
        return {
            'item': item['name'],
            'carbon': item['carbon'],
            'rating': item['rating'],
            'category': item['category'],
        }

    for item in catalog_items:
        if query in normalize_name(item['name']):
            return {
                'item': item['name'],
                'carbon': item['carbon'],
                'rating': item['rating'],
                'category': item['category'],
            }

    return {'error': 'Item not found'}
