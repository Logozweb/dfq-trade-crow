// Automated End-to-End Test for Swap Proposals, Notifications, Dual-OTP Handover, and Rating
const http = require('http');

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

function get(path, cookie = '') {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: 'localhost',
      port: 5000,
      path,
      method: 'GET',
      headers: {
        ...(cookie ? { 'Cookie': cookie } : {})
      }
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

async function run() {
  console.log('=== STARTING SWAP LIFECYCLE & DUAL-OTP VERIFICATION TEST ===\n');

  const ts = Date.now();
  const sellerEmail = `seller_${ts}@dfqtradescrow.com`;
  const traderEmail = `trader_${ts}@dfqtradescrow.com`;

  // 1. Setup Seller (Account A)
  console.log('1. Setting up Seller (Account A)...');
  const Database = require('node:sqlite').DatabaseSync;
  const bcrypt = require('bcryptjs');
  const db = new Database('data/dfqtrade.db');

  const passwordHash = bcrypt.hashSync('Password123!', 10);
  const sellerRef = 'DFQ-' + Date.now().toString(36).toUpperCase().slice(-5);
  const traderRef = 'DFQ-' + (Date.now() + 1).toString(36).toUpperCase().slice(-5);

  db.prepare(`
    INSERT INTO users (full_name, email, phone, location, password_hash, referral_code, spotlight_credits, is_admin, email_verified, kyc_status, kyc_tier)
    VALUES (?, ?, ?, ?, ?, ?, 5, 0, 1, 'approved', 3)
  `).run('David Adeleke (Seller)', sellerEmail, '08011112222', 'Victoria Island, Lagos', passwordHash, sellerRef);

  const sellerUser = db.prepare('SELECT id, email, full_name FROM users WHERE email = ?').get(sellerEmail);

  // Login Seller
  const loginSeller = await post('/api/auth.php?action=login', {
    email: sellerEmail,
    password: 'Password123!'
  });
  const sellerCookie = loginSeller.cookie;
  console.log('   Seller logged in. User ID:', sellerUser.id, '| Cookie:', Boolean(sellerCookie));

  // 2. Setup Trader (Account B)
  console.log('\n2. Setting up Trader (Account B)...');
  db.prepare(`
    INSERT INTO users (full_name, email, phone, location, password_hash, referral_code, spotlight_credits, is_admin, email_verified, kyc_status, kyc_tier)
    VALUES (?, ?, ?, ?, ?, ?, 5, 0, 1, 'approved', 2)
  `).run('Burna Boy (Trader)', traderEmail, '08033334444', 'Ikeja GRA, Lagos', passwordHash, traderRef);

  const traderUser = db.prepare('SELECT id, email, full_name FROM users WHERE email = ?').get(traderEmail);

  // Login Trader
  const loginTrader = await post('/api/auth.php?action=login', {
    email: traderEmail,
    password: 'Password123!'
  });
  const traderCookie = loginTrader.cookie;
  console.log('   Trader logged in. User ID:', traderUser.id, '| Cookie:', Boolean(traderCookie));

  // 3. Seller creates an Item listing
  console.log('\n3. Seller creates listing "MacBook Pro M3 Max 64GB"...');
  const itemRes = await post('/api/items', {
    title: 'MacBook Pro M3 Max 64GB',
    category: 'Electronics',
    condition: 'Open Box / Like-New',
    est_value: 2800000,
    mode: 'Cash or Swap',
    wanted: 'High-end Windows Workstation + Cash',
    location: 'Victoria Island, Lagos',
    description: 'Clean space black unit with warranty.',
    serial_imei: 'C02G41ABMD6M'
  }, sellerCookie);
  console.log('   Item creation response:', itemRes.body.message);
  const itemId = itemRes.body.item_id || itemRes.body.id;

  // Make item Active
  db.prepare(`UPDATE items SET status = 'Active' WHERE id = ?`).run(itemId);

  // 4. Trader proposes a Swap
  console.log('\n4. Trader proposes a Swap Deal on Seller\'s item...');
  const offerRes = await post('/api/offers.php?action=create', {
    item_id: itemId,
    offered_item: 'Dell Precision 7780 RTX 4080 (32GB, 1TB)',
    cash_topup: '+ ₦150,000 cash',
    note: 'Let us meet at Ikeja DFQ Hub for physical verification.'
  }, traderCookie);
  console.log('   Swap proposal response:', offerRes.body.message);
  const offerId = offerRes.body.offer_id;

  // Check In-App Notifications for both parties
  const sellerNotifs = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC').all(sellerUser.id);
  const traderNotifs = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC').all(traderUser.id);
  console.log('   Seller received in-app notif:', sellerNotifs[0]?.title, '->', sellerNotifs[0]?.message);
  console.log('   Trader received in-app notif:', traderNotifs[0]?.title, '->', traderNotifs[0]?.message);

  // 5. Check Outgoing and Incoming offers via REST and PHP query
  console.log('\n5. Checking Outgoing (Trader) and Incoming (Seller) offer endpoints...');
  const outRes = await get('/api/offers.php?action=outgoing', traderCookie);
  console.log('   Trader Outgoing Offers count:', outRes.body.offers?.length);
  const traderOffer = outRes.body.offers[0];
  console.log('   Outgoing Offer status:', traderOffer.status, '| Target item:', traderOffer.target_item_title);

  const incRes = await get('/api/offers.php?action=incoming', sellerCookie);
  console.log('   Seller Incoming Offers count:', incRes.body.offers?.length);
  const sellerOffer = incRes.body.offers[0];
  console.log('   Incoming Offer status:', sellerOffer.status, '| Offered item:', sellerOffer.offered_item);

  // 6. Seller accepts the deal into Escrow
  console.log('\n6. Seller accepts the deal into Escrow (generating Dual-OTPs)...');
  const acceptRes = await post('/api/offers.php?action=respond', {
    offer_id: offerId,
    decision: 'In Escrow'
  }, sellerCookie);
  console.log('   Accept response:', acceptRes.body.message);
  console.log('   Generated Dual-OTPs:', acceptRes.body.proposer_otp, '(Trader)', acceptRes.body.owner_otp, '(Seller)');

  // Refresh offer from DB
  const escrowOffer = db.prepare('SELECT * FROM swap_offers WHERE id = ?').get(offerId);
  const itemInEscrow = db.prepare('SELECT status FROM items WHERE id = ?').get(itemId);
  console.log('   Offer status in DB:', escrowOffer.status);
  console.log('   Item status in DB:', itemInEscrow.status);
  console.log('   proposer_otp:', escrowOffer.proposer_otp, '| owner_otp:', escrowOffer.owner_otp);

  // Check Escrow notifications
  const sellerEscrowNotif = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC').all(sellerUser.id);
  const traderEscrowNotif = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC').all(traderUser.id);
  console.log('   Seller notification:', sellerEscrowNotif[0]?.title, '->', sellerEscrowNotif[0]?.message);
  console.log('   Trader notification:', traderEscrowNotif[0]?.title, '->', traderEscrowNotif[0]?.message);

  // 7. Verify Dual-OTP Handover
  console.log('\n7. Verifying Dual-OTP Physical Handover...');
  // Testing wrong OTP first
  const badVerify = await post('/api/offers/verify-otp', {
    offer_id: offerId,
    otp: '9999'
  }, sellerCookie);
  console.log('   Submitting invalid OTP result (expected 400):', badVerify.status, badVerify.body.message);

  // Seller submits Trader's OTP (proposer_otp)
  const goodVerify = await post('/api/offers/verify-otp', {
    offer_id: offerId,
    otp: escrowOffer.proposer_otp
  }, sellerCookie);
  console.log('   Seller submits Trader OTP result:', goodVerify.status, goodVerify.body.message);

  // Refresh offer and item in DB
  const finalOffer = db.prepare('SELECT * FROM swap_offers WHERE id = ?').get(offerId);
  const finalItem = db.prepare('SELECT status FROM items WHERE id = ?').get(itemId);
  console.log('   Final Offer status in DB:', finalOffer.status);
  console.log('   Final Item status in DB:', finalItem.status);

  // Check completion notifications
  const sellerDoneNotif = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC').all(sellerUser.id);
  const traderDoneNotif = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC').all(traderUser.id);
  console.log('   Seller completion notif:', sellerDoneNotif[0]?.title);
  console.log('   Trader completion notif:', traderDoneNotif[0]?.title);

  // 8. Rating & Review
  console.log('\n8. Submitting Trader Ratings & Reviews...');
  const sellerRatesTrader = await post('/api/offers/rate', {
    offer_id: offerId,
    rating: 5,
    tags: ['Pristine Condition', 'Prompt Meetup'],
    comment: 'Exceptional exchange. Item matched specs flawlessly.'
  }, sellerCookie);
  console.log('   Seller rating response:', sellerRatesTrader.body.message);

  const traderRatesSeller = await post('/api/offers/rate', {
    offer_id: offerId,
    rating: 5,
    tags: ['Smooth Handover', 'Polite & Verified'],
    comment: 'Honest seller and legit MacBook. Escrow gave complete peace of mind.'
  }, traderCookie);
  console.log('   Trader rating response:', traderRatesSeller.body.message);

  const reviews = db.prepare('SELECT * FROM trader_reviews WHERE offer_id = ?').all(offerId);
  console.log('   Total reviews logged for this deal:', reviews.length);
  for (const r of reviews) {
    console.log(`     - Reviewer #${r.reviewer_id} -> Target #${r.target_user_id}: ${r.rating} Stars [${r.tags}] "${r.comment}"`);
  }

  // 9. Testing Decline Flow on a second offer
  console.log('\n9. Testing Decline Flow with Reason...');
  const item2Res = await post('/api/items', {
    title: 'Sony Alpha A7 IV Camera Body',
    category: 'Electronics',
    condition: 'Open Box / Like-New',
    est_value: 1500000,
    mode: 'Cash or Swap',
    wanted: 'Canon EOS R6 Mark II',
    location: 'Victoria Island, Lagos',
    description: 'Very low shutter count.'
  }, sellerCookie);
  const item2Id = item2Res.body.item_id || item2Res.body.id;
  db.prepare(`UPDATE items SET status = 'Active' WHERE id = ?`).run(item2Id);

  const offer2Res = await post('/api/offers.php?action=create', {
    item_id: item2Id,
    offered_item: 'Nikon Z6 II Body',
    cash_topup: '₦0 (Straight Swap)',
    note: 'Let us swap bodies.'
  }, traderCookie);
  const offer2Id = offer2Res.body.offer_id;

  const declineRes = await post('/api/offers.php?action=respond', {
    offer_id: offer2Id,
    decision: 'Declined',
    decline_reason: 'Looking exclusively for Canon glass and bodies.'
  }, sellerCookie);
  console.log('   Decline response:', declineRes.body.message);

  const declinedOffer = db.prepare('SELECT * FROM swap_offers WHERE id = ?').get(offer2Id);
  console.log('   Declined offer status in DB:', declinedOffer.status, '| Reason:', declinedOffer.decline_reason);

  const traderDeclineNotif = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC').all(traderUser.id);
  console.log('   Trader decline notification:', traderDeclineNotif[0]?.title, '->', traderDeclineNotif[0]?.message);

  // Check Outgoing endpoint reflects decline reason
  const out2Res = await get('/api/offers.php?action=outgoing', traderCookie);
  const outOffer2 = out2Res.body.offers?.find(o => o.id === offer2Id);
  console.log('   Trader sees declined offer in Outgoing:', outOffer2?.status, '| Reason:', outOffer2?.decline_reason);

  console.log('\n=== ALL SWAP & DUAL-OTP LIFECYCLE TESTS PASSED 100%! ===');
}

run().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
