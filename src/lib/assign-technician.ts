export function scoreTechnician(tech: any, complaint: any): number {
  let score = 0;

  // 1. SKILL MATCH (40 points)
  const category = complaint.category?.toLowerCase() || '';
  const techDept = tech.department?.toLowerCase() || '';
  
  let requiredDept = '';
  if (category.includes('pipe') || category.includes('leak') || category.includes('plumb')) requiredDept = 'plumbing';
  else if (category.includes('electr') || category.includes('light') || category.includes('wire')) requiredDept = 'electrical';
  else if (category.includes('fan') || category.includes('ac ') || category.includes('hvac') || category.includes('cool')) requiredDept = 'hvac';
  else if (category.includes('wall') || category.includes('furniture') || category.includes('door') || category.includes('civil')) requiredDept = 'civil';
  else if (category.includes('lab') || category.includes('pc') || category.includes('wi-fi') || category.includes('wifi') || category.includes('network') || category.includes('it ')) requiredDept = 'it support';
  
  if (requiredDept && techDept === requiredDept) {
    score += 40;
  } else if (techDept === 'general maintenance' || !requiredDept || category === 'other') {
    score += 20;
  }

  // 2. WORKLOAD (30 points)
  const workload = tech.currentWorkload || 0;
  if (workload === 0) score += 30;
  else if (workload <= 2) score += 25;
  else if (workload <= 4) score += 15;
  else score += 5;

  // 3. PERFORMANCE (20 points)
  const performance = tech.performance_score !== undefined ? tech.performance_score : 80;
  score += (performance / 100) * 20;

  // 4. AVAILABILITY (10 points)
  if (tech.availability_status === 'available') {
    score += 10;
  }

  return Math.min(100, Math.max(0, score));
}
