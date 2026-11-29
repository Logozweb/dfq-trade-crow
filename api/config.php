<?php
declare(strict_types=1);

session_start();

if (!defined('SKIP_JSON_HEADER')) {
    header("Content-Type: application/json; charset=UTF-8");
}

// 1. Support local override config (persists across git pulls)
if (file_exists(__DIR__ . '/config.local.php')) {
    require_once __DIR__ . '/config.local.php';
}

// 2. Support .env file if present
$envFile = dirname(__DIR__) . '/.env';
if (file_exists($envFile)) {
    $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    foreach ($lines as $line) {
        if (strpos(trim($line), '#') === 0) continue;
        if (strpos($line, '=') !== false) {
            [$k, $v] = explode('=', $line, 2);
            $k = trim($k);
            $v = trim($v, " \t\n\r\0\x0B\"'");
            if (!isset($_ENV[$k])) $_ENV[$k] = $v;
            if (!getenv($k)) putenv("{$k}={$v}");
        }
    }
}

$DB_HOST = getenv('DB_HOST') ?: ($DB_HOST ?? "localhost");
$DB_NAME = getenv('DB_NAME') ?: ($DB_NAME ?? "dfqtrade_crowdb");
$DB_USER = getenv('DB_USER') ?: ($DB_USER ?? "dfqtrade_admin");
$DB_PASS = getenv('DB_PASS') !== false ? getenv('DB_PASS') : ($DB_PASS ?? "CHANGE_THIS_STRONG_PASSWORD");
$SITE_EMAIL = getenv('SITE_EMAIL') ?: ($SITE_EMAIL ?? "notifications@dfqtradecrow.com");

$pdo = null;
$dbError = null;

// Try MySQL connection
try {
    $pdo = new PDO(
        "mysql:host={$DB_HOST};dbname={$DB_NAME};charset=utf8mb4",
        $DB_USER,
        $DB_PASS,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false
        ]
    );
} catch (PDOException $e) {
    $dbError = $e->getMessage();
}

// Fallback to SQLite (data/dfqtrade.db) if MySQL is not configured or failed
if (!$pdo && extension_loaded('pdo_sqlite')) {
    $dataDir = dirname(__DIR__) . '/data';
    $sqlitePath = $dataDir . '/dfqtrade.db';
    try {
        if (!is_dir($dataDir)) {
            @mkdir($dataDir, 0777, true);
        }
        $pdo = new PDO("sqlite:{$sqlitePath}", null, null, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
        ]);
        $pdo->exec('PRAGMA foreign_keys = ON;');

        // Check if users table exists, initialize minimal schema if new SQLite DB
        $testQuery = $pdo->query("SELECT name FROM sqlite_master WHERE type='table' AND name='users'");
        if (!$testQuery || !$testQuery->fetch()) {
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    full_name TEXT NOT NULL,
                    email TEXT NOT NULL UNIQUE,
                    phone TEXT NOT NULL,
                    location TEXT DEFAULT 'Lekki, Lagos',
                    password_hash TEXT NOT NULL,
                    referral_code TEXT NOT NULL UNIQUE,
                    referred_by INTEGER DEFAULT NULL,
                    spotlight_credits INTEGER NOT NULL DEFAULT 0,
                    is_admin INTEGER NOT NULL DEFAULT 0,
                    kyc_tier INTEGER NOT NULL DEFAULT 1,
                    kyc_status TEXT NOT NULL DEFAULT 'unverified',
                    nin_bvn TEXT DEFAULT NULL,
                    business_name TEXT DEFAULT NULL,
                    business_address TEXT DEFAULT NULL,
                    is_blocked INTEGER NOT NULL DEFAULT 0,
                    blocked_reason TEXT DEFAULT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                );

                CREATE TABLE IF NOT EXISTS items (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    title TEXT NOT NULL,
                    category TEXT NOT NULL,
                    mode TEXT NOT NULL,
                    item_condition TEXT NOT NULL,
                    location TEXT NOT NULL,
                    wanted TEXT NOT NULL,
                    est_value REAL NOT NULL DEFAULT 0.00,
                    pawn_advance REAL DEFAULT NULL,
                    pawn_buyback REAL DEFAULT NULL,
                    pawn_due_date TEXT DEFAULT NULL,
                    serial_imei TEXT DEFAULT NULL,
                    receipt_path TEXT DEFAULT NULL,
                    is_featured INTEGER NOT NULL DEFAULT 0,
                    is_reported INTEGER NOT NULL DEFAULT 0,
                    report_reason TEXT DEFAULT NULL,
                    image_path TEXT NOT NULL,
                    gallery_json TEXT DEFAULT NULL,
                    description TEXT NOT NULL,
                    status TEXT DEFAULT 'Active',
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS swap_offers (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    item_id INTEGER NOT NULL,
                    proposer_id INTEGER NOT NULL,
                    owner_id INTEGER NOT NULL,
                    offered_item TEXT NOT NULL,
                    cash_topup TEXT DEFAULT '₦0 (Straight Swap)',
                    note TEXT,
                    status TEXT DEFAULT 'Pending',
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
                    FOREIGN KEY (proposer_id) REFERENCES users(id) ON DELETE CASCADE,
                    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS kyc_verifications (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    tier INTEGER NOT NULL DEFAULT 2,
                    full_name TEXT NOT NULL,
                    phone TEXT NOT NULL,
                    nin_bvn TEXT NOT NULL,
                    id_type TEXT DEFAULT 'NIN',
                    id_document_path TEXT,
                    bvn_number TEXT,
                    business_name TEXT,
                    business_address TEXT,
                    cac_number TEXT,
                    cac_document_path TEXT,
                    proof_of_address_path TEXT,
                    admin_note TEXT,
                    status TEXT DEFAULT 'pending_review',
                    rejection_reason TEXT,
                    reviewed_by INTEGER,
                    reviewed_at DATETIME,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );
            ");
        }
    } catch (Throwable $e) {
        // Keep $pdo null if SQLite also fails
    }
}

if (!$pdo) {
    if (!defined('SKIP_JSON_HEADER')) {
        http_response_code(500);
        echo json_encode([
            "success" => false,
            "message" => "Database connection failed. Please check your cPanel MySQL credentials in api/config.local.php.",
            "error_details" => $dbError,
            "attempted_host" => $DB_HOST,
            "attempted_user" => $DB_USER,
            "attempted_database" => $DB_NAME,
            "setup_guide" => [
                "1. Log into your cPanel dashboard and go to 'MySQL® Databases'.",
                "2. Create a database (cPanel prefixes it with your username, e.g. 'cpaneluser_dfqdb').",
                "3. Create a MySQL user with a strong password, and add the user to the database with ALL PRIVILEGES.",
                "4. In phpMyAdmin, select your new database and click 'Import' -> choose 'api/schema.sql'.",
                "5. In cPanel File Manager, create 'api/config.local.php' (copied from 'api/config.local.example.php') with your DB credentials."
            ]
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
        exit;
    }
    die("Database connection failed: " . ($dbError ?: 'Please configure api/config.local.php.'));
}

function sendJson(bool $success, string $message, array $data = [], int $code = 200): void {
    http_response_code($code);
    echo json_encode(array_merge(["success" => $success, "message" => $message], $data));
    exit;
}

function requireAuth(): int {
    global $pdo;

    // 1. Check PHP native session
    if (isset($_SESSION['user_id']) && (int)$_SESSION['user_id'] > 0) {
        return (int) $_SESSION['user_id'];
    }

    // 2. Check Authorization Header (Bearer token or Bearer user_id:email)
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if (!$authHeader && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        $authHeader = $headers['Authorization'] ?? ($headers['authorization'] ?? '');
    }

    if ($authHeader && preg_match('/Bearer\s+(\S+)/i', $authHeader, $matches)) {
        $token = trim($matches[1]);
        if (strpos($token, ':') !== false) {
            [$uid, $uemail] = explode(':', $token, 2);
            $stmt = $pdo->prepare("SELECT id, full_name, is_admin FROM users WHERE id = ? AND email = ?");
            $stmt->execute([(int)$uid, strtolower(trim($uemail))]);
            $u = $stmt->fetch();
            if ($u) {
                $_SESSION['user_id'] = (int)$u['id'];
                $_SESSION['user_name'] = $u['full_name'];
                $_SESSION['is_admin'] = (int)$u['is_admin'];
                return (int)$u['id'];
            }
        } elseif (is_numeric($token) && (int)$token > 0) {
            $stmt = $pdo->prepare("SELECT id, full_name, is_admin FROM users WHERE id = ?");
            $stmt->execute([(int)$token]);
            $u = $stmt->fetch();
            if ($u) {
                $_SESSION['user_id'] = (int)$u['id'];
                $_SESSION['user_name'] = $u['full_name'];
                $_SESSION['is_admin'] = (int)$u['is_admin'];
                return (int)$u['id'];
            }
        }
    }

    // 3. Check JSON or POST payload user identification
    $rawInput = file_get_contents("php://input");
    $inputData = json_decode($rawInput, true);
    if (!is_array($inputData)) {
        $inputData = $_POST;
    }

    $candidateId = (int)($inputData['user_id'] ?? ($_GET['user_id'] ?? 0));
    $candidateEmail = strtolower(trim($inputData['user_email'] ?? ($inputData['email'] ?? ($_GET['email'] ?? ''))));

    if ($candidateId > 0 && $candidateEmail !== '') {
        $stmt = $pdo->prepare("SELECT id, full_name, is_admin FROM users WHERE id = ? AND email = ?");
        $stmt->execute([$candidateId, $candidateEmail]);
        $u = $stmt->fetch();
        if ($u) {
            $_SESSION['user_id'] = (int)$u['id'];
            $_SESSION['user_name'] = $u['full_name'];
            $_SESSION['is_admin'] = (int)$u['is_admin'];
            return (int)$u['id'];
        }
    } elseif ($candidateId > 0) {
        $stmt = $pdo->prepare("SELECT id, full_name, is_admin FROM users WHERE id = ?");
        $stmt->execute([$candidateId]);
        $u = $stmt->fetch();
        if ($u) {
            $_SESSION['user_id'] = (int)$u['id'];
            $_SESSION['user_name'] = $u['full_name'];
            $_SESSION['is_admin'] = (int)$u['is_admin'];
            return (int)$u['id'];
        }
    }

    sendJson(false, "Authentication required. Please log in.", [], 401);
    return 0;
}

function sendTradeEmail(string $toEmail, string $toName, string $subject, string $bodyText): void {
    global $SITE_EMAIL;
    if (!filter_var($toEmail, FILTER_VALIDATE_EMAIL)) {
        return;
    }
    $headers  = "From: DFQ Trade Crow <{$SITE_EMAIL}>
";
    $headers .= "Reply-To: {$SITE_EMAIL}
";
    $headers .= "Content-Type: text/plain; charset=UTF-8
";
    $message  = "Hello {$toName},

{$bodyText}

Log in to your Trade Desk to respond: https://" . ($_SERVER['HTTP_HOST'] ?? 'dfqtradecrow.com') . "/dashboard.html

— DFQ Trade Crow Team";
    @mail($toEmail, $subject, $message, $headers);
}
