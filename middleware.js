const jwt = require('jsonwebtoken');
const { getDb } = require('./db');
const SECRET = 'super_secret_subscription_key';

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'No authorization header provided' });
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, SECRET);
    req.user = decoded; // { userId }
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireTier(minTierLevel) {
  return async (req, res, next) => {
    try {
      const db = await getDb();
      const sub = await db.get(`
        SELECT p.tier_level, s.id, s.current_usage, p.max_api_calls, s.expiry_date
        FROM subscriptions s
        JOIN plans p ON s.plan_id = p.id
        WHERE s.user_id = ? AND s.status = 'active'
      `, req.user.userId);

      if (!sub) return res.status(403).json({ error: 'No active subscription found. Please subscribe.' });
      
      const now = new Date();
      const expiry = new Date(sub.expiry_date);
      if (now > expiry) {
        await db.run("UPDATE subscriptions SET status = 'expired' WHERE id = ?", sub.id);
        return res.status(403).json({ error: 'Subscription expired' });
      }

      if (sub.tier_level < minTierLevel) {
        return res.status(403).json({ error: 'Upgrade required to access this feature', currentTier: sub.tier_level, requiredTier: minTierLevel });
      }

      req.subscription = sub;
      next();
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  };
}

async function trackUsage(req, res, next) {
  try {
    const sub = req.subscription;
    if (sub.current_usage >= sub.max_api_calls) {
      return res.status(429).json({ error: 'Usage limit exceeded for your current tier' });
    }
    const db = await getDb();
    await db.run('UPDATE subscriptions SET current_usage = current_usage + 1 WHERE id = ?', sub.id);
    next();
  } catch(err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = { requireAuth, requireTier, trackUsage, SECRET };
