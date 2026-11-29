# DFQ Trade Crow - Monetization & Payment Escrow Blueprint

This document serves as the architectural specification and implementation roadmap for the **Monetization, Escrow Commission, and Automated Payout System** in DFQ Trade Crow.

---

## 1. Monetization Strategy & Fee Model

### Recommended Model: Free to List + Escrow Success Fee

To maximize platform liquidity and trader onboarding, **listing items is 100% free**. Revenue is generated exclusively from successful trades, escrow protection, and premium visibility:

```
┌──────────────────────────────┬──────────────────┬────────────────────────────────────────────────────────┐
│ Revenue Stream               │ Rate / Fee       │ How & When It Is Charged                               │
├──────────────────────────────┼──────────────────┼────────────────────────────────────────────────────────┤
│ 1. Cash Escrow Fee           │ 3.5% (Config:    │ Deducted from transaction total when buyer funds       │
│                              │ 2.5% – 5.0%)     │ escrow for outright buys or swap cash top-ups.         │
│                              │                  │ (e.g. On ₦500k deal, platform takes ₦17,500;           │
│                              │                  │ seller receives ₦482,500).                             │
├──────────────────────────────┼──────────────────┼────────────────────────────────────────────────────────┤
│ 2. Barter Escrow Release     │ ₦1,500 – ₦2,500  │ Charged to each party when confirming a straight       │
│                              │ flat fee         │ item-for-item swap to generate the official DFQ        │
│                              │                  │ Anti-Theft Certificate & Handover OTP codes.           │
├──────────────────────────────┼──────────────────┼────────────────────────────────────────────────────────┤
│ 3. Spotlight Visibility      │ ₦1,500 – ₦3,500  │ Paid by sellers to pin their listing to the top of     │
│                              │ per 7 days       │ the marketplace and search results.                    │
├──────────────────────────────┼──────────────────┼────────────────────────────────────────────────────────┤
│ 4. Tier 3 Merchant Pro Store │ ₦15,000 / month  │ Monthly subscription for registered phone/electronics  │
│                              │                  │ stores & car dealers (CAC verified, custom URL).       │
└──────────────────────────────┴──────────────────┴────────────────────────────────────────────────────────┘
```

---

## 2. End-to-End Escrow Payment Architecture

### Recommended Provider: Paystack (or Flutterwave)
- **Supported Payment Channels**: Debit Cards, Bank Transfer, USSD, Apple Pay, Barter.
- **Supported Payout Channels**: Instant automated bank transfers to all 25+ Nigerian commercial banks and fintechs (OPay, PalmPay, Kuda, Moniepoint, GTBank, Zenith, Access, etc.).

### Transaction Lifecycle Flow

```
1. [Buyer] Clicks "Fund Escrow / Pay" on an accepted offer or listing.
       │
       ▼
2. [Paystack Inline Popup / Checkout]
   - Buyer pays: Total Amount (Item Price + Platform Fee)
   - Webhook / Callback verifies payment signature
       │
       ▼
3. [DFQ Escrow Vault]
   - Status updated to `escrow_funded`
   - Both Buyer & Seller receive SMS & Email:
     "₦X has been secured in DFQ Escrow. Safe to proceed to Meetup Hub."
       │
       ▼
4. [Physical Meetup & Item Inspection]
   - Buyer checks physical item, validates IMEI/VIN using DFQ Anti-Theft Verifier.
   - Buyer shares their 4-digit Handover Code with Seller.
       │
       ▼
5. [Dual-OTP Verification]
   - Seller inputs Buyer's OTP on their Trade Desk.
   - System confirms match and releases escrow.
       │
       ▼
6. [Automated Split Payout via Paystack Transfer API]
   ├── Platform Fee (e.g. 3.5%) remains in DFQ Business Account.
   └── Net Amount (96.5%) transferred instantly to Seller's verified Nigerian bank account.
```

---

## 3. Database Schema Updates Needed

To support automated payouts, the following additions are required in `data/dfqtrade.db` (SQLite):

### A. Add Bank Account Columns to `users` Table:
```sql
ALTER TABLE users ADD COLUMN bank_code TEXT DEFAULT NULL;
ALTER TABLE users ADD COLUMN bank_name TEXT DEFAULT NULL;
ALTER TABLE users ADD COLUMN account_number TEXT DEFAULT NULL;
ALTER TABLE users ADD COLUMN account_name TEXT DEFAULT NULL;
ALTER TABLE users ADD COLUMN recipient_code TEXT DEFAULT NULL; -- Paystack transfer recipient code
```

### B. Add Escrow Financial Columns to `swap_offers` Table:
```sql
ALTER TABLE swap_offers ADD COLUMN escrow_amount REAL DEFAULT 0.00;
ALTER TABLE swap_offers ADD COLUMN platform_fee REAL DEFAULT 0.00;
ALTER TABLE swap_offers ADD COLUMN seller_payout REAL DEFAULT 0.00;
ALTER TABLE swap_offers ADD COLUMN payment_reference TEXT DEFAULT NULL;
ALTER TABLE swap_offers ADD COLUMN payment_status TEXT DEFAULT 'unpaid'; -- unpaid | funded | released | refunded
ALTER TABLE swap_offers ADD COLUMN transfer_reference TEXT DEFAULT NULL;
ALTER TABLE swap_offers ADD COLUMN paid_at DATETIME DEFAULT NULL;
ALTER TABLE swap_offers ADD COLUMN released_at DATETIME DEFAULT NULL;
```

---

## 4. API Endpoints Implementation Plan

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/escrow/initialize` | Creates a Paystack transaction reference for a given `offer_id` or `item_id`. Returns Paystack authorization URL / reference. |
| `POST` | `/api/escrow/verify` | Verifies payment completion upon redirect from Paystack. Locks transaction in escrow. |
| `POST` | `/api/escrow/webhook` | Listens to Paystack webhook (`charge.success`) for real-time confirmation. |
| `POST` | `/api/escrow/release` | Triggered by Handover OTP verification: calls Paystack Transfer API to send seller payout. |
| `GET`  | `/api/banks/list` | Fetches list of supported Nigerian banks for seller account selection. |
| `POST` | `/api/banks/resolve` | Validates 10-digit NUBAN account number and fetches account name via Paystack Name Resolution API. |

---

## 5. Environment Variables Configuration (`.env`)

```env
# Paystack API Keys
PAYSTACK_PUBLIC_KEY="pk_test_placeholder_key"
PAYSTACK_SECRET_KEY="sk_test_placeholder_key"

# Escrow Commission Settings
ESCROW_FEE_PERCENTAGE=3.5
BARTER_FLAT_FEE=2000
```

---

## 6. Next Steps for Antigravity

When resuming this task:
1. Implement the Paystack integration helper in `server/paystack.js` (initialize payment, verify payment, resolve bank account, create transfer recipient, and initiate transfer).
2. Update `server/db.js` with the bank account and escrow financial columns.
3. Add a "Bank Details" card to the user Profile / KYC Modal so sellers can enter their bank details for automated payouts.
4. Add the Paystack Inline checkout modal to `SwapModal.jsx` and `ItemDetailModal.jsx` for "Fund Escrow".
5. Wire the Handover OTP confirmation endpoint (`/api/offers/verify-otp`) to automatically trigger the Paystack transfer to the seller.
