const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { getDb } = require('./db');
const { requireAuth, requireTier, trackUsage, SECRET } = require('./middleware');

const app = express();
app.use(express.static('public'));
app.use(express.json());

app.post('/register', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

  try {
    const db = await getDb();
    const hash = await bcrypt.hash(password, 10);
    const result = await db.run('INSERT INTO users (email, password) VALUES (?, ?)', email, hash);
    const userId = result.lastID;

    const freePlan = await db.get("SELECT id FROM plans WHERE name = 'Free'");
    const expiry = new Date();
    expiry.setDate(expiry.getDate() + 30);
    
    await db.run(`
      INSERT INTO subscriptions (user_id, plan_id, expiry_date) 
      VALUES (?, ?, ?)
    `, userId, freePlan.id, expiry.toISOString());

    res.status(201).json({ message: 'User registered with default Free tier', userId });
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE constraint failed')) {
      return res.status(400).json({ error: 'Email already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

app.post('/login', async (req, res) => {
  try {
    const db = await getDb();
    const { email, password } = req.body;
    const user = await db.get('SELECT * FROM users WHERE email = ?', email);
    if (!user) return res.status(400).json({ error: 'Invalid credentials' });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(400).json({ error: 'Invalid credentials' });

    const token = jwt.sign({ userId: user.id }, SECRET, { expiresIn: '1d' });
    res.json({ token });
  } catch(err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/subscription', requireAuth, async (req, res) => {
  try {
    const db = await getDb();
    const sub = await db.get(`
      SELECT p.name as plan_name, p.tier_level, p.price, s.status, s.start_date, s.expiry_date, s.current_usage, p.max_api_calls, s.auto_renew
      FROM subscriptions s
      JOIN plans p ON s.plan_id = p.id
      WHERE s.user_id = ? AND s.status = 'active'
    `, req.user.userId);
    
    if (!sub) return res.status(404).json({ error: 'Subscription not found' });
    res.json(sub);
  } catch(err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/subscription/switch', requireAuth, async (req, res) => {
  try {
    const { planName } = req.body;
    const db = await getDb();
    
    const newPlan = await db.get('SELECT * FROM plans WHERE name = ? COLLATE NOCASE', planName);
    if (!newPlan) return res.status(400).json({ error: 'Invalid plan name' });

    const currentSub = await db.get('SELECT * FROM subscriptions WHERE user_id = ? AND status = ?', req.user.userId, 'active');
    
    if (currentSub && currentSub.plan_id === newPlan.id) {
      return res.status(400).json({ error: 'You are already subscribed to this plan' });
    }

    if (newPlan.price > 0) {
      console.log(`[Payment] Charging $${newPlan.price / 100} to user ID ${req.user.userId} for ${newPlan.name} plan...`);
    }

    const expiry = new Date();
    expiry.setDate(expiry.getDate() + 30);
    
    await db.exec('BEGIN TRANSACTION');
    try {
      if (currentSub) {
        await db.run("UPDATE subscriptions SET status = 'canceled' WHERE id = ?", currentSub.id);
      }
      await db.run(`
        INSERT INTO subscriptions (user_id, plan_id, expiry_date, current_usage)
        VALUES (?, ?, ?, 0)
      `, req.user.userId, newPlan.id, expiry.toISOString());
      await db.exec('COMMIT');
    } catch (err) {
      await db.exec('ROLLBACK');
      throw err;
    }

    res.json({ message: `Successfully switched to ${newPlan.name} plan.` });
  } catch(err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/features/free', requireAuth, requireTier(0), trackUsage, (req, res) => {
  res.json({ message: "Free Feature Active", data: "Limited features, no premium content." });
});

app.get('/api/features/basic', requireAuth, requireTier(1), trackUsage, (req, res) => {
  res.json({ message: "Basic Feature Active", data: "Access to standard features." });
});

app.get('/api/features/premium', requireAuth, requireTier(2), trackUsage, (req, res) => {
  res.json({ message: "Premium Feature Active", data: "Full feature access granted." });
});

app.get('/api/features/enterprise', requireAuth, requireTier(3), trackUsage, (req, res) => {
  res.json({ message: "Enterprise Feature Active", data: "Unlimited access + priority support unlocked!" });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Subscription Engine Server running on port ${PORT}`);
});
