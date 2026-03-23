import pandas as pd
from sklearn.ensemble import RandomForestRegressor
import joblib


def train():
    df = pd.read_csv('../../dataset/Food_Production.csv')
    df = df[['Food product', 'Total emissions per kg']].dropna()
    df['Food product'] = df['Food product'].astype('category')
    df['item_code'] = df['Food product'].cat.codes
    mapping = dict(enumerate(df['Food product'].cat.categories))

    X = df[['item_code']]
    y = df['Total emissions per kg']

    model = RandomForestRegressor(n_estimators=50, random_state=42)
    model.fit(X, y)

    joblib.dump(model, 'carbon_model.pkl')
    joblib.dump(mapping, 'item_mapping.pkl')
    print('Model trained successfully!')

if __name__ == '__main__':
    train()
