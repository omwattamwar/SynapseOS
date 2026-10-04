// Deterministic fallback SLA estimation based on category and severity rules
// Used as a fallback when XGBoost ML API is unavailable.
export const CATEGORY_SLA_HOURS: Record<string, number> = {
  'Pipe Leakage': 48,
  'Electrical Fault': 24,
  'Light Not Working': 72,
  'Fan/AC Issue': 120,
  'Wi-Fi Problem': 48,
  'Lab PC Issue': 72,
  'Wall Damage': 168,
  'Ceiling Leak': 120,
  'Furniture Damage': 168,
  'Other': 120
};

export function calculateDeterministicFallbackSLA(category: string, severity: string, priorityScore: number = 50): number {
  const baseHours = CATEGORY_SLA_HOURS[category] || 120;
  
  let severityMultiplier = 1;
  const sev = severity?.toUpperCase();
  if (sev === 'CRITICAL') severityMultiplier = 0.5;
  else if (sev === 'HIGH') severityMultiplier = 1;
  else if (sev === 'MEDIUM') severityMultiplier = 1.25;
  else if (sev === 'LOW') severityMultiplier = 1.5;
  else severityMultiplier = 1;

  let priorityMultiplier = 1;
  if (priorityScore > 80) priorityMultiplier = 0.7;
  else if (priorityScore >= 50) priorityMultiplier = 1;
  else priorityMultiplier = 1.3;

  let finalHours = baseHours * severityMultiplier * priorityMultiplier;
  
  if (finalHours < 8) finalHours = 8;
  if (finalHours > 30 * 24) finalHours = 30 * 24;

  return Math.round(finalHours);
}

// Backward-compatible alias
export const calculateRealisticSLA = calculateDeterministicFallbackSLA;
