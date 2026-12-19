CREATE DATABASE IF NOT EXISTS house_payment_rent;
USE house_payment_rent;

CREATE TABLE IF NOT EXISTS landlords (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  password VARCHAR(100) NOT NULL,
  plot_name VARCHAR(150) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS units (
  id INT AUTO_INCREMENT PRIMARY KEY,
  landlord_id INT NOT NULL DEFAULT 1,
  room_no VARCHAR(20) NOT NULL,
  unit_type VARCHAR(50),
  monthly_rent DECIMAL(10,2) NOT NULL,
  tenant_name VARCHAR(100),
  phone VARCHAR(20),
  amount_paid DECIMAL(10,2) DEFAULT 0.00
);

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
);

CREATE TABLE IF NOT EXISTS pending_stk (
  checkout_request_id VARCHAR(100) PRIMARY KEY,
  room_no VARCHAR(20) NOT NULL,
  tenant_name VARCHAR(100),
  phone VARCHAR(20),
  amount DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT IGNORE INTO landlords (id, full_name, email, password, plot_name) VALUES
(1, 'Demo Landlord', 'landlord@demo.com', 'admin123', 'Sunrise Apartments');

INSERT IGNORE INTO units (id, landlord_id, room_no, unit_type, monthly_rent, tenant_name, phone, amount_paid) VALUES
(1, 1, 'H1', '1 Bedroom', 12000, 'Brian Ochieng', '254712345678', 12000),
(2, 1, 'H2', 'Bedsitter', 6500, 'Mercy Wanjiku', '254723456789', 4000),
(3, 1, 'H3', '2 Bedroom', 18000, '', '', 0);