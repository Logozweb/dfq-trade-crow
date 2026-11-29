const http = require('http');

process.env.NODE_ENV = 'test';

function makeRequest(options, postData = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve({ status: res.statusCode, headers: res.headers, data: json });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (postData) {
      req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

function extractCookie(headers) {
  const setCookie = headers['set-cookie'];
  if (!setCookie) return '';
  return Array.isArray(setCookie) ? setCookie.map(c => c.split(';')[0]).join('; ') : setCookie.split(';')[0];
}

async function run() {
  console.log('--- 1. Authenticate as Admin ---');
  const adminLogin = await makeRequest({
    hostname: 'localhost',
    port: 5000,
    path: '/api/admin/login',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, { email: 'demo@dfqtradecrow.com', password: 'password' });

  if (adminLogin.status !== 200 || !adminLogin.data.success) {
    throw new Error('Admin login failed: ' + JSON.stringify(adminLogin.data));
  }
  const adminCookie = extractCookie(adminLogin.headers);
  console.log('Admin login success. Cookie acquired.');

  console.log('\n--- 2. Create Two Distinct Traders ---');
  const { db } = require('./server/db');
  const trader1Email = `trader1_${Date.now()}@example.com`;
  const trader2Email = `trader2_${Date.now()}@example.com`;

  // Register Trader 1 Step 1
  const t1Step1 = await makeRequest({
    hostname: 'localhost',
    port: 5000,
    path: '/api/auth/register',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, {
    full_name: 'Amaka Eze',
    email: trader1Email,
    phone: '08099887766',
    password: 'password123',
    location: 'Enugu'
  });

  const otp1 = db.prepare('SELECT code FROM otps WHERE email = ? AND purpose = ? ORDER BY id DESC LIMIT 1').get(trader1Email, 'registration').code;

  // Complete Trader 1 Register Step 2
  const t1Reg = await makeRequest({
    hostname: 'localhost',
    port: 5000,
    path: '/api/auth/register',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, {
    full_name: 'Amaka Eze',
    email: trader1Email,
    phone: '08099887766',
    password: 'password123',
    location: 'Enugu',
    otp_code: otp1
  });
  const t1Cookie = extractCookie(t1Reg.headers);
  const t1Id = t1Reg.data.user.id;
  // Upgrade Trader 1 to Tier 2 so they have privileges to post up to ₦1.5M valuation
  db.prepare(`UPDATE users SET kyc_status = 'approved', kyc_tier = 2 WHERE id = ?`).run(t1Id);

  // Register Trader 2 Step 1
  const t2Step1 = await makeRequest({
    hostname: 'localhost',
    port: 5000,
    path: '/api/auth/register',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, {
    full_name: 'Babatunde Adeleke',
    email: trader2Email,
    phone: '08011223344',
    password: 'password123',
    location: 'Ibadan'
  });

  const otp2 = db.prepare('SELECT code FROM otps WHERE email = ? AND purpose = ? ORDER BY id DESC LIMIT 1').get(trader2Email, 'registration').code;

  // Complete Trader 2 Register Step 2
  const t2Reg = await makeRequest({
    hostname: 'localhost',
    port: 5000,
    path: '/api/auth/register',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, {
    full_name: 'Babatunde Adeleke',
    email: trader2Email,
    phone: '08011223344',
    password: 'password123',
    location: 'Ibadan',
    otp_code: otp2
  });
  const t2Cookie = extractCookie(t2Reg.headers);
  const t2Id = t2Reg.data.user.id;
  db.prepare(`UPDATE users SET kyc_status = 'approved', kyc_tier = 2 WHERE id = ?`).run(t2Id);
  console.log(`Created Trader 1 (${trader1Email}, ID: ${t1Id}) and Trader 2 (${trader2Email}, ID: ${t2Id}).`);

  console.log('\n--- 3. Trader 1 Posts Listing With Full Details (Gallery, Receipt, Serial, Pawn) ---');
  const itemPayload = {
    title: 'MacBook Pro M3 14-inch',
    category: 'Electronics & Phones',
    mode: 'Pawn / Quick Sale',
    item_condition: 'Brand New',
    location: 'Enugu',
    wanted: 'Cash Advance OR Swap with Clean Gadget',
    est_value: 1200000,
    pawn_advance: 400000,
    pawn_buyback: 440000,
    pawn_due_date: '2026-12-30',
    serial_imei: 'C02G4589MD6R',
    receipt_path: 'assets/img/receipt-sample.pdf',
    description: 'Factory sealed 2024 MacBook Pro M3 with AppleCare+, original invoice attached.'
  };

  const createItemRes = await makeRequest({
    hostname: 'localhost',
    port: 5000,
    path: '/api/items.php?action=create',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': t1Cookie
    }
  }, itemPayload);

  if (!createItemRes.data.success) {
    throw new Error('Failed to create listing: ' + JSON.stringify(createItemRes.data));
  }
  const itemId = createItemRes.data.item_id;
  console.log(`Listing #${itemId} created with pending_review status.`);

  console.log('\n--- 4. Verify Admin Can Fetch Every Single Detail Submitted ---');
  const adminDataRes = await makeRequest({
    hostname: 'localhost',
    port: 5000,
    path: '/api/admin/data',
    method: 'GET',
    headers: { 'Cookie': adminCookie }
  });

  const pendingListings = adminDataRes.data.data.pendingItems;
  const reviewTarget = pendingListings.find(it => it.id === itemId);
  if (!reviewTarget) {
    throw new Error(`Listing #${itemId} was not found in pendingItems!`);
  }

  console.log('Inspecting submitted listing details retrieved for Admin:');
  console.log(' - Title:', reviewTarget.title);
  console.log(' - Category & Mode:', reviewTarget.category, '|', reviewTarget.mode);
  console.log(' - Est Value:', reviewTarget.est_value);
  console.log(' - Pawn Advance & Buyback:', reviewTarget.pawn_advance, '|', reviewTarget.pawn_buyback);
  console.log(' - Serial/IMEI:', reviewTarget.serial_imei);
  console.log(' - Receipt Path:', reviewTarget.receipt_path);
  console.log(' - Gallery Array:', reviewTarget.gallery);
  console.log(' - Full Description:', reviewTarget.description);
  console.log(' - Owner Full Name & Contact:', reviewTarget.owner_name, reviewTarget.owner_email, reviewTarget.owner_phone);
  console.log(' - Owner KYC Tier:', reviewTarget.owner_kyc_tier);

  if (!reviewTarget.serial_imei || !reviewTarget.owner_name || !Array.isArray(reviewTarget.gallery)) {
    throw new Error('Incomplete details returned for admin review modal!');
  }

  console.log('\n--- 5. Test Admin Disapproval with Custom Feedback ---');
  const rejectRes = await makeRequest({
    hostname: 'localhost',
    port: 5000,
    path: `/api/admin/items/${itemId}/reject`,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': adminCookie
    }
  }, { reason: 'Please upload a higher-resolution photo of the serial number sticker.' });

  console.log('Admin Reject Status:', rejectRes.status, 'Message:', rejectRes.data.message);

  console.log('\n--- 6. Test My Trade Desk Scoping & Disapproval Notice ---');
  // Trader 1 fetches My Items
  const t1ItemsRes = await makeRequest({
    hostname: 'localhost',
    port: 5000,
    path: '/api/items.php?action=my_items',
    method: 'GET',
    headers: { 'Cookie': t1Cookie }
  });

  const t1Listings = t1ItemsRes.data.data.items;
  console.log(`Trader 1 sees ${t1Listings.length} listing(s). Status:`, t1Listings[0].status);
  console.log('Disapproval notes on listing:', t1Listings[0].admin_review_notes);

  if (t1Listings[0].status !== 'rejected') {
    throw new Error('Expected listing status to be "rejected" after admin disapproval!');
  }

  // Trader 2 fetches My Items (Must NOT see Trader 1 item!)
  const t2ItemsRes = await makeRequest({
    hostname: 'localhost',
    port: 5000,
    path: '/api/items.php?action=my_items',
    method: 'GET',
    headers: { 'Cookie': t2Cookie }
  });

  const t2Listings = t2ItemsRes.data.data.items;
  console.log(`Trader 2 sees ${t2Listings.length} listing(s) on their Trade Desk (strictly isolated from Trader 1).`);
  if (t2Listings.some(it => it.id === itemId)) {
    throw new Error('SECURITY VIOLATION: Trader 2 can see Trader 1 listings on My Trade Desk!');
  }

  // Unauthenticated user fetches My Items (Must receive 401)
  const unauthRes = await makeRequest({
    hostname: 'localhost',
    port: 5000,
    path: '/api/items.php?action=my_items',
    method: 'GET'
  });
  console.log('Unauthenticated access to my_items status (Expect 401):', unauthRes.status);
  if (unauthRes.status !== 401) {
    throw new Error('Unauthenticated user did not receive 401 on my_items!');
  }

  console.log('\n--- 7. Trader 1 Edits and Resubmits Disapproved Listing ---');
  const editRes = await makeRequest({
    hostname: 'localhost',
    port: 5000,
    path: '/api/items/edit',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': t1Cookie
    }
  }, {
    item_id: itemId,
    title: 'MacBook Pro M3 Max 16-inch (Updated Serial Photo)',
    category: 'Electronics & Phones',
    mode: 'Pawn / Quick Sale',
    item_condition: 'Brand New',
    location: 'Enugu',
    wanted: 'Cash Advance OR Swap with Clean Lexus ES350',
    est_value: 3800000,
    description: 'Updated with high-resolution serial sticker and receipts.'
  });

  console.log('Trader 1 Edit Resubmit Status:', editRes.status, 'Message:', editRes.data.message);

  // Check that item is back to pending_review
  const t1CheckRes = await makeRequest({
    hostname: 'localhost',
    port: 5000,
    path: '/api/items.php?action=my_items',
    method: 'GET',
    headers: { 'Cookie': t1Cookie }
  });
  const updatedItem = t1CheckRes.data.data.items.find(i => i.id === itemId);
  console.log('Resubmitted Listing Status in Trader 1 Desk:', updatedItem.status);
  if (updatedItem.status !== 'pending_review') {
    throw new Error('Listing was not set back to pending_review after trader resubmission!');
  }

  console.log('\n--- 8. Admin Approves and Publishes Listing ---');
  const approveRes = await makeRequest({
    hostname: 'localhost',
    port: 5000,
    path: `/api/admin/items/${itemId}/approve`,
    method: 'POST',
    headers: { 'Cookie': adminCookie }
  });
  console.log('Admin Approve Status:', approveRes.status, 'Message:', approveRes.data.message);

  // Verify item is now Active on My Trade Desk
  const t1FinalRes = await makeRequest({
    hostname: 'localhost',
    port: 5000,
    path: '/api/items.php?action=my_items&status=active',
    method: 'GET',
    headers: { 'Cookie': t1Cookie }
  });
  const approvedItem = t1FinalRes.data.data.items.find(i => i.id === itemId);
  console.log('Final Listing Status in Trader 1 Desk:', approvedItem.status);
  if (approvedItem.status !== 'Active') {
    throw new Error('Listing is not Active after admin approval!');
  }

  console.log('\n======================================================');
  console.log('🎉 ALL LISTING REVIEW & TRADE DESK TESTS PASSED 100%!');
  console.log('======================================================');
}

run().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
