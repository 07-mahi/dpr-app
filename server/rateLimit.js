function createRateLimiter({ windowMs, max }) {
  const hits = new Map();
  return function rateLimit(req, res, next) {
    const key = `${req.ip}:${(req.body && req.body.email) || ''}`;
    const now = Date.now();
    const timestamps = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (timestamps.length >= max) {
      return res.status(429).json({ error: 'Too many attempts, please try again in a few minutes.' });
    }
    timestamps.push(now);
    hits.set(key, timestamps);
    next();
  };
}
module.exports = { createRateLimiter };
