// Automated Test for Free IMEI (Luhn) & VIN (ISO 3779) Authenticity Verification, Duplicate Shield & Anti-Theft Protection
const http = require('http');

function get(path) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: 'localhost',
      port: 5000,
      path,
      method: 'GET'
    }, res => {
      let raw = '';
      res.on('data', chunk => raw += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(raw) });
        } catch {
          resolve({ status: res.statusCode, body: raw });
        }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

function post(path, body, cookie = '') {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = http.request({
      hostname: 'localhost',
      port: 5000,
      path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
        ...(cookie ? { 'Cookie': cookie } : {})
      }
    }, res => {
      let raw = '';
      res.on('data', chunk => raw += chunk);
      res.on('end', () => {
        let setCookie = res.headers['set-cookie'];
        let cookieHeader = '';
        if (setCookie) {
          cookieHeader = setCookie.map(c => c.split(';')[0]).join('; ');
        }
        try {
          resolve({ status: res.statusCode, body: JSON.parse(raw), cookie: cookieHeader });
        } catch {
          resolve({ status: res.statusCode, body: raw, cookie: cookieHeader });
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function run() {
  console.log('=== STARTING HARDWARE IMEI & VIN AUTHENTICITY TESTS ===\n');

  // Test 1: Algorithmic checks via API
  console.log('1. Testing Valid 15-Digit IMEI (Luhn passed)...');
  const validImei = '353049102837465';
  const res1 = await get(`/api/items.php?action=check_serial&serial=${validImei}`);
  console.log('   Response type:', res1.body.type, '| Valid:', res1.body.valid, '| Summary:', res1.body.summary);
  if (!res1.body.valid || res1.body.type !== 'IMEI') throw new Error('Valid IMEI test failed');

  console.log('\n2. Testing Fake/Mistyped 15-Digit IMEI (Luhn failed)...');
  const fakeImei = '353049102837460';
  const res2 = await get(`/api/items.php?action=check_serial&serial=${fakeImei}`);
  console.log('   Response type:', res2.body.type, '| Valid:', res2.body.valid, '| Error:', res2.body.details?.error);
  if (res2.body.valid) throw new Error('Fake IMEI should fail Luhn checksum');

  console.log('\n3. Testing Valid 17-Character VIN (ISO 3779 passed)...');
  const validVin = '1HGCR2F85HA123456';
  const res3 = await get(`/api/items.php?action=check_serial&serial=${validVin}`);
  console.log('   Response type:', res3.body.type, '| Valid:', res3.body.valid, '| Make:', res3.body.details?.make, '| Country:', res3.body.details?.country);
  if (!res3.body.valid || res3.body.type !== 'VIN' || !res3.body.details?.make?.toUpperCase().includes('HONDA')) throw new Error('Valid VIN test failed');

  console.log('\n4. Testing Fake/Mistyped 17-Character VIN (ISO 3779 failed)...');
  const fakeVin = '1HGCR2F89HA123456';
  const res4 = await get(`/api/items.php?action=check_serial&serial=${fakeVin}`);
  console.log('   Response type:', res4.body.type, '| Valid:', res4.body.valid, '| Error:', res4.body.details?.error);
  if (res4.body.valid) throw new Error('Fake VIN should fail check digit');

  // Test 5: Duplicate Hardware Listing Shield
  console.log('\n5. Testing Duplicate Hardware Listing Prevention...');
  const Database = require('node:sqlite').DatabaseSync;
  const bcrypt = require('bcryptjs');
  const db = new Database('data/dfqtrade.db');

  const ts = Date.now();
  const user1Email = `seller_a_${ts}@dfqtradescrow.com`;
  const user2Email = `seller_b_${ts}@dfqtradescrow.com`;
  const passwordHash = bcrypt.hashSync('Password123!', 10);

  db.prepare(`
    INSERT INTO users (full_name, email, phone, location, password_hash, referral_code, spotlight_credits, is_admin, email_verified, kyc_status, kyc_tier)
    VALUES (?, ?, ?, ?, ?, ?, 5, 0, 1, 'approved', 3)
  `).run('Seller A', user1Email, '08011110001', 'Lagos', passwordHash, 'REF-A' + ts.toString().slice(-4));

  db.prepare(`
    INSERT INTO users (full_name, email, phone, location, password_hash, referral_code, spotlight_credits, is_admin, email_verified, kyc_status, kyc_tier)
    VALUES (?, ?, ?, ?, ?, ?, 5, 0, 1, 'approved', 3)
  `).run('Seller B', user2Email, '08011110002', 'Lagos', passwordHash, 'REF-B' + ts.toString().slice(-4));

  // Login both users
  const loginA = await post('/api/auth.php?action=login', { email: user1Email, password: 'Password123!' });
  const loginB = await post('/api/auth.php?action=login', { email: user2Email, password: 'Password123!' });

  const testSerial = 'IMEI-TEST-' + ts;

  // Seller A lists an item with testSerial
  const listA = await post('/api/items', {
    title: 'iPhone 15 Pro Max 512GB (Original)',
    category: 'Electronics',
    condition: 'Open Box / Like-New',
    description: 'Clean space black unit with box and accessories.',
    est_value: 1200000,
    mode: 'Cash or Swap',
    wanted: 'Samsung S24 Ultra',
    serial_imei: testSerial,
    location: 'Lagos'
  }, loginA.cookie);
  console.log('   Seller A created listing with serial:', listA.body.message);

  // Seller B attempts to list with the exact same testSerial
  const listB = await post('/api/items', {
    title: 'Suspicious Duplicate iPhone 15 Pro Max',
    category: 'Electronics',
    condition: 'Neatly Used',
    description: 'Duplicate listing attempt.',
    est_value: 1100000,
    mode: 'Cash or Swap',
    wanted: 'Cash',
    serial_imei: testSerial,
    location: 'Lagos'
  }, loginB.cookie);
  console.log('   Seller B duplicate attempt (expected rejection):', listB.body.success, '| Message:', listB.body.message);
  if (listB.body.success) throw new Error('Duplicate serial listing should have been rejected');

  // Test 6: Stolen / Flagged Serial Prevention
  console.log('\n6. Testing Flagged/Stolen Serial Prevention...');
  const stolenSerial = 'STOLEN-VIN-' + ts;
  // Insert a reported item in db
  db.prepare(`
    INSERT INTO items (user_id, title, category, item_condition, location, mode, est_value, wanted, serial_imei, status, is_reported, report_reason, description, image_path)
    VALUES (1, 'Reported Stolen Vehicle', 'Vehicles', 'Used', 'Lagos', 'Cash or Swap', 5000000, 'Cash', ?, 'Removed', 1, 'Police Stolen Report #9842', 'Stolen vehicle record', 'uploads/placeholder.jpg')
  `).run(stolenSerial);

  const listStolen = await post('/api/items', {
    title: 'Attempted Listing of Stolen Car',
    category: 'Vehicles',
    condition: 'Used',
    description: 'Attempting to list stolen car.',
    est_value: 4500000,
    mode: 'Cash or Swap',
    wanted: 'Cash',
    serial_imei: stolenSerial,
    location: 'Lagos'
  }, loginB.cookie);
  console.log('   Listing of stolen serial attempt (expected rejection):', listStolen.body.success, '| Message:', listStolen.body.message);
  if (listStolen.body.success) throw new Error('Stolen serial listing should have been blocked');

  console.log('\n=== ALL HARDWARE AUTHENTICITY & SECURITY TESTS PASSED 100%! ===');
}

run().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
