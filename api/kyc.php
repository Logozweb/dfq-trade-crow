<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

// Self-healing auto-migration: Ensure table and columns exist in MySQL on cPanel
try {
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS kyc_verifications (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            tier INT NOT NULL DEFAULT 2,
            full_name VARCHAR(150) NOT NULL,
            phone VARCHAR(50) NOT NULL,
            nin_bvn VARCHAR(100) NOT NULL,
            id_type VARCHAR(50) DEFAULT 'NIN',
            id_document_path VARCHAR(255) DEFAULT NULL,
            bvn_number VARCHAR(100) DEFAULT NULL,
            business_name VARCHAR(200) DEFAULT NULL,
            business_address TEXT DEFAULT NULL,
            cac_number VARCHAR(100) DEFAULT NULL,
            cac_document_path VARCHAR(255) DEFAULT NULL,
            proof_of_address_path VARCHAR(255) DEFAULT NULL,
            admin_note TEXT DEFAULT NULL,
            status ENUM('pending_review', 'approved', 'rejected') DEFAULT 'pending_review',
            rejection_reason TEXT DEFAULT NULL,
            reviewed_by INT DEFAULT NULL,
            reviewed_at TIMESTAMP NULL DEFAULT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB;
    ");
} catch (Exception $e) {}

try { $pdo->exec("ALTER TABLE users ADD COLUMN kyc_tier INT NOT NULL DEFAULT 1;"); } catch (Exception $e) {}
try { $pdo->exec("ALTER TABLE users ADD COLUMN kyc_status VARCHAR(50) NOT NULL DEFAULT 'unverified';"); } catch (Exception $e) {}
try { $pdo->exec("ALTER TABLE users ADD COLUMN nin_bvn VARCHAR(100) DEFAULT NULL;"); } catch (Exception $e) {}
try { $pdo->exec("ALTER TABLE users ADD COLUMN business_name VARCHAR(200) DEFAULT NULL;"); } catch (Exception $e) {}
try { $pdo->exec("ALTER TABLE users ADD COLUMN business_address TEXT DEFAULT NULL;"); } catch (Exception $e) {}
try { $pdo->exec("ALTER TABLE users ADD COLUMN is_blocked TINYINT(1) NOT NULL DEFAULT 0;"); } catch (Exception $e) {}
try { $pdo->exec("ALTER TABLE users ADD COLUMN blocked_reason VARCHAR(255) DEFAULT NULL;"); } catch (Exception $e) {}

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? ($method === 'GET' ? 'status' : 'submit');

function saveBase64Doc(?string $dataUrl, int $userId, string $prefix): ?string {
    if (!$dataUrl || !is_string($dataUrl)) return null;
    if (!preg_match('/^data:([a-zA-Z0-9\/+-]+);base64,(.+)$/', $dataUrl, $matches)) return null;

    $mime = strtolower($matches[1]);
    $ext = 'jpg';
    if (strpos($mime, 'png') !== false) $ext = 'png';
    elseif (strpos($mime, 'pdf') !== false) $ext = 'pdf';
    elseif (strpos($mime, 'webp') !== false) $ext = 'webp';

    $uploadDir = dirname(__DIR__) . '/uploads';
    if (!is_dir($uploadDir)) {
        @mkdir($uploadDir, 0755, true);
    }

    $filename = "{$prefix}_{$userId}_" . time() . "_" . bin2hex(random_bytes(4)) . ".{$ext}";
    $target = $uploadDir . '/' . $filename;

    $decoded = base64_decode($matches[2]);
    if ($decoded === false) return null;

    if (@file_put_contents($target, $decoded) !== false) {
        return 'uploads/' . $filename;
    }
    return null;
}

// -------------------------------------------------------------
// ACTION: status (Fetch user's current verification and limits)
// -------------------------------------------------------------
if ($action === 'status' && $method === 'GET') {
    $userId = requireAuth();

    $uStmt = $pdo->prepare("SELECT id, full_name, email, phone, kyc_status, kyc_tier, nin_bvn, is_admin FROM users WHERE id = ?");
    $uStmt->execute([$userId]);
    $user = $uStmt->fetch();

    if (!$user) {
        sendJson(false, "User not found.", [], 404);
    }

    $kStmt = $pdo->prepare("SELECT * FROM kyc_verifications WHERE user_id = ? ORDER BY id DESC LIMIT 1");
    $kStmt->execute([$userId]);
    $latest = $kStmt->fetch() ?: null;

    $cntStmt = $pdo->prepare("SELECT COUNT(*) AS count FROM items WHERE user_id = ? AND status NOT IN ('Sold', 'Removed', 'archived')");
    $cntStmt->execute([$userId]);
    $activeCount = (int) ($cntStmt->fetchColumn() ?: 0);

    sendJson(true, "KYC status retrieved.", [
        "user" => $user,
        "verification" => $latest,
        "kyc_status" => $user['kyc_status'] ?? 'unverified',
        "kyc_tier" => (int) ($user['kyc_tier'] ?? 1),
        "active_items_count" => $activeCount
    ]);
}

// -------------------------------------------------------------
// ACTION: submit (Submit KYC application for Tier 2 or Tier 3)
// -------------------------------------------------------------
if (($action === 'submit' || $action === 'verify') && $method === 'POST') {
    $userId = requireAuth();

    $input = json_decode(file_get_contents("php://input"), true) ?? $_POST;

    $tier = (int) ($input['tier'] ?? 2);
    $fullName = trim($input['full_name'] ?? ($_SESSION['user_name'] ?? 'Trader'));
    $phone = trim($input['phone'] ?? '');
    $ninBvn = trim($input['nin_bvn'] ?? ($input['nin_number'] ?? ''));
    $bvnNumber = trim($input['bvn_number'] ?? '');
    $idType = trim($input['id_type'] ?? 'NIN');
    $businessName = trim($input['business_name'] ?? '');
    $businessAddress = trim($input['business_address'] ?? '');
    $cacNumber = trim($input['cac_number'] ?? '');

    // Validation for Tier 2 (Identity Verification)
    if ($tier === 2) {
        if ($ninBvn === '') {
            sendJson(false, "National Identification Number (NIN) is required for Tier 2.", [], 400);
        }
        if ($bvnNumber === '') {
            sendJson(false, "Bank Verification Number (BVN) is required for Tier 2.", [], 400);
        }
        if (empty($input['id_document_data']) && (!isset($_FILES['id_document']) || empty($_FILES['id_document']['name']))) {
            sendJson(false, "NIN Card / Slip upload is required for Tier 2.", [], 400);
        }
    }

    // Validation for Tier 3 (Pro Storefront)
    if ($tier === 3) {
        if ($businessName === '') {
            sendJson(false, "Registered business name is required for Tier 3 Pro Storefront.", [], 400);
        }
        if ($cacNumber === '') {
            sendJson(false, "CAC Registration Number is required for Tier 3.", [], 400);
        }
        if (empty($input['cac_document_data'])) {
            sendJson(false, "CAC Registration Document upload is mandatory for Tier 3.", [], 400);
        }
        if (empty($input['proof_of_address_data'])) {
            sendJson(false, "Proof of Address upload is mandatory for Tier 3.", [], 400);
        }
    }

    // Save document files
    $docPath = null;
    if (isset($_FILES['id_document']) && !empty($_FILES['id_document']['name'])) {
        $uploadDir = dirname(__DIR__) . '/uploads';
        if (!is_dir($uploadDir)) @mkdir($uploadDir, 0755, true);
        $ext = strtolower(pathinfo($_FILES['id_document']['name'], PATHINFO_EXTENSION)) ?: 'jpg';
        $fname = "kyc_nin_{$userId}_" . time() . "_" . bin2hex(random_bytes(4)) . ".{$ext}";
        if (@move_uploaded_file($_FILES['id_document']['tmp_name'], $uploadDir . '/' . $fname)) {
            $docPath = 'uploads/' . $fname;
        }
    } else {
        $docPath = saveBase64Doc($input['id_document_data'] ?? null, $userId, 'kyc_nin');
    }

    $cacDocPath = saveBase64Doc($input['cac_document_data'] ?? null, $userId, 'kyc_cac');
    $proofAddressPath = saveBase64Doc($input['proof_of_address_data'] ?? null, $userId, 'kyc_addr');

    // Insert pending KYC record
    $insStmt = $pdo->prepare("
        INSERT INTO kyc_verifications (
            user_id, tier, full_name, phone, nin_bvn, bvn_number, id_type, id_document_path,
            business_name, business_address, cac_number, cac_document_path, proof_of_address_path, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review')
    ");
    $insStmt->execute([
        $userId,
        $tier,
        $fullName,
        $phone,
        $ninBvn !== '' ? $ninBvn : 'TIER3-UPGRADE',
        $bvnNumber !== '' ? $bvnNumber : null,
        $idType,
        $docPath,
        $businessName !== '' ? $businessName : null,
        $businessAddress !== '' ? $businessAddress : null,
        $cacNumber !== '' ? $cacNumber : null,
        $cacDocPath,
        $proofAddressPath
    ]);

    // Update user record
    $upStmt = $pdo->prepare("
        UPDATE users
        SET kyc_status = 'pending_review',
            kyc_tier = ?,
            nin_bvn = COALESCE(NULLIF(?, ''), nin_bvn),
            business_name = COALESCE(NULLIF(?, ''), business_name),
            business_address = COALESCE(NULLIF(?, ''), business_address)
        WHERE id = ?
    ");
    $upStmt->execute([
        $tier,
        $ninBvn,
        $businessName,
        $businessAddress,
        $userId
    ]);

    // Optional notification insertion
    try {
        $notifStmt = $pdo->prepare("INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'kyc')");
        $notifStmt->execute([
            $userId,
            'KYC Submitted for Review',
            'Your identity details and verification documents have been received. An administrator will review your submission shortly.'
        ]);
    } catch (Exception $e) {}

    sendJson(true, "Verification submitted successfully! Our compliance desk will review your details shortly.", [
        "kyc_status" => "pending_review",
        "tier" => $tier
    ], 201);
}

// -------------------------------------------------------------
// ACTION: approve (Admin approves KYC verification)
// -------------------------------------------------------------
if ($action === 'approve' && $method === 'POST') {
    $adminId = requireAuth();
    $chkAdmin = $pdo->prepare("SELECT is_admin FROM users WHERE id = ?");
    $chkAdmin->execute([$adminId]);
    if ((int) $chkAdmin->fetchColumn() !== 1) {
        sendJson(false, "Administrator privileges required.", [], 403);
    }

    $input = json_decode(file_get_contents("php://input"), true) ?? $_POST;
    $kycId = (int) ($input['id'] ?? ($_GET['id'] ?? 0));
    $message = trim($input['message'] ?? 'Identity verified and approved.');

    $kStmt = $pdo->prepare("SELECT * FROM kyc_verifications WHERE id = ?");
    $kStmt->execute([$kycId]);
    $kyc = $kStmt->fetch();
    if (!$kyc) {
        sendJson(false, "KYC record not found.", [], 404);
    }

    $pdo->prepare("UPDATE kyc_verifications SET status = 'approved', admin_note = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?")
        ->execute([$message, $adminId, $kycId]);

    $pdo->prepare("UPDATE users SET kyc_status = 'approved', kyc_tier = ? WHERE id = ?")
        ->execute([$kyc['tier'], $kyc['user_id']]);

    try {
        $pdo->prepare("INSERT INTO notifications (user_id, title, message, type) VALUES (?, 'KYC Verification Approved!', ?, 'kyc')")
            ->execute([$kyc['user_id'], "Congratulations! Your Tier {$kyc['tier']} verification has been approved. Marketplace features are now fully enabled."]);
    } catch (Exception $e) {}

    sendJson(true, "KYC verified and approved successfully!");
}

// -------------------------------------------------------------
// ACTION: reject (Admin rejects KYC verification)
// -------------------------------------------------------------
if ($action === 'reject' && $method === 'POST') {
    $adminId = requireAuth();
    $chkAdmin = $pdo->prepare("SELECT is_admin FROM users WHERE id = ?");
    $chkAdmin->execute([$adminId]);
    if ((int) $chkAdmin->fetchColumn() !== 1) {
        sendJson(false, "Administrator privileges required.", [], 403);
    }

    $input = json_decode(file_get_contents("php://input"), true) ?? $_POST;
    $kycId = (int) ($input['id'] ?? ($_GET['id'] ?? 0));
    $reason = trim($input['reason'] ?? ($input['message'] ?? 'Submitted verification details could not be verified.'));

    $kStmt = $pdo->prepare("SELECT * FROM kyc_verifications WHERE id = ?");
    $kStmt->execute([$kycId]);
    $kyc = $kStmt->fetch();
    if (!$kyc) {
        sendJson(false, "KYC record not found.", [], 404);
    }

    $pdo->prepare("UPDATE kyc_verifications SET status = 'rejected', rejection_reason = ?, admin_note = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?")
        ->execute([$reason, $reason, $adminId, $kycId]);

    $pdo->prepare("UPDATE users SET kyc_status = 'rejected' WHERE id = ?")
        ->execute([$kyc['user_id']]);

    try {
        $pdo->prepare("INSERT INTO notifications (user_id, title, message, type) VALUES (?, 'KYC Verification Disapproved', ?, 'kyc')")
            ->execute([$kyc['user_id'], "Your KYC submission was reviewed and rejected. Reason: {$reason}"]);
    } catch (Exception $e) {}

    sendJson(true, "KYC rejected. Applicant notified.");
}

sendJson(false, "Invalid KYC endpoint request.", [], 400);
