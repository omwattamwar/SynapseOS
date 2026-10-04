export function calculateTrustScore(userComplaints: any[]): number {
  let score = 70; // Base score for a new user

  userComplaints.forEach(c => {
    const status = c.status?.toUpperCase() || '';
    const verification = c.verification_status?.toUpperCase() || '';

    // +2 for resolved/verified
    if (status === 'resolved' || verification === 'verified') {
      score += 2;
    }

    // +1 for valid image attached
    if (c.before_photo_url || c.image_url || c.photo_url) {
      score += 1;
    }

    // -5 for spam
    if (status === 'REJECTED_SPAM' || c.rejection_reason === 'spam') {
      score -= 5;
    }

    // -3 for rejected/invalid
    if (status === 'REJECTED' || status === 'INVALID') {
      score -= 3;
    }
  });

  return Math.max(0, Math.min(100, score));
}
