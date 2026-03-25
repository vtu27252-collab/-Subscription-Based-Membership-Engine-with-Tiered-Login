const axios = require('axios');

const api = axios.create({
  baseURL: 'http://localhost:3000',
  validateStatus: () => true // Resolve for any HTTP status to easily log errors
});

async function runDemo() {
  console.log("=== \x1b[36mSUBSCRIPTION ENGINE DEMO\x1b[0m ===");
  
  const email = `testuser_${Date.now()}@example.com`;
  let req, res;

  console.log("\n\x1b[33m1. User Registration (Auto Assign Free Tier)\x1b[0m");
  res = await api.post('/register', { email, password: 'password123' });
  console.log(res.data);
  
  console.log("\n\x1b[33m2. Authenticaton (Login)\x1b[0m");
  res = await api.post('/login', { email, password: 'password123' });
  const token = res.data.token;
  api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  console.log("Logged in gracefully, token attached to headers.");

  console.log("\n\x1b[33m3. Checking Current Subscription Details\x1b[0m");
  res = await api.get('/subscription');
  console.table(res.data);

  console.log("\n\x1b[33m4. Testing Access Control (Tier 0: Free)\x1b[0m");
  console.log("- Accessing /api/features/free:");
  res = await api.get('/api/features/free');
  console.log(`  Status: ${res.status}`, res.data);

  console.log("- Accessing /api/features/basic (Expect Denial):");
  res = await api.get('/api/features/basic');
  console.log(`  Status: ${res.status}`, res.data);

  console.log("\n\x1b[33m5. Upgrading to Basic Tier ($9.99)\x1b[0m");
  res = await api.post('/subscription/switch', { planName: 'Basic' });
  console.log(res.data);

  console.log("\n\x1b[33m6. Testing Access Control (Tier 1: Basic)\x1b[0m");
  console.log("- Accessing /api/features/basic (Expect Success):");
  res = await api.get('/api/features/basic');
  console.log(`  Status: ${res.status}`, res.data);

  console.log("- Accessing /api/features/premium (Expect Denial):");
  res = await api.get('/api/features/premium');
  console.log(`  Status: ${res.status}`, res.data);

  console.log("\n\x1b[33m7. Upgrading to Enterprise Tier ($49.99)\x1b[0m");
  res = await api.post('/subscription/switch', { planName: 'Enterprise' });
  console.log(res.data);

  console.log("\n\x1b[33m8. Testing Access Control (Tier 3: Enterprise)\x1b[0m");
  console.log("- Accessing /api/features/free:");
  res = await api.get('/api/features/free');
  console.log(`  Status: ${res.status}`, res.data);
  console.log("- Accessing /api/features/enterprise:");
  res = await api.get('/api/features/enterprise');
  console.log(`  Status: ${res.status}`, res.data);

  console.log("\n\x1b[33m9. Checking Current Subscription Details (Updated Usage Tracking)\x1b[0m");
  res = await api.get('/subscription');
  console.table(res.data);

  console.log("\n\x1b[33m10. Downgrading to Free Tier\x1b[0m");
  res = await api.post('/subscription/switch', { planName: 'Free' });
  console.log(res.data);
}

runDemo().catch(console.error);
