require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const axios = require('axios');
const app = express();

app.use(express.json());
app.use(express.static('public'));
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || '',
  database: process.env.DB_NAME || 'house_payment_rent',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined
});

// Automatically create tables on startup (makes Cloud MySQL deployment effortless)
async function initDatabase() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS landlords (
        id INT AUTO_INCREMENT PRIMARY KEY,
        full_name VARCHAR(100) NOT NULL,
        email VARCHAR(100) NOT NULL UNIQUE,
        password VARCHAR(100) NOT NULL,
        plot_name VARCHAR(150) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS units (
        id INT AUTO_INCREMENT PRIMARY KEY,
        landlord_id INT NOT NULL DEFAULT 1,
        room_no VARCHAR(20) NOT NULL,
        unit_type VARCHAR(50),
        monthly_rent DECIMAL(10,2) NOT NULL,
        tenant_name VARCHAR(100),
        phone VARCHAR(20),
        amount_paid DECIMAL(10,2) DEFAULT 0.00
      )
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS payments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        landlord_id INT NOT NULL DEFAULT 1,
        receipt_no VARCHAR(30) NOT NULL,
        room_no VARCHAR(20) NOT NULL,
        tenant_name VARCHAR(100),
        phone VARCHAR(20),
        amount DECIMAL(10,2) NOT NULL,
        payment_method VARCHAR(30) DEFAULT 'M-Pesa',
        paid_date DATE NOT NULL
      )
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS pending_stk (
        checkout_request_id VARCHAR(100) PRIMARY KEY,
        room_no VARCHAR(20) NOT NULL,
        tenant_name VARCHAR(100),
        phone VARCHAR(20),
        amount DECIMAL(10,2) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await pool.query(`
      INSERT IGNORE INTO landlords (id, full_name, email, password, plot_name)
      VALUES (1, 'Demo Landlord', 'landlord@demo.com', 'admin123', 'Sunrise Apartments')
    `);
    console.log('Database tables verified and ready.');
  } catch (err) {
    console.error('Database initialization error:', err.message);
  }
}
initDatabase();

const DARAJA_BASE = process.env.DARAJA_ENV === 'production'
  ? 'https://safaricom.co.ke'
  : 'https://safaricom.co.ke';

async function getDarajaToken() {
  const auth = Buffer.from(`${process.env.DARAJA_CONSUMER_KEY}:${process.env.DARAJA_CONSUMER_SECRET}`).toString('base64');
  const res = await axios.get(`${DARAJA_BASE}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${auth}` }
  });
  return res.data.access_token;
}

// 1. Landlord Sign Up (Register Account + Plot/Apartment Name)
app.post('/api/landlord/register', async (req, res) => {
  try {
    const { fullName, email, password, plotName } = req.body;
    if (!fullName || !email || !password || !plotName) {
      return res.status(400).json({ error: 'All fields including Plot/Apartment Name are required' });
    }
    const [existing] = await pool.query('SELECT id FROM landlords WHERE email = ?', [email]);
    if (existing.length > 0) return res.status(400).json({ error: 'Email already registered' });

    const [result] = await pool.query(
      'INSERT INTO landlords (full_name, email, password, plot_name) VALUES (?, ?, ?, ?)',
      [fullName, email, password, plotName]
    );
    res.json({ id: result.insertId, fullName, email, plotName });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Landlord Sign In
app.post('/api/landlord/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const [rows] = await pool.query('SELECT * FROM landlords WHERE email = ? AND password = ?', [email, password]);
    if (!rows[0]) return res.status(401).json({ error: 'Invalid email or password' });

    const l = rows[0];
    res.json({ id: l.id, fullName: l.full_name, email: l.email, plotName: l.plot_name });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Public: Get All Registered Plots/Apartments
app.get('/api/public/plots', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, plot_name, full_name FROM landlords ORDER BY plot_name ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Public: Get Occupied Houses for Selected Plot
app.get('/api/public/houses/:landlordId', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, room_no, unit_type, monthly_rent, tenant_name, phone, amount_paid FROM units WHERE landlord_id = ? AND tenant_name != "" ORDER BY room_no ASC',
      [req.params.landlordId]
    );
    res.json(rows.map(u => ({
      id: u.id,
      roomNo: u.room_no,
      type: u.unit_type,
      rent: Number(u.monthly_rent),
      tenantName: u.tenant_name,
      phone: u.phone || '',
      paid: Number(u.amount_paid)
    })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Get Specific Landlord's Dashboard Data
app.get('/api/dashboard/:landlordId', async (req, res) => {
  try {
    const lid = req.params.landlordId;
    const [unitRows] = await pool.query('SELECT * FROM units WHERE landlord_id = ? ORDER BY room_no ASC', [lid]);
    const [payRows] = await pool.query('SELECT * FROM payments WHERE landlord_id = ? ORDER BY id DESC', [lid]);

    const units = unitRows.map(u => ({
      id: u.id,
      roomNo: u.room_no,
      type: u.unit_type,
      rent: Number(u.monthly_rent),
      tenantName: u.tenant_name || '',
      phone: u.phone || '',
      paid: Number(u.amount_paid)
    }));

    const payments = payRows.map(p => ({
      id: p.id,
      receipt: p.receipt_no,
      roomNo: p.room_no,
      tenantName: p.tenant_name,
      phone: p.phone,
      amount: Number(p.amount),
      method: p.payment_method,
      date: new Date(p.paid_date).toISOString().split('T')[0]
    }));

    res.json({ units, payments });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Add House to Landlord's Plot
app.post('/api/units', async (req, res) => {
  try {
    const { landlordId, roomNo, type, rent } = req.body;
    if (!landlordId || !roomNo || !rent) return res.status(400).json({ error: 'House number and monthly rent are required' });

    const [dup] = await pool.query('SELECT id FROM units WHERE landlord_id = ? AND room_no = ?', [landlordId, roomNo.toUpperCase()]);
    if (dup.length > 0) return res.status(400).json({ error: 'That house number already exists in your plot' });

    await pool.query(
      'INSERT INTO units (landlord_id, room_no, unit_type, monthly_rent) VALUES (?, ?, ?, ?)',
      [landlordId, roomNo.toUpperCase(), type || 'Single House', Number(rent)]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 7. Delete House
app.delete('/api/units/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM units WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 8. Assign or Update Tenant
app.post('/api/units/:id/tenant', async (req, res) => {
  try {
    const tenantName = req.body.tenantName || '';
    const phone = req.body.phone || '';
    const resetPaid = tenantName === '' ? ', amount_paid = 0' : '';

    await pool.query(
      `UPDATE units SET tenant_name = ?, phone = ? ${resetPaid} WHERE id = ?`,
      [tenantName, phone, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// 9. Pay House Rent (Live Safaricom Daraja STK Push OR Instant Demo/Manual)
app.post('/api/pay', async (req, res) => {
  try {
    const { unitId, phone, amount, method } = req.body;
    const [rows] = await pool.query('SELECT * FROM units WHERE id = ?', [unitId]);
    const unit = rows[0];

    if (!unit) return res.status(404).json({ error: 'House not found' });
    if (!unit.tenant_name) return res.status(400).json({ error: 'House is currently vacant' });

    const payAmount = Math.round(Number(amount));
    if (payAmount <= 0) return res.status(400).json({ error: 'Enter a valid amount' });

    let cleanPhone = (phone || unit.phone || '').replace(/\s+/g, '');
    if (cleanPhone.startsWith('0')) cleanPhone = '254' + cleanPhone.slice(1);
    if (cleanPhone.startsWith('+')) cleanPhone = cleanPhone.slice(1);

    if (process.env.DARAJA_CONSUMER_KEY && process.env.DARAJA_CONSUMER_SECRET && method !== 'Manual') {
      const token = await getDarajaToken();
      const timestamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
      const shortcode = process.env.DARAJA_SHORTCODE;
      const password = Buffer.from(`${shortcode}${process.env.DARAJA_PASSKEY}${timestamp}`).toString('base64');

      const stkRes = await axios.post(
        `${DARAJA_BASE}/mpesa/stkpush/v1/processrequest`,
        {
          BusinessShortCode: shortcode,
          Password: password,
          Timestamp: timestamp,
          TransactionType: 'CustomerPayBillOnline',
          Amount: payAmount,
          PartyA: cleanPhone,
          PartyB: shortcode,
          PhoneNumber: cleanPhone,
          CallBackURL: process.env.DARAJA_CALLBACK_URL,
          AccountReference: `House-${unit.room_no}`,
          TransactionDesc: `Rent payment for ${unit.room_no}`
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      await pool.query(
        'INSERT INTO pending_stk (checkout_request_id, room_no, tenant_name, phone, amount) VALUES (?, ?, ?, ?, ?)',
        [stkRes.data.CheckoutRequestID, `${unit.landlord_id}:${unit.room_no}`, unit.tenant_name, cleanPhone, payAmount]
      );

      return res.json({
        stkSent: true,
        message: 'M-Pesa prompt sent to phone! Enter your M-Pesa PIN to complete payment.'
      });
    }

    const receiptCode = 'HP' + Math.random().toString(36).substring(2, 9).toUpperCase();
    const today = new Date().toISOString().split('T')[0];

    await pool.query('UPDATE units SET amount_paid = amount_paid + ? WHERE id = ?', [payAmount, unit.id]);
    await pool.query(
      'INSERT INTO payments (landlord_id, receipt_no, room_no, tenant_name, phone, amount, payment_method, paid_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [unit.landlord_id, receiptCode, unit.room_no, unit.tenant_name, cleanPhone, payAmount, method || 'M-Pesa', today]
    );

    const newBalance = Math.max(0, Number(unit.monthly_rent) - (Number(unit.amount_paid) + payAmount));
    res.json({
      stkSent: false,
      message: 'House payment recorded successfully!',
      payment: {
        receipt: receiptCode,
        roomNo: unit.room_no,
        tenantName: unit.tenant_name,
        amount: payAmount,
        balance: newBalance,
        date: today
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.response?.data?.errorMessage || err.message });
  }
});

// Safaricom Daraja Webhook Callback
app.post('/api/mpesa/callback', async (req, res) => {
  try {
    const callback = req.body?.Body?.stkCallback;
    if (callback && callback.ResultCode === 0) {
      const checkoutId = callback.CheckoutRequestID;
      const items = callback.CallbackMetadata?.Item || [];
      const mpesaReceipt = items.find(i => i.Name === 'MpesaReceiptNumber')?.Value || 'MPESA-OK';

      const [pending] = await pool.query('SELECT * FROM pending_stk WHERE checkout_request_id = ?', [checkoutId]);
      if (pending[0]) {
        const p = pending[0];
        const [landlordId, roomNo] = p.room_no.includes(':') ? p.room_no.split(':') : [1, p.room_no];
        const today = new Date().toISOString().split('T')[0];

        await pool.query('UPDATE units SET amount_paid = amount_paid + ? WHERE landlord_id = ? AND room_no = ?', [p.amount, landlordId, roomNo]);
        await pool.query(
          'INSERT INTO payments (landlord_id, receipt_no, room_no, tenant_name, phone, amount, payment_method, paid_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [landlordId, mpesaReceipt, roomNo, p.tenant_name, p.phone, p.amount, 'M-Pesa STK', today]
        );
        await pool.query('DELETE FROM pending_stk WHERE checkout_request_id = ?', [checkoutId]);
      }
    }
    res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 10. Reset Month for Specific Landlord
app.post('/api/reset-month/:landlordId', async (req, res) => {
  try {
    await pool.query('UPDATE units SET amount_paid = 0 WHERE landlord_id = ?', [req.params.landlordId]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 11. Export Balances CSV for Specific Landlord
app.get('/api/export-csv/:landlordId', async (req, res) => {
  try {
    const [units] = await pool.query('SELECT * FROM units WHERE landlord_id = ? ORDER BY room_no ASC', [req.params.landlordId]);
    const rows = [
      ['House No', 'House Type', 'Tenant Name', 'Phone', 'Monthly Rent (KES)', 'Paid (KES)', 'Balance/Arrears (KES)', 'Status'],
      ...units.map(u => {
        const rent = Number(u.monthly_rent);
        const paid = Number(u.amount_paid);
        const bal = rent - paid;
        const status = !u.tenant_name ? 'Vacant' : (bal <= 0 ? 'Paid in Full' : 'Arrears');
        return [u.room_no, u.unit_type, u.tenant_name || '-', u.phone || '-', rent, paid, Math.max(0, bal), status];
      })
    ];
    res.header('Content-Type', 'text/csv');
    res.attachment('plot-house-balances.csv');
    res.send(rows.map(r => r.join(',')).join('\n'));
  } catch (err) {
    res.status(500).send(err.message);
  }
});

// 12. Export Receipts CSV for Specific Landlord
app.get('/api/export-receipts/:landlordId', async (req, res) => {
  try {
    const [payments] = await pool.query('SELECT * FROM payments WHERE landlord_id = ? ORDER BY id DESC', [req.params.landlordId]);
    const rows = [
      ['Receipt No', 'Date', 'House No', 'Tenant Name', 'Phone', 'Amount (KES)', 'Method'],
      ...payments.map(p => [
        p.receipt_no,
        new Date(p.paid_date).toISOString().split('T')[0],
        p.room_no,
        p.tenant_name,
        p.phone,
        Number(p.amount),
        p.payment_method
      ])
    ];
    res.header('Content-Type', 'text/csv');
    res.attachment('plot-receipts-history.csv');
    res.send(rows.map(r => r.join(',')).join('\n'));
  } catch (err) {
    res.status(500).send(err.message);
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, '0.0.0.0', () => {console.log(`Multi-Landlord House Payment Portal running at http://localhost:${PORT}`);
});