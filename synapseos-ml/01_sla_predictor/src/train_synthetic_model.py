import pandas as pd
import numpy as np
import joblib
from datetime import datetime
from sklearn.model_selection import KFold, cross_val_score, train_test_split
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from xgboost import XGBRegressor

print('Starting model training...')
df = pd.read_csv('data/synthetic_training_data.csv')

cat_cols = ['category', 'severity', 'building_type', 'time_of_year', 'department', 'material']
df_encoded = pd.get_dummies(df, columns=cat_cols)

target = 'sla_duration_days'
X = df_encoded.drop(columns=[target])
y = df_encoded[target]

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

model = XGBRegressor(
    n_estimators=500,
    max_depth=6,
    learning_rate=0.05,
    subsample=0.8,
    colsample_bytree=0.8,
    reg_alpha=0.1,
    reg_lambda=1.0,
    objective='reg:squarederror',
    random_state=42
)

kf = KFold(n_splits=5, shuffle=True, random_state=42)
r2_scores = cross_val_score(model, X_train, y_train, cv=kf, scoring='r2')
print(f'Cross-validation R2 (mean +/- std): {r2_scores.mean():.4f} +/- {r2_scores.std():.4f}')

model.fit(X_train, y_train)

y_pred = model.predict(X_test)
mae = mean_absolute_error(y_test, y_pred)
rmse = np.sqrt(mean_squared_error(y_test, y_pred))
r2 = r2_score(y_test, y_pred)

print(f'Test MAE: {mae:.2f} days')
print(f'Test RMSE: {rmse:.2f} days')
print(f'Test R2: {r2:.4f}')

importance = pd.DataFrame({'Feature': X.columns, 'Importance': model.feature_importances_}).sort_values('Importance', ascending=False)
print('Top 5 features by importance:')
print(importance.head(5)['Feature'].tolist())

import os
os.makedirs('models', exist_ok=True)
joblib.dump(model, 'models/sla_model.pkl')
joblib.dump(list(X.columns), 'models/feature_names.pkl')
joblib.dump({
    'mae': float(mae),
    'rmse': float(rmse),
    'r2': float(r2),
    'trained_at': datetime.now().isoformat(),
    'num_features': len(X.columns),
}, 'models/model_metadata.pkl')
print('Model saved successfully!')
