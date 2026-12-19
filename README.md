# House Payment & Multi-Landlord Rent Management System

A complete, mobile-ready **Landlord & M-Pesa Rent Collection Portal** built with **Node.js, Express, MySQL, and Safaricom Daraja STK Push**.

## Key Features
- **Multi-Landlord SaaS Ready:** Multiple landlords can register accounts, add their apartment/plot names, and manage their own houses independently.
- **Tenant Self-Service Payment Portal:** Tenants select their plot and house number to view balances and pay rent via M-Pesa.
- **Direct WhatsApp Integration:** One-click WhatsApp plot payment link sharing and automated WhatsApp rent balance reminders for tenants.
- **Real-Time KPI Dashboard:** Tracks Expected Rent, Total Collected, Pending Arrears, and Occupancy Rate.
- **Official Printable Receipts & Excel Exports:** Generates instant printable rent receipts and downloadable `.csv` reports for balances and transaction history.

---

## Installation & Setup Guide

### 1. Prerequisites
- **Node.js** (v18 or higher)
- **MySQL / MariaDB** (XAMPP, WAMP, or Cloud MySQL such as Aiven/Railway)

### 2. Database Setup
1. Open **phpMyAdmin** (or your MySQL client).
2. Create a database named `house_payment_rent`.
3. Import the included `database.sql` file to create all required tables (`landlords`, `units`, `payments`, `pending_stk`).

### 3. Environment Configuration
1. Rename `.env.example` to `.env`.
2. Update your database and Safaricom Daraja M-Pesa credentials:
   ```env
   PORT=5000
   DB_HOST=127.0.0.1
   DB_USER=root
   DB_PASS=
   DB_NAME=house_payment_rent

   # Safaricom Daraja API (Optional - leave blank for instant demo mode)
   DARAJA_ENV=sandbox
   DARAJA_CONSUMER_KEY=your_key
   DARAJA_CONSUMER_SECRET=your_secret
   DARAJA_SHORTCODE=174379
   DARAJA_PASSKEY=your_passkey
   DARAJA_CALLBACK_URL=https://your-domain.com
   ```

### 4. Install Dependencies & Start Server
Run these commands in the project root folder:
```bash
npm install
node server.js
```
Visit **`http://localhost:5000`** in your browser.

---

## Packaging Checklist (Before Selling)
When creating a `.zip` file to sell on Gumroad or CodeCanyon, include:
- `public/`
- `server.js`
- `database.sql`
- `.env.example` (Do **not** include your personal `.env` file)
- `package.json` and `package-lock.json`
- `README.md`

Exclude `node_modules/` and `.env` to keep the zip file lightweight and secure.