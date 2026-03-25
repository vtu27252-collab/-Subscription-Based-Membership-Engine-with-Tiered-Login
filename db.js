const sqlite3 = require('sqlite3');
const { open } = require('sqlite');

async function getDb() {
  const db = await open({
    filename: 'subscription.db',
    driver: sqlite3.Database
  });

  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE,
      password TEXT
    );

    CREATE TABLE IF NOT EXISTS plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE,
      price INTEGER,
      tier_level INTEGER,
      max_api_calls INTEGER
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      plan_id INTEGER,
      start_date DATETIME DEFAULT CURRENT_TIMESTAMP,
      expiry_date DATETIME,
      status TEXT DEFAULT 'active',
      current_usage INTEGER DEFAULT 0,
      auto_renew BOOLEAN DEFAULT 1,
      FOREIGN KEY(user_id) REFERENCES users(id),
      FOREIGN KEY(plan_id) REFERENCES plans(id)
    );
  `);

  const planCount = await db.get('SELECT COUNT(*) as count FROM plans');
  if (planCount.count === 0) {
    const stmt = await db.prepare('INSERT INTO plans (name, price, tier_level, max_api_calls) VALUES (?, ?, ?, ?)');
    await stmt.run('Free', 0, 0, 10);
    await stmt.run('Basic', 999, 1, 100);
    await stmt.run('Premium', 1999, 2, 1000);
    await stmt.run('Enterprise', 4999, 3, 1000000);
    await stmt.finalize();
  }
  
  return db;
}

module.exports = { getDb };
