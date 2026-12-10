import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
import os

print('Starting synthetic data generation...')
np.random.seed(42)
N = 50000

categories = ['Wall Damage', 'Pipe Leakage', 'Electrical Fault', 'Furniture Damage', 
              'Ceiling Leak', 'Fan/AC Issue', 'Light Not Working', 'Lab PC Issue', 
              'Wi-Fi Problem', 'Other']
cat_probs = [0.12, 0.15, 0.10, 0.18, 0.08, 0.12, 0.10, 0.08, 0.04, 0.03]
base_durations = {
    'Pipe Leakage': 2, 'Electrical Fault': 1, 'Light Not Working': 3,
    'Fan/AC Issue': 5, 'Wi-Fi Problem': 2, 'Lab PC Issue': 3,
    'Wall Damage': 14, 'Ceiling Leak': 7, 'Furniture Damage': 10, 'Other': 7
}

severities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']
sev_probs = [0.25, 0.40, 0.25, 0.10]
sev_mults = {'CRITICAL': 0.5, 'HIGH': 0.8, 'MEDIUM': 1.2, 'LOW': 1.5}

materials = ['wooden', 'plastic', 'metal', 'upholstered', 'concrete', 'glass', 'unknown']
mat_probs = [0.25, 0.30, 0.20, 0.10, 0.10, 0.03, 0.02]
mat_mults = {'wooden': 2.5, 'plastic': 0.6, 'metal': 2.0, 'upholstered': 2.2, 'concrete': 1.5, 'glass': 1.3, 'unknown': 1.0}

btypes = ['Academic', 'Laboratory', 'Administrative', 'Amenities']
btype_probs = [0.50, 0.20, 0.20, 0.10]
btype_mults = {'Laboratory': 1.3, 'Academic': 1.0, 'Administrative': 1.1, 'Amenities': 0.9}

times = ['Summer', 'Monsoon', 'Winter', 'Spring']
time_probs = [0.30, 0.25, 0.20, 0.25]
time_mults = {'Monsoon': 1.25, 'Summer': 1.05, 'Winter': 1.1, 'Spring': 1.0}

dept_map = {
    'Pipe Leakage': 'Plumbing', 'Ceiling Leak': 'Plumbing',
    'Electrical Fault': 'Electrical', 'Light Not Working': 'Electrical',
    'Fan/AC Issue': 'HVAC',
    'Wall Damage': 'Civil', 'Furniture Damage': 'Civil',
    'Lab PC Issue': 'IT Support', 'Wi-Fi Problem': 'IT Support',
    'Other': 'General'
}
dept_mults = {'Plumbing': 1.0, 'Electrical': 1.0, 'HVAC': 1.2, 'Civil': 1.3, 'IT Support': 0.9, 'General': 1.1}

data = {
    'category': np.random.choice(categories, p=cat_probs, size=N),
    'severity': np.random.choice(severities, p=sev_probs, size=N),
    'material': np.random.choice(materials, p=mat_probs, size=N),
    'damage_score': np.clip(np.random.normal(50, 20, N), 0, 100),
    'emergency_score': np.clip(np.random.normal(50, 25, N), 0, 100),
    'duplicate_count': np.clip(np.random.poisson(2, N), 0, 20),
    'room_health_score': np.clip(np.random.normal(75, 15, N), 0, 100),
    'building_type': np.random.choice(btypes, p=btype_probs, size=N),
    'time_of_year': np.random.choice(times, p=time_probs, size=N),
    'is_weekend': np.random.binomial(1, 0.2, N),
    'technician_workload': np.clip(np.random.poisson(4, N), 0, 15)
}

df = pd.DataFrame(data)
df['department'] = df['category'].map(dept_map)

durations = []
for idx, row in df.iterrows():
    base = base_durations[row['category']]
    m_sev = sev_mults[row['severity']]
    m_dmg = 1 + (row['damage_score']/100)*0.2
    m_emg = 1 - (row['emergency_score']/100)*0.2
    m_dup = 1 - (row['duplicate_count']/20)*0.15
    m_hlt = 1 + ((100 - row['room_health_score'])/100)*0.15
    m_bld = btype_mults[row['building_type']]
    m_tim = time_mults[row['time_of_year']]
    m_wkd = 1.3 if row['is_weekend'] else 1.0
    m_wrk = 1 + (row['technician_workload']/15)*0.25
    m_dep = dept_mults[row['department']]
    
    m_mat = mat_mults[row['material']] if row['category'] in ['Furniture Damage', 'Wall Damage'] else 1.0
    
    noise = np.random.normal(1.0, 0.15)
    
    dur = base * m_sev * m_dmg * m_emg * m_dup * m_hlt * m_bld * m_tim * m_wkd * m_wrk * m_dep * m_mat * noise
    durations.append(dur)

df['sla_duration_days'] = np.clip(durations, 0.5, 60)

print(f'Shape: {df.shape}')
print(f'Mean duration: {df["sla_duration_days"].mean():.2f} days')
print(f'Min duration: {df["sla_duration_days"].min():.2f} days')
print(f'Max duration: {df["sla_duration_days"].max():.2f} days')

os.makedirs('data', exist_ok=True)
os.makedirs('models', exist_ok=True)
df.to_csv('data/synthetic_training_data.csv', index=False)

plt.hist(df['sla_duration_days'], bins=50)
plt.title('Distribution of SLA Duration (Synthetic)')
plt.savefig('models/synthetic_distribution.png', dpi=150, bbox_inches='tight')
print('Synthetic data saved to data/synthetic_training_data.csv')
