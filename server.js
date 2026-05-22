const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const fs = require('fs');
const multer = require('multer');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
require('dotenv').config();
const path = require('path');

// Notification service (FCM)
const notificationService = require('./server/notificationService');
const weatherScheduler = require('./server/weatherScheduler');
const notificationApi = require('./server/notificationApi');

// Determine service account path:
// 1) Prefer explicit env var FIREBASE_SERVICE_ACCOUNT
// 2) Else use a file inside the repo at server/aquatrade-firebase-key.json (recommended)
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT
  ? path.resolve(process.env.FIREBASE_SERVICE_ACCOUNT)
  : path.resolve(path.join(__dirname, 'server', 'aquatrade-firebase-key.json'));
console.log('Using Firebase service account path:', serviceAccountPath);
notificationService.init(serviceAccountPath);
app.use(cors());
app.use(express.json());

const UPLOAD_DIR = 'uploads';
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR);
app.use('/uploads', express.static(UPLOAD_DIR));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const timestamp = Date.now();
    const safeName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
    cb(null, `${timestamp}_${safeName}`);
  },
});
const upload = multer({ storage });

const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: 'sql123456',
  database: 'aquatrade',
});

db.connect((err) => {
  if (err) {
    console.error('❌  MySQL connection failed:', err.message);
  } else {
    console.log('✅  Connected to aquatrade database');
    initializeOperationsTables();
    // Start daily scheduler after DB is connected
    try {
      weatherScheduler.scheduleDaily(db);
    } catch (e) {
      console.warn('Weather scheduler failed to start:', e.message || e);
    }
  }
});

// Online users map: userId -> socket.id (supports single-device mapping for now)
const onlineUsers = new Map();

// ── Initialize Operations Tables ──────────────────────────────────────────────
const initializeOperationsTables = () => {
  // Create trips table
  const createTripsTable = `
    CREATE TABLE IF NOT EXISTS trips (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_id INT NOT NULL,
      trip_date DATE NOT NULL,
      total_catch_kg DECIMAL(10, 2) DEFAULT 0,
      total_revenue DECIMAL(12, 2) DEFAULT 0,
      trip_status ENUM('planned', 'ongoing', 'completed', 'cancelled') DEFAULT 'planned',
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `;

  // Create catches table
  const createCatchesTable = `
    CREATE TABLE IF NOT EXISTS catches (
      id INT PRIMARY KEY AUTO_INCREMENT,
      trip_id INT NOT NULL,
      fish_type VARCHAR(100) NOT NULL,
      quantity_kg DECIMAL(10, 2) NOT NULL,
      price_per_kg DECIMAL(10, 2) NOT NULL,
      total_price DECIMAL(12, 2) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE
    )
  `;

  // Create expenses table
  const createExpensesTable = `
    CREATE TABLE IF NOT EXISTS expenses (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_id INT NOT NULL,
      trip_id INT,
      category ENUM('fuel', 'equipment', 'ice_storage', 'crew', 'repair', 'other') NOT NULL,
      amount DECIMAL(12, 2) NOT NULL,
      expense_date DATE NOT NULL,
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE
    )
  `;

    // Create revenues table
    const createRevenuesTable = `
      CREATE TABLE IF NOT EXISTS revenues (
        id INT PRIMARY KEY AUTO_INCREMENT,
        user_id INT NOT NULL,
        trip_id INT NULL,
        amount DECIMAL(12,2) NOT NULL,
        revenue_date DATE NOT NULL,
        trip_name VARCHAR(255),
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE SET NULL
      )
    `;

    // Create fisherman_follows_buyers table (fishermen following buyers)
    const createFishermanFollowsBuyers = `
      CREATE TABLE IF NOT EXISTS fisherman_follows_buyers (
        id INT PRIMARY KEY AUTO_INCREMENT,
        fisherman_id INT NOT NULL,
        buyer_id INT NOT NULL,
        followed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY unique_follow (fisherman_id, buyer_id),
        FOREIGN KEY (fisherman_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `;

  // Create orders table
  const createOrdersTable = `
    CREATE TABLE IF NOT EXISTS orders (
      id INT PRIMARY KEY AUTO_INCREMENT,
      fisherman_id INT NOT NULL,
      buyer_id INT NOT NULL,
      fish_type VARCHAR(100) NOT NULL,
      quantity_kg DECIMAL(10, 2) NOT NULL,
      unit_price DECIMAL(12, 2) NOT NULL,
      total_amount DECIMAL(12, 2) NOT NULL,
      order_date DATE NOT NULL,
      status ENUM('pending', 'accepted', 'rejected', 'completed', 'cancelled') DEFAULT 'pending',
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (fisherman_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `;

  // Create listings table
  const createListingsTable = `
    CREATE TABLE IF NOT EXISTS listings (
      id INT PRIMARY KEY AUTO_INCREMENT,
      fisherman_id INT NOT NULL,
      fish_type VARCHAR(100) NOT NULL,
      quantity_kg DECIMAL(10, 2) NOT NULL,
      quality_grade ENUM('A', 'B', 'C') DEFAULT 'B',
      catch_zone VARCHAR(100) NOT NULL,
      unit_price DECIMAL(12, 2) NOT NULL,
      listing_type ENUM('fixed', 'auction') DEFAULT 'fixed',
      min_order_kg DECIMAL(10, 2) DEFAULT 5,
      delivery_method ENUM('pickup', 'delivery', 'both') DEFAULT 'pickup',
      pickup_location VARCHAR(255),
      available_from ENUM('now', 'in1h', 'in2h', 'tomorrow_am') DEFAULT 'now',
      expires_in INT DEFAULT 24,
      status ENUM('draft', 'active', 'sold', 'expired', 'cancelled') DEFAULT 'draft',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (fisherman_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `;

  db.query(createTripsTable, (err) => {
    if (err && err.code !== 'ER_TABLE_EXISTS_ERROR') console.error('Trips table error:', err);
  });

  db.query(createCatchesTable, (err) => {
    if (err && err.code !== 'ER_TABLE_EXISTS_ERROR') console.error('Catches table error:', err);
  });

  db.query(createExpensesTable, (err) => {
    if (err && err.code !== 'ER_TABLE_EXISTS_ERROR') console.error('Expenses table error:', err);
  });

  db.query(createRevenuesTable, (err) => {
    if (err && err.code !== 'ER_TABLE_EXISTS_ERROR') console.error('Revenues table error:', err);
  });

    db.query(createFishermanFollowsBuyers, (err) => {
      if (err && err.code !== 'ER_TABLE_EXISTS_ERROR') console.error('Fisherman follows buyers table error:', err);
    });

  db.query(createOrdersTable, (err) => {
    if (err && err.code !== 'ER_TABLE_EXISTS_ERROR') console.error('Orders table error:', err);
  });

  db.query(createListingsTable, (err) => {
    if (err && err.code !== 'ER_TABLE_EXISTS_ERROR') console.error('Listings table error:', err);
  });

  const addListingImageColumn = `ALTER TABLE listings ADD COLUMN image_url VARCHAR(255) NULL`;
  db.query(addListingImageColumn, (err) => {
    if (err && err.code !== 'ER_DUP_FIELDNAME') console.error('Listings image column error:', err);
  });

  const addAuctionColumns = [
    `ALTER TABLE listings ADD COLUMN starting_bid DECIMAL(12, 2) NULL`,
    `ALTER TABLE listings ADD COLUMN current_bid DECIMAL(12, 2) NULL`,
    `ALTER TABLE listings ADD COLUMN bids_count INT DEFAULT 0`,
    `ALTER TABLE listings ADD COLUMN auction_end_time DATETIME NULL`,
  ];

  addAuctionColumns.forEach(sql => {
    db.query(sql, (err) => {
      if (err && err.code !== 'ER_DUP_FIELDNAME') {
        // Silently ignore if column already exists
      }
    });
  });

  // Add rating column to orders if it doesn't exist
  const addOrderRatingColumn = `ALTER TABLE orders ADD COLUMN rating DECIMAL(2, 1) NULL DEFAULT NULL`;
  db.query(addOrderRatingColumn, (err) => {
    if (err && err.code !== 'ER_DUP_FIELDNAME') {
      // Silently ignore if column already exists
    }
  });

  // ── Create Community Tables ────────────────────────────────────────────────
  const createFollowsTable = `
    CREATE TABLE IF NOT EXISTS buyer_follows_fisherman (
      id INT PRIMARY KEY AUTO_INCREMENT,
      buyer_id INT NOT NULL,
      fisherman_id INT NOT NULL,
      followed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY unique_follow (buyer_id, fisherman_id),
      FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (fisherman_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `;

  const createNotificationsTable = `
    CREATE TABLE IF NOT EXISTS notifications (
      id INT PRIMARY KEY AUTO_INCREMENT,
      buyer_id INT NOT NULL,
      fisherman_id INT NOT NULL,
      notification_type ENUM('new_catch', 'auction_started', 'order_confirmed', 'price_update') NOT NULL,
      title VARCHAR(255) NOT NULL,
      description TEXT NOT NULL,
      related_id INT,
      is_read BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (fisherman_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `;

  const createFcmTokensTable = `
    CREATE TABLE IF NOT EXISTS fcm_tokens (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_id INT NOT NULL,
      user_type ENUM('buyer', 'fisherman') NOT NULL,
      fcm_token VARCHAR(500) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY unique_fcm_token (user_id, fcm_token),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `;

  db.query(createFollowsTable, (err) => {
    if (err && err.code !== 'ER_TABLE_EXISTS_ERROR') console.error('Follows table error:', err);
  });

  db.query(createNotificationsTable, (err) => {
    if (err && err.code !== 'ER_TABLE_EXISTS_ERROR') console.error('Notifications table error:', err);
  });

  db.query(createFcmTokensTable, (err) => {
    if (err && err.code !== 'ER_TABLE_EXISTS_ERROR') console.error('FCM tokens table error:', err);
  });

  // Create conversations and messages tables for chat
  const createConversationsTable = `
    CREATE TABLE IF NOT EXISTS conversations (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_a INT NOT NULL,
      user_b INT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY unique_pair (user_a, user_b)
    )
  `;

  const createMessagesTable = `
    CREATE TABLE IF NOT EXISTS messages (
      message_id INT PRIMARY KEY AUTO_INCREMENT,
      conversation_id INT NULL,
      sender_id INT NOT NULL,
      receiver_id INT NOT NULL,
      message_text TEXT NULL,
      attachment_url VARCHAR(255) NULL,
      message_type ENUM('text','image','voice') DEFAULT 'text',
      status ENUM('sent','delivered','read') DEFAULT 'sent',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE SET NULL
    )
  `;

  db.query(createConversationsTable, (err) => {
    if (err && err.code !== 'ER_TABLE_EXISTS_ERROR') console.error('Conversations table error:', err);
  });

  db.query(createMessagesTable, (err) => {
    if (err && err.code !== 'ER_TABLE_EXISTS_ERROR') console.error('Messages table error:', err);
  });
};

// ── POST /api/login ──────────────────────────────────────────────────────────
app.post('/api/login', (req, res) => {
  const { credential, password, role } = req.body;
  if (!credential || !password || !role)
    return res.status(400).json({ success: false, message: 'All fields are required.' });

  const sql = `
    SELECT id, name, role, verified, zone, boat_id, mobile, nic, email, created_at, avatar
    FROM users
    WHERE (mobile = ? OR email = ?)
      AND password = ?
      AND role = ?
    LIMIT 1
  `;

  db.query(sql, [credential, credential, password, role], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: 'Server error.' });
    if (results.length === 0)
      return res.status(401).json({ success: false, message: 'Invalid credentials or role.' });

    const user = results[0];
    if (user.verified !== 1)
      return res.status(403).json({ success: false, message: 'Account not verified yet.' });

    // Format avatar URL if it exists
    let avatar = user.avatar;
    if (avatar && !avatar.startsWith('http')) {
      avatar = `${req.protocol}://${req.get('host')}${avatar}`;
      console.log('🖼️  Avatar URL constructed:', avatar);
    }
    console.log('👤 User avatar from DB:', user.avatar, '| Formatted:', avatar);

    return res.json({
      success: true,
      message: `Welcome back, ${user.name}!`,
      user: {
        id:       user.id,
        name:     user.name,
        role:     user.role,
        zone:     user.zone,
        boat_id:  user.boat_id,
        mobile:   user.mobile,
        nic:      user.nic,
        email:    user.email,
        verified: user.verified,
        created_at: user.created_at,
        avatar:   avatar,
      },
    });
  });
});

// ── POST /api/register ───────────────────────────────────────────────────────
app.post('/api/register', (req, res) => {
  const { fullName, mobile, nic, zone, email, password, role, boatId } = req.body;
  if (!fullName || !mobile || !nic || !password || !role)
    return res.status(400).json({ success: false, message: 'Required fields are missing.' });

  const verified = role === 'buyer' ? 1 : 0;
  const sql = `INSERT INTO users (name, mobile, nic, zone, email, password, role, boat_id, verified)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;

  db.query(sql, [fullName, mobile, nic, zone || null, email || null, password, role, boatId || null, verified],
    (err, result) => {
      if (err) {
        if (err.code === 'ER_DUP_ENTRY')
          return res.status(409).json({ success: false, message: 'Mobile or email already registered.' });
        return res.status(500).json({ success: false, message: 'Server error.' });
      }
      return res.json({ success: true, message: 'Account created!', userId: result.insertId });
    }
  );
});

// ── GET /api/zones ───────────────────────────────────────────────────────────
app.get('/api/zones', (req, res) => {
  db.query('SELECT id, name, region FROM zones ORDER BY region, name', (err, results) => {
    if (err) {
      return res.json([
        { id: 1,  name: 'Negombo',     region: 'Western' },
        { id: 2,  name: 'Colombo',     region: 'Western' },
        { id: 3,  name: 'Galle',       region: 'Southern' },
        { id: 4,  name: 'Matara',      region: 'Southern' },
        { id: 5,  name: 'Hambantota',  region: 'Southern' },
        { id: 6,  name: 'Trincomalee', region: 'Eastern' },
        { id: 7,  name: 'Batticaloa',  region: 'Eastern' },
        { id: 8,  name: 'Jaffna',      region: 'Northern' },
        { id: 9,  name: 'Chilaw',      region: 'North Western' },
        { id: 10, name: 'Puttalam',    region: 'North Western' },
      ]);
    }
    res.json(results);
  });
});

// ── GET /api/user/:id ─────────────────────────────────────────────────────────
app.get('/api/user/:id', (req, res) => {
  db.query(
    'SELECT id, name, mobile, nic, zone, email, boat_id, verified, created_at, role, avatar FROM users WHERE id = ?',
    [req.params.id], (err, results) => {
      if (err || results.length === 0)
        return res.status(404).json({ success: false, message: 'User not found.' });
      
      const user = results[0];
      // Format avatar URL if it exists
      if (user.avatar && !user.avatar.startsWith('http')) {
        user.avatar = `${req.protocol}://${req.get('host')}${user.avatar}`;
      }
      
      res.json({ success: true, user: user });
    }
  );
});

// ── PUT /api/user/:id ─────────────────────────────────────────────────────────
app.put('/api/user/:id', (req, res) => {
  const { name, email, zone } = req.body;
  db.query(
    'UPDATE users SET name = ?, email = ?, zone = ? WHERE id = ?',
    [name, email || null, zone, req.params.id], (err) => {
      if (err) return res.status(500).json({ success: false, message: 'Update failed.' });
      res.json({ success: true });
    }
  );
});

// ── POST /api/user/:id/upload-avatar ──────────────────────────────────────────
app.post('/api/user/:id/upload-avatar', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No file uploaded.' });
  }

  const avatarUrl = `/uploads/${req.file.filename}`;
  const userId = req.params.id;

  // Add avatar column to users table if it doesn't exist
  const addAvatarColumn = `ALTER TABLE users ADD COLUMN avatar VARCHAR(255) NULL`;
  db.query(addAvatarColumn, (err) => {
    if (err && err.code !== 'ER_DUP_FIELDNAME') {
      console.error('Avatar column error:', err);
    }

    // Update user avatar
    db.query(
      'UPDATE users SET avatar = ? WHERE id = ?',
      [avatarUrl, userId], (err) => {
        if (err) {
          return res.status(500).json({ success: false, message: 'Failed to update avatar.' });
        }
        res.json({ success: true, avatar: avatarUrl });
      }
    );
  });
});

// ── POST /api/expenses ─────────────────────────────────────────────────────────
app.post('/api/expenses', (req, res) => {
  const { user_id, category, amount, expense_date, notes, trip_name } = req.body;
  if (!user_id || !category || !amount || !expense_date)
    return res.status(400).json({ success: false, message: 'Required fields missing.' });

  const sql = `INSERT INTO expenses (user_id, category, amount, expense_date, notes, trip_name)
               VALUES (?, ?, ?, ?, ?, ?)`;
  db.query(sql, [user_id, category, amount, expense_date, notes || null, trip_name || 'Trip'], (err, result) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to add expense.' });
    res.json({ success: true, expenseId: result.insertId });
  });
});

// ── GET /api/expenses (with query params) ──────────────────────────────────────
app.get('/api/expenses', (req, res) => {
  const { userId, startDate, endDate } = req.query;
  if (!userId) {
    return res.status(400).json({ success: false, message: 'userId is required.' });
  }

  let sql = `SELECT id, trip_id, category, amount, expense_date, notes, COALESCE(trip_name, 'Trip') as trip_name 
             FROM expenses 
             WHERE user_id = ?`;
  let params = [userId];
  
  if (startDate && endDate) {
    sql += ` AND expense_date BETWEEN ? AND ?`;
    params.push(startDate, endDate);
  }
  
  sql += ` ORDER BY expense_date DESC`;
  
  db.query(sql, params, (err, results) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to fetch expenses.' });
    res.json({ success: true, expenses: results });
  });
});

// ── GET /api/expenses/:userId ──────────────────────────────────────────────────
app.get('/api/expenses/:userId', (req, res) => {
  const { startDate, endDate } = req.query;
  let sql = `SELECT id, trip_id, category, amount, expense_date, notes, COALESCE(trip_name, 'Trip') as trip_name FROM expenses 
             WHERE user_id = ?`;
  let params = [req.params.userId];
  
  if (startDate && endDate) {
    sql += ` AND expense_date BETWEEN ? AND ?`;
    params.push(startDate, endDate);
  }
  
  sql += ` ORDER BY expense_date DESC`;
  
  db.query(sql, params, (err, results) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to fetch expenses.' });
    res.json({ success: true, expenses: results });
  });
});

// ── GET /api/operations/expenses-breakdown/:userId ────────────────────────────
app.get('/api/operations/expenses-breakdown/:userId', (req, res) => {
  const sql = `SELECT category, SUM(amount) as total, COUNT(*) as count 
               FROM expenses 
               WHERE user_id = ? AND MONTH(expense_date) = MONTH(NOW()) AND YEAR(expense_date) = YEAR(NOW())
               GROUP BY category`;
  db.query(sql, [req.params.userId], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to fetch breakdown.' });
    res.json({ success: true, breakdown: results });
  });
});

// ── POST /api/trips ────────────────────────────────────────────────────────────
app.post('/api/trips', (req, res) => {
  const { user_id, trip_date, trip_status, notes } = req.body;
  if (!user_id || !trip_date)
    return res.status(400).json({ success: false, message: 'Required fields missing.' });

  const sql = `INSERT INTO trips (user_id, trip_date, trip_status, notes)
               VALUES (?, ?, ?, ?)`;
  db.query(sql, [user_id, trip_date, trip_status || 'planned', notes || null], (err, result) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to create trip.' });
    res.json({ success: true, tripId: result.insertId });
  });
});

// ── GET /api/trips/:userId ────────────────────────────────────────────────────
app.get('/api/trips/:userId', (req, res) => {
  const sql = `SELECT id, trip_date, total_catch_kg, total_revenue, trip_status, notes 
               FROM trips WHERE user_id = ? ORDER BY trip_date DESC`;
  db.query(sql, [req.params.userId], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to fetch trips.' });
    res.json({ success: true, trips: results });
  });
});

// ── POST /api/orders ───────────────────────────────────────────────────────────
app.post('/api/orders', (req, res) => {
  const { fisherman_id, buyer_id, fish_type, quantity_kg, unit_price, order_date, notes } = req.body;
  if (!fisherman_id || !buyer_id || !fish_type || !quantity_kg || !unit_price || !order_date)
    return res.status(400).json({ success: false, message: 'Required fields missing.' });

  const total_amount = parseFloat(quantity_kg) * parseFloat(unit_price);
  const sql = `INSERT INTO orders (fisherman_id, buyer_id, fish_type, quantity_kg, unit_price, total_amount, order_date, notes)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
  db.query(sql, [fisherman_id, buyer_id, fish_type, quantity_kg, unit_price, total_amount, order_date, notes || null], (err, result) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to create order.' });
    res.json({ success: true, orderId: result.insertId });
  });
});

// ── GET /api/orders/fisherman/:userId ──────────────────────────────────────────
app.get('/api/orders/fisherman/:userId', (req, res) => {
  const sql = `SELECT o.id, o.fish_type, o.quantity_kg, o.unit_price, o.total_amount, o.order_date, o.status, o.notes,
                      b.name AS buyer_name, b.zone AS buyer_zone
               FROM orders o
               JOIN users b ON o.buyer_id = b.id
               WHERE o.fisherman_id = ?
               ORDER BY o.order_date DESC`;
  db.query(sql, [req.params.userId], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to fetch orders.' });
    res.json({ success: true, orders: results });
  });
});

// ── GET /api/orders/buyer/:userId ───────────────────────────────────────────────
app.get('/api/orders/buyer/:userId', (req, res) => {
  const sql = `SELECT o.id, o.fish_type, o.quantity_kg, o.unit_price, o.total_amount, o.order_date, o.status, o.notes,
                      f.name AS fisherman_name, f.zone AS fisherman_zone
               FROM orders o
               JOIN users f ON o.fisherman_id = f.id
               WHERE o.buyer_id = ?
               ORDER BY o.order_date DESC`;
  db.query(sql, [req.params.userId], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to fetch buyer orders.' });
    res.json({ success: true, orders: results });
  });
});

// ── PATCH /api/orders/:orderId ─────────────────────────────────────────────────
app.patch('/api/orders/:orderId', (req, res) => {
  const { status, notes } = req.body;
  if (!status && notes === undefined)
    return res.status(400).json({ success: false, message: 'Nothing to update.' });

  const updates = [];
  const values = [];
  if (status) {
    updates.push('status = ?');
    values.push(status);
  }
  if (notes !== undefined) {
    updates.push('notes = ?');
    values.push(notes);
  }
  values.push(req.params.orderId);

  const sql = `UPDATE orders SET ${updates.join(', ')} WHERE id = ?`;
  db.query(sql, values, (err) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to update order.' });
    res.json({ success: true });
  });
});

// ── POST /api/catches ──────────────────────────────────────────────────────────
app.post('/api/catches', (req, res) => {
  const { trip_id, fish_type, quantity_kg, price_per_kg } = req.body;
  if (!trip_id || !fish_type || !quantity_kg || !price_per_kg)
    return res.status(400).json({ success: false, message: 'Required fields missing.' });

  const total_price = quantity_kg * price_per_kg;
  const sql = `INSERT INTO catches (trip_id, fish_type, quantity_kg, price_per_kg, total_price)
               VALUES (?, ?, ?, ?, ?)`;
  db.query(sql, [trip_id, fish_type, quantity_kg, price_per_kg, total_price], (err, result) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to add catch.' });

    // Update trip totals
    const updateTripSql = `UPDATE trips SET total_catch_kg = total_catch_kg + ?, total_revenue = total_revenue + ? WHERE id = ?`;
    db.query(updateTripSql, [quantity_kg, total_price, trip_id], (err) => {
      if (err) console.error('Failed to update trip totals:', err);
    });

    res.json({ success: true, catchId: result.insertId });
  });
});

// ── GET /api/operations/summary/:userId ────────────────────────────────────────
app.get('/api/operations/summary/:userId', (req, res) => {
  const userId = req.params.userId;
  // Allow callers to request a date range. If not provided, default to current month.
  const { startDate: qStart, endDate: qEnd } = req.query;
  const today = new Date();
  const defaultStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const defaultEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);

  const startRange = qStart || defaultStart.toISOString().split('T')[0];
  const endRange = qEnd || defaultEnd.toISOString().split('T')[0];
  console.log(`Summary request for user ${userId} range ${startRange} -> ${endRange}`);

  // Query revenues table instead of orders table
  const revenueQuery = `SELECT COALESCE(SUM(amount), 0) as revenue FROM revenues 
                        WHERE user_id = ? AND revenue_date BETWEEN ? AND ?`;
  const expensesQuery = `SELECT COALESCE(SUM(amount), 0) as expenses FROM expenses 
                         WHERE user_id = ? AND expense_date BETWEEN ? AND ?`;
  const monthlyRevenueQuery = `SELECT MONTH(revenue_date) AS month, SUM(amount) AS value FROM revenues 
                               WHERE user_id = ? AND revenue_date >= ? GROUP BY month`;
  const monthlyExpensesQuery = `SELECT MONTH(expense_date) AS month, SUM(amount) AS value FROM expenses 
                                WHERE user_id = ? AND expense_date >= ? GROUP BY month`;

  db.query(revenueQuery, [userId, startRange, endRange], (err, revenueResults) => {
    if (err) return res.status(500).json({ success: false, message: 'Server error.' });
    console.log('SQL revenueResults:', revenueResults);

    db.query(expensesQuery, [userId, startRange, endRange], (err, expensesResults) => {
      if (err) return res.status(500).json({ success: false, message: 'Server error.' });
      console.log('SQL expensesResults:', expensesResults);

      // For monthly series use either the provided startDate or 5 months ago
      const monthlyStartDate = qStart ? new Date(qStart) : new Date(today.getFullYear(), today.getMonth() - 5, 1);
      const monthlyStart = monthlyStartDate.toISOString().split('T')[0];
      db.query(monthlyRevenueQuery, [userId, monthlyStart], (err, monthlyRevenueResults) => {
        if (err) return res.status(500).json({ success: false, message: 'Server error.' });

        db.query(monthlyExpensesQuery, [userId, monthlyStart], (err, monthlyExpensesResults) => {
          if (err) return res.status(500).json({ success: false, message: 'Server error.' });
          console.log('SQL monthlyRevenueResults:', monthlyRevenueResults);
          console.log('SQL monthlyExpensesResults:', monthlyExpensesResults);

          const revenue = parseFloat(revenueResults[0].revenue) || 0;
          const expenses = parseFloat(expensesResults[0].expenses) || 0;
          const netProfit = revenue - expenses;
          const profitMargin = revenue > 0 ? Math.round((netProfit / revenue) * 100) : 0;

          const monthLabels = [];
          const revenueSeries = [];
          const expensesSeries = [];
          for (let i = 5; i >= 0; i -= 1) {
            const dt = new Date(today.getFullYear(), today.getMonth() - i, 1);
            const label = dt.toLocaleString('en-US', { month: 'short' });
            const monthNumber = dt.getMonth() + 1;
            monthLabels.push(label);
            const revenueRow = monthlyRevenueResults.find((row) => row.month === monthNumber);
            const expenseRow = monthlyExpensesResults.find((row) => row.month === monthNumber);
            revenueSeries.push(revenueRow ? parseFloat(revenueRow.value) : 0);
            expensesSeries.push(expenseRow ? parseFloat(expenseRow.value) : 0);
          }

          res.json({
            success: true,
            summary: {
              net_profit: netProfit,
              revenue,
              expenses,
              profit_margin: profitMargin,
              revenue_vs_costs: {
                months: monthLabels,
                revenue: revenueSeries,
                costs: expensesSeries,
              },
            },
          });
        });
      });
    });
  });
});

// ── POST /api/listings ────────────────────────────────────────────────────────
app.post('/api/listings', upload.single('image'), (req, res) => {
  const { fisherman_id, fish_type, quantity_kg, quality_grade, catch_zone, unit_price, listing_type, min_order_kg, delivery_method, pickup_location, available_from, expires_in, status, starting_bid, current_bid, bids_count, auction_end_time } = req.body;
  if (!fisherman_id || !fish_type || !quantity_kg || !catch_zone || !unit_price)
    return res.status(400).json({ success: false, message: 'Required fields missing.' });

  let imageUrl = null;
  if (req.file) {
    imageUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
  } else if (req.body.image_url) {
    imageUrl = req.body.image_url;
  }

  const sql = `INSERT INTO listings (fisherman_id, fish_type, quantity_kg, quality_grade, catch_zone, unit_price, listing_type, min_order_kg, delivery_method, pickup_location, available_from, expires_in, status, image_url, starting_bid, current_bid, bids_count, auction_end_time)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
  db.query(sql, [fisherman_id, fish_type, quantity_kg, quality_grade || 'B', catch_zone, unit_price, listing_type || 'fixed', min_order_kg || 5, delivery_method || 'pickup', pickup_location || null, available_from || 'now', expires_in || 24, status || 'active', imageUrl, starting_bid || null, current_bid || null, bids_count || 0, auction_end_time || null], (err, result) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to create listing.' });
    
    const listingId = result.insertId;
    
    // ✅ AUTO-CREATE NOTIFICATIONS FOR ALL FOLLOWERS
    // Get all buyers following this fisherman
    const getFollowersQuery = `
      SELECT buyer_id FROM buyer_follows_fisherman WHERE fisherman_id = ?
    `;
    
    db.query(getFollowersQuery, [fisherman_id], (err, followers) => {
      if (err) {
        console.error('Error fetching followers:', err);
        return res.json({ success: true, listingId: listingId });
      }
      
      if (followers.length === 0) {
        console.log(`📭 No followers for fisherman ${fisherman_id}, no notifications created`);
        return res.json({ success: true, listingId: listingId });
      }
      
      // Get fisherman name for notification
      const getFishermanQuery = `SELECT name FROM users WHERE id = ?`;
      db.query(getFishermanQuery, [fisherman_id], (err, fishermanData) => {
        if (err || !fishermanData.length) {
          console.error('Error fetching fisherman:', err);
          return res.json({ success: true, listingId: listingId });
        }
        
        const fishermanName = fishermanData[0].name;
        const notificationTitle = `New ${fish_type} catch available`;
        const notificationDescription = `${fishermanName} just uploaded a new catch: ${quantity_kg}kg ${fish_type}`;
        
        // Create notification for each follower
        const notificationSql = `
          INSERT INTO notifications (buyer_id, fisherman_id, notification_type, title, description, related_id)
          VALUES (?, ?, 'new_catch', ?, ?, ?)
        `;
        
        followers.forEach(follower => {
          db.query(notificationSql, [follower.buyer_id, fisherman_id, notificationTitle, notificationDescription, listingId], (err) => {
            if (err) {
              console.error('Error creating notification:', err);
            } else {
              console.log(`✅ Notification created for buyer ${follower.buyer_id}`);
            }
          });
        });

        // Send FCM push notifications (topic + tokens)
        try {
          notificationService.sendListingNotification(db, {
            id: listingId,
            fisherman_id: fisherman_id,
            fish_type,
            quantity_kg,
            unit_price,
            catch_zone,
            image_url: imageUrl,
          });
        } catch (e) {
          console.warn('Failed to send FCM listing notification', e.message || e);
        }

        res.json({ success: true, listingId: listingId, notificationsSent: followers.length });
      });
    });
  });
});

// ── GET /api/listings/fisherman/:userId ────────────────────────────────────
app.get('/api/listings/fisherman/:userId', (req, res) => {
  const sql = `SELECT l.id, l.fish_type, l.quantity_kg, l.quality_grade, l.catch_zone, l.unit_price, l.listing_type, l.min_order_kg, l.delivery_method, l.pickup_location, l.available_from, l.expires_in, l.status, l.image_url, l.created_at, l.updated_at,
                      u.name AS fisherman_name, u.zone AS fisherman_zone, u.mobile AS phone_number
               FROM listings l
               JOIN users u ON l.fisherman_id = u.id
               WHERE l.fisherman_id = ? ORDER BY l.created_at DESC`;
  db.query(sql, [req.params.userId], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to fetch listings.' });
    res.json({ success: true, listings: results });
  });
});

// ── GET /api/listings ────────────────────────────────────────────────────────
app.get('/api/listings', (req, res) => {
    const sql = `SELECT l.id, l.fisherman_id, l.fish_type, l.quantity_kg, l.quality_grade, l.catch_zone, l.unit_price, l.listing_type, l.min_order_kg, l.delivery_method, l.pickup_location, l.available_from, l.expires_in, l.status, l.image_url, l.created_at, l.starting_bid, l.current_bid, l.bids_count, l.auction_end_time,
         u.name AS fisherman_name, u.zone AS fisherman_zone, u.mobile AS phone_number
       FROM listings l
       JOIN users u ON l.fisherman_id = u.id
       WHERE l.status = 'active' ORDER BY l.created_at DESC`;
  db.query(sql, [], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to fetch marketplace.' });
    res.json({ success: true, listings: results });
  });
});

// ── PATCH /api/listings/:listingId ────────────────────────────────────────────
app.patch('/api/listings/:listingId', (req, res) => {
  const { status } = req.body;
  if (!status)
    return res.status(400).json({ success: false, message: 'Status required.' });

  const sql = `UPDATE listings SET status = ? WHERE id = ?`;
  db.query(sql, [status, req.params.listingId], (err) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to update listing.' });
    res.json({ success: true });
  });
});

// ── PUT /api/listings/:listingId (update listing fields) --------------------
app.put('/api/listings/:listingId', (req, res) => {
  const allowed = ['fish_type','quantity_kg','quality_grade','catch_zone','unit_price','listing_type','min_order_kg','delivery_method','pickup_location','available_from','expires_in','status'];
  const updates = [];
  const params = [];
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      updates.push(`${key} = ?`);
      params.push(req.body[key]);
    }
  }
  if (updates.length === 0) return res.status(400).json({ success: false, message: 'No fields to update.' });
  const sql = `UPDATE listings SET ${updates.join(', ')} WHERE id = ?`;
  params.push(req.params.listingId);
  db.query(sql, params, (err) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to update listing.' });
    res.json({ success: true });
  });
});

// ── GET /api/trips-with-expenses/:userId ───────────────────────────────────────
app.get('/api/trips-with-expenses/:userId', (req, res) => {
  const { startDate, endDate } = req.query;
  const userId = req.params.userId;
  
  let dateFilter = '';
  if (startDate && endDate) {
    dateFilter = `AND t.trip_date BETWEEN '${startDate}' AND '${endDate}'`;
  }

  const sql = `
    SELECT t.id, t.trip_date, t.total_catch_kg, t.total_revenue, t.trip_status, t.notes,
           COALESCE(SUM(e.amount), 0) AS total_expenses,
           (t.total_revenue - COALESCE(SUM(e.amount), 0)) AS profit,
           GROUP_CONCAT(DISTINCT c.fish_type SEPARATOR ', ') AS fish_types
    FROM trips t
    LEFT JOIN expenses e ON t.id = e.trip_id
    LEFT JOIN catches c ON t.id = c.trip_id
    WHERE t.user_id = ? ${dateFilter}
    GROUP BY t.id
    ORDER BY t.trip_date DESC
  `;
  
  console.log(`🚢 Fetching trips for user ${userId} from ${startDate} to ${endDate}`);
  db.query(sql, [userId], (err, results) => {
    if (err) {
      console.error('❌ Error fetching trips:', err);
      return res.status(500).json({ success: false, message: 'Failed to fetch trips with expenses.' });
    }
    // Add trip_name based on fish_types
    const tripsWithNames = results.map(trip => ({
      ...trip,
      trip_name: trip.fish_types ? `${trip.fish_types} run` : 'Trip'
    }));
    console.log(`✅ Found ${results.length} trips for user ${userId}:`, tripsWithNames);
    res.json({ success: true, trips: tripsWithNames });
  });
});

// ── GET /api/trips/:tripId/expenses ────────────────────────────────────────────
app.get('/api/trips/:tripId/expenses', (req, res) => {
  const tripId = req.params.tripId;
  
  const sql = `
    SELECT id, category, amount, notes, created_at
    FROM expenses
    WHERE trip_id = ?
    ORDER BY created_at DESC
  `;
  
  db.query(sql, [tripId], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to fetch trip expenses.' });
    res.json({ success: true, expenses: results });
  });
});

// ── POST /api/trips/:tripId/expenses ───────────────────────────────────────────
app.post('/api/trips/:tripId/expenses', (req, res) => {
  const tripId = req.params.tripId;
  const { user_id, category, amount, notes } = req.body;
  
  if (!category || !amount) {
    return res.status(400).json({ success: false, message: 'Category and amount required.' });
  }

  const sql = `INSERT INTO expenses (user_id, trip_id, category, amount, expense_date, notes)
               VALUES (?, ?, ?, ?, DATE(NOW()), ?)`;
  
  db.query(sql, [user_id, tripId, category, amount, notes || null], (err, result) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to add expense.' });
    res.json({ success: true, expense_id: result.insertId });
  });
});

// ── DEBUG: Get all users and their trips ──────────────────────────────────────
app.get('/api/debug/users-and-trips', (req, res) => {
  const sql = `
    SELECT u.id, u.name, u.phone, u.role, 
           COUNT(t.id) as trip_count,
           COUNT(e.id) as expense_count
    FROM users u
    LEFT JOIN trips t ON u.id = t.user_id
    LEFT JOIN expenses e ON u.id = e.user_id
    GROUP BY u.id
  `;
  
  db.query(sql, (err, users) => {
    if (err) return res.status(500).json({ error: err.message });
    
    // Get trips for each user
    const userDetails = users.map(u => ({
      ...u,
      trips: []
    }));
    
    db.query('SELECT * FROM trips ORDER BY trip_date DESC', (err, allTrips) => {
      if (err) return res.status(500).json({ error: err.message });
      db.query('SELECT * FROM expenses ORDER BY expense_date DESC LIMIT 20', (err, allExpenses) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ 
          users: userDetails,
          totalTrips: allTrips.length,
          totalExpenses: allExpenses.length,
          recentTrips: allTrips.slice(0, 5),
          recentExpenses: allExpenses.slice(0, 5)
        });
      });
    });
  });
});

// ── DELETE /api/expenses/:expenseId ────────────────────────────────────────────
app.delete('/api/expenses/:expenseId', (req, res) => {
  const expenseId = req.params.expenseId;
  
  const sql = `DELETE FROM expenses WHERE id = ?`;
  
  db.query(sql, [expenseId], (err) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to delete expense.' });
    res.json({ success: true });
  });
});
// ── POST /api/ai/predict-price ────────────────────────────────────────────────
app.post('/api/ai/predict-price', async (req, res) => {
  try {
    const { fish_type, quantity, demand_level, location, temperature, humidity, price_history_avg, season } = req.body;
    console.log('[/api/ai/predict-price] Request body:', JSON.stringify(req.body));

    // Validate required fields
    if (!fish_type || !quantity || !price_history_avg || !temperature || !humidity) {
      return res.status(400).json({ 
        success: false, 
        error: 'Missing required fields' 
      });
    }

    // --- Historical data enrichment: query DB for regional/historical stats ---
    const histQuery = `
      SELECT 
        AVG(unit_price/NULLIF(quantity_kg,0)) as avg_price_per_kg,
        MIN(unit_price/NULLIF(quantity_kg,0)) as min_price_per_kg,
        MAX(unit_price/NULLIF(quantity_kg,0)) as max_price_per_kg,
        COUNT(*) as records
      FROM listings
      WHERE fish_type LIKE ?
        AND catch_zone LIKE ?
        AND quantity_kg > 0
        AND created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
    `;

    const searchFish = `%${fish_type}%`;
    const searchLocation = `%${location || ''}%`;

    let historicalStats = { avg_price_per_kg: null, min_price_per_kg: null, max_price_per_kg: null, records: 0 };
    try {
      const [rows] = await new Promise((resolve, reject) => {
        db.query(histQuery, [searchFish, searchLocation], (err, results) => {
          if (err) return reject(err);
          resolve([results]);
        });
      });

      if (rows && rows.length > 0) {
        const r = rows[0];
        historicalStats.avg_price_per_kg = r.avg_price_per_kg ? parseFloat(r.avg_price_per_kg) : null;
        historicalStats.min_price_per_kg = r.min_price_per_kg ? parseFloat(r.min_price_per_kg) : null;
        historicalStats.max_price_per_kg = r.max_price_per_kg ? parseFloat(r.max_price_per_kg) : null;
        historicalStats.records = r.records ? parseInt(r.records, 10) : 0;
      }
    } catch (err) {
      console.warn('Failed to fetch historical stats:', err.message || err);
    }

    // Determine base per-kg price: prefer historical when enough records, otherwise use user input
    let basePricePerKg = parseFloat(price_history_avg) || 0;
    if (historicalStats.records >= 3 && historicalStats.avg_price_per_kg) {
      // Blend historical mean (60%) with user input (40%) when both exist
      if (basePricePerKg > 0) {
        basePricePerKg = historicalStats.avg_price_per_kg * 0.6 + basePricePerKg * 0.4;
      } else {
        basePricePerKg = historicalStats.avg_price_per_kg;
      }
    }

    // Simple AI price prediction algorithm (per kg)
    const basePrice = parseFloat(basePricePerKg);
    
    // Demand multiplier
    const demandMultipliers = {
      'Low': 0.85,
      'Medium': 1.0,
      'High': 1.15,
      'Very High': 1.35
    };
    const demandMultiplier = demandMultipliers[demand_level] || 1.0;

    // Temperature factor (optimal: 20-25°C)
    const temp = parseFloat(temperature);
    let tempFactor = 1.0;
    if (temp < 15) tempFactor = 0.85;
    else if (temp < 20) tempFactor = 0.92;
    else if (temp <= 25) tempFactor = 1.05;
    else if (temp <= 30) tempFactor = 1.02;
    else tempFactor = 0.95;

    // Humidity factor (optimal: 60-80%)
    const humid = parseFloat(humidity);
    let humidityFactor = 1.0;
    if (humid < 40) humidityFactor = 0.88;
    else if (humid < 60) humidityFactor = 0.95;
    else if (humid <= 80) humidityFactor = 1.08;
    else humidityFactor = 0.98;

    // Quantity factor (larger catches may get bulk discount or premium)
    const qty = parseFloat(quantity);
    let quantityFactor = 1.0;
    if (qty < 5) quantityFactor = 1.05;
    else if (qty < 20) quantityFactor = 1.0;
    else if (qty < 50) quantityFactor = 0.98;
    else quantityFactor = 0.95;

    // Calculate predicted price
    // predicted price per kg before randomness
    const predictedPerKg = basePrice * demandMultiplier * tempFactor * humidityFactor * quantityFactor;

    // Add slight randomness for realism (±5%)
    const randomFactor = 0.95 + (Math.random() * 0.1);
    const finalPerKg = predictedPerKg * randomFactor;

    // Total price for the requested quantity
    const finalTotal = finalPerKg * qty;

    // Calculate confidence and boost if backed by historical data
    let confidence = Math.min(0.95, 0.7 + (qty / 100) * 0.15);
    if (historicalStats.records >= 5) confidence = Math.min(0.98, confidence + 0.05);

    // For backward compatibility, set `predicted_price` to the total when quantity>1,
    // otherwise keep it as per-kg. Always include explicit per-kg and total fields.
    const predicted_price_value = qty > 1 ? Math.round(finalTotal * 100) / 100 : Math.round(finalPerKg * 100) / 100;

    res.json({
      success: true,
      predicted_price: predicted_price_value,
      predicted_price_per_kg: Math.round(finalPerKg * 100) / 100,
      predicted_price_total: Math.round(finalTotal * 100) / 100,
      currency: 'LKR',
      confidence: Math.round(confidence * 100) / 100,
      historical_stats: historicalStats,
      details: {
        base_price_per_kg: basePrice,
        demand_multiplier: demandMultiplier,
        temperature_factor: Math.round(tempFactor * 100) / 100,
        humidity_factor: Math.round(humidityFactor * 100) / 100,
        quantity_factor: Math.round(quantityFactor * 100) / 100
      },
      recommendation: finalPerKg > basePrice ? 'Price is favorable - good time to sell!' : 'Market is slower - consider waiting for better prices.',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('AI Prediction error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// ── GET /api/ai/supported-features ────────────────────────────────────────────
app.get('/api/ai/supported-features', (req, res) => {
  try {
    res.json({
      fish_types: ['Tuna', 'Seer', 'Mullet', 'Prawn', 'Squid', 'Mackerel', 'Sardine', 'Anchovy', 'Grouper'],
      demand_levels: ['Low', 'Medium', 'High', 'Very High'],
      locations: ['Chilaw', 'Negombo', 'Colombo', 'Galle', 'Matara', 'Trincomalee', 'Jaffna', 'Batticaloa', 'Mirissa', 'Marawila', 'Hiriketiya', 'Kalutara'],
      seasons: [
        { code: 0, name: 'Southwest Monsoon', months: 'May-Sep' },
        { code: 1, name: 'Northeast Monsoon', months: 'Dec-Mar' },
        { code: 2, name: 'Inter-monsoon 1', months: 'Apr' },
        { code: 3, name: 'Inter-monsoon 2', months: 'Oct-Nov' }
      ]
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── GET /api/ai/health ────────────────────────────────────────────────────────
app.get('/api/ai/health', (req, res) => {
  res.json({ status: 'healthy', service: 'AI Price Prediction API', version: '1.0' });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ── COMMUNITY MODULE - NOTIFICATIONS & FOLLOW SYSTEM ──────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════

// ── POST /api/fcm/token - Store FCM token ──────────────────────────────────────
app.post('/api/fcm/token', (req, res) => {
  const { user_id, user_type, fcm_token } = req.body;
  if (!user_id || !user_type || !fcm_token) {
    return res.status(400).json({ success: false, message: 'user_id, user_type, and fcm_token required' });
  }

  const sql = `
    INSERT INTO fcm_tokens (user_id, user_type, fcm_token)
    VALUES (?, ?, ?)
    ON DUPLICATE KEY UPDATE fcm_token = ?, updated_at = CURRENT_TIMESTAMP
  `;

  db.query(sql, [user_id, user_type, fcm_token, fcm_token], (err, result) => {
    if (err) {
      console.error('FCM token store error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
    res.json({ success: true, message: 'FCM token stored', token: fcm_token });
  });
});

// ── GET /api/fishermen - Get list of fishermen with search & filter ────────────
app.get('/api/fishermen', (req, res) => {
  const { search, buyer_id } = req.query;
  
  let sql = `
    SELECT 
      u.id, u.name, u.zone AS location, u.verified, u.avatar,
      COUNT(DISTINCT bff.buyer_id) AS followers_count,
      AVG(o.rating) AS rating,
      COUNT(DISTINCT o.id) AS sales_count,
      (SELECT GROUP_CONCAT(DISTINCT l.fish_type) FROM listings l WHERE l.fisherman_id = u.id AND l.status = 'active' LIMIT 5) AS specialties,
      CASE WHEN EXISTS(SELECT 1 FROM buyer_follows_fisherman bff WHERE bff.buyer_id = ? AND bff.fisherman_id = u.id) THEN 1 ELSE 0 END AS is_following
    FROM users u
    LEFT JOIN buyer_follows_fisherman bff ON u.id = bff.fisherman_id
    LEFT JOIN orders o ON u.id = o.fisherman_id AND o.status IN ('completed')
    WHERE u.role = 'fisherman'
  `;

  let params = [buyer_id];

  if (search && search.trim()) {
    sql += ` AND (u.name LIKE ? OR u.zone LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`);
  }

  sql += ` GROUP BY u.id ORDER BY followers_count DESC, rating DESC LIMIT 50`;

  db.query(sql, params, (err, fishermen) => {
    if (err) {
      console.error('Fishermen fetch error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }

    const formatted = fishermen.map(f => {
      let avatar = f.avatar;
      if (avatar && !avatar.startsWith('http')) {
        avatar = `${req.protocol}://${req.get('host')}${avatar}`;
      }
      return {
        id: f.id,
        name: f.name,
        location: f.location || 'Unknown',
        rating: f.rating ? parseFloat(f.rating).toFixed(1) : 4.5,
        sales: f.sales_count || 0,
        specialties: f.specialties ? f.specialties.split(',').slice(0, 3) : ['Fish'],
        certified: f.verified === 1,
        isFollowing: f.is_following === 1,
        avatar: avatar,
      };
    });

    res.json({ success: true, fishermen: formatted });
  });
});

// ── GET /api/fisherman/:fishermanId/followers - Get buyers following this fisherman
app.get('/api/fisherman/:fishermanId/followers', (req, res) => {
  const { fishermanId } = req.params;
  const sql = `
    SELECT u.id, u.name, u.zone AS location, u.avatar, u.mobile, u.email
    FROM buyer_follows_fisherman bff
    JOIN users u ON bff.buyer_id = u.id
    WHERE bff.fisherman_id = ?
    ORDER BY bff.followed_at DESC
    LIMIT 100
  `;

  db.query(sql, [fishermanId], (err, buyers) => {
    if (err) {
      console.error('Fisherman followers fetch error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
    const formatted = buyers.map(b => ({
      id: b.id,
      name: b.name,
      location: b.location || 'Unknown',
      avatar: b.avatar && b.avatar.startsWith('http') ? b.avatar : (b.avatar ? `${req.protocol}://${req.get('host')}${b.avatar}` : null),
    }));
    res.json({ success: true, followers: formatted });
  });
});

// ── GET /api/fisherman/:fishermanId/alerts/unread - Get unread alerts count for fisherman
app.get('/api/fisherman/:fishermanId/alerts/unread', (req, res) => {
  const { fishermanId } = req.params;
  const sql = `SELECT COUNT(*) AS unreadCount FROM notifications WHERE fisherman_id = ? AND is_read = 0`;
  db.query(sql, [fishermanId], (err, rows) => {
    if (err) {
      console.error('Fisherman unread alerts error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
    const unreadCount = rows && rows[0] ? rows[0].unreadCount : 0;
    res.json({ success: true, unreadCount });
  });
});

// ── POST /api/buyer/:buyerId/follow/:fishermannId - Follow fisherman ──────────
app.post('/api/buyer/:buyerId/follow/:fishermannId', (req, res) => {
  const { buyerId, fishermannId } = req.params;

  const sql = `
    INSERT INTO buyer_follows_fisherman (buyer_id, fisherman_id)
    VALUES (?, ?)
    ON DUPLICATE KEY UPDATE followed_at = CURRENT_TIMESTAMP
  `;

  db.query(sql, [buyerId, fishermannId], (err, result) => {
    if (err) {
      console.error('Follow error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
    // Subscribe this buyer's tokens to the fisherman's follower topic
    try {
      const topic = `fisherman_${fishermannId}_followers`;
      notificationService.subscribeUserToTopic(db, buyerId, topic).catch(e => console.warn('subscribeUserToTopic error', e.message));
    } catch (e) { console.warn('Failed to subscribe to topic', e.message); }

    res.json({ success: true, message: 'Fisherman followed' });
  });
});

// ── DELETE /api/buyer/:buyerId/follow/:fishermannId - Unfollow fisherman ──────
app.delete('/api/buyer/:buyerId/follow/:fishermannId', (req, res) => {
  const { buyerId, fishermannId } = req.params;

  const sql = `
    DELETE FROM buyer_follows_fisherman
    WHERE buyer_id = ? AND fisherman_id = ?
  `;

  db.query(sql, [buyerId, fishermannId], (err, result) => {
    if (err) {
      console.error('Unfollow error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
    // Unsubscribe this buyer's tokens from the fisherman's follower topic
    try {
      const topic = `fisherman_${fishermannId}_followers`;
      notificationService.unsubscribeUserFromTopic(db, buyerId, topic).catch(e => console.warn('unsubscribeUserFromTopic error', e.message));
    } catch (e) { console.warn('Failed to unsubscribe from topic', e.message); }

    res.json({ success: true, message: 'Fisherman unfollowed' });
  });
});

// ── POST /api/fcm/register ─────────────────────────────────────────────────
app.post('/api/fcm/register', (req, res) => {
  const { userId, userType, token } = req.body;
  if (!userId || !userType || !token) return res.status(400).json({ success: false, message: 'Missing fields' });

  const sql = `INSERT INTO fcm_tokens (user_id, user_type, fcm_token) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE updated_at = CURRENT_TIMESTAMP`;
  db.query(sql, [userId, userType, token], async (err) => {
    if (err) {
      console.error('Failed to register fcm token:', err);
      return res.status(500).json({ success: false });
    }

    // Subscribe this token to general topics for role-based broadcasts
    try {
      const topicRole = userType === 'buyer' ? 'buyers' : 'fishermen';
      await notificationService.admin.messaging().subscribeToTopic([token], topicRole);
      await notificationService.admin.messaging().subscribeToTopic([token], 'all_users');
    } catch (e) {
      console.warn('Failed to auto-subscribe token to role topics:', e.message);
    }

    res.json({ success: true });
  });
});

// ── GET /api/buyer/:buyerId/following - Get followed fishermen list ──────────
app.get('/api/buyer/:buyerId/following', (req, res) => {
  const { buyerId } = req.params;

  const sql = `
    SELECT 
      u.id, u.name, u.zone AS location, u.verified,
      AVG(o.rating) AS rating,
      COUNT(DISTINCT o.id) AS sales_count,
      (SELECT GROUP_CONCAT(DISTINCT l.fish_type) FROM listings l WHERE l.fisherman_id = u.id AND l.status = 'active' LIMIT 5) AS specialties
    FROM buyer_follows_fisherman bff
    JOIN users u ON bff.fisherman_id = u.id
    LEFT JOIN orders o ON u.id = o.fisherman_id AND o.status IN ('completed')
    WHERE bff.buyer_id = ?
    GROUP BY u.id
    ORDER BY bff.followed_at DESC
  `;

  db.query(sql, [buyerId], (err, fishermen) => {
    if (err) {
      console.error('Following list fetch error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }

    const formatted = fishermen.map(f => ({
      id: f.id,
      name: f.name,
      location: f.location || 'Unknown',
      rating: f.rating ? parseFloat(f.rating).toFixed(1) : 4.5,
      sales: f.sales_count || 0,
      specialties: f.specialties ? f.specialties.split(',').slice(0, 3) : ['Fish'],
      certified: f.verified === 1,
    }));

    res.json({ success: true, following: formatted });
  });
});

// ── GET /api/notifications/buyer/:buyerId - Get notifications ─────────────────
app.get('/api/notifications/buyer/:buyerId', (req, res) => {
  const { buyerId } = req.params;
  const { filter, limit = 100 } = req.query;

  let sql = `
    SELECT 
      n.id, n.type as notification_type, n.title, n.description, n.created_at, n.is_read,
      n.related_id, n.navigation_route
    FROM user_notifications n
    WHERE n.user_id = ?
  `;

  let params = [buyerId];

  if (filter && filter !== 'all') {
    sql += ` AND n.type = ?`;
    params.push(filter);
  }

  sql += ` ORDER BY n.created_at DESC LIMIT ?`;
  params.push(parseInt(limit) || 100);

  db.query(sql, params, (err, notifications) => {
    if (err) {
      console.error('Notifications fetch error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }

    const formatted = notifications.map(n => ({
      id: n.id,
      notification_type: n.notification_type,
      title: n.title,
      description: n.description,
      timestamp: n.created_at,
      read: n.is_read === 1,
      related_id: n.related_id,
      navigationRoute: n.navigation_route,
      details: {
        listingId: n.related_id,
      },
    }));

    res.json({ success: true, notifications: formatted });
  });
});

  // ── POST /api/fisherman/:fishermanId/follow/:buyerId - Follow buyer (fisherman follows buyer)
  app.post('/api/fisherman/:fishermanId/follow/:buyerId', (req, res) => {
    const { fishermanId, buyerId } = req.params;

    const sql = `
      INSERT INTO fisherman_follows_buyers (fisherman_id, buyer_id)
      VALUES (?, ?)
      ON DUPLICATE KEY UPDATE followed_at = CURRENT_TIMESTAMP
    `;

    db.query(sql, [fishermanId, buyerId], (err, result) => {
      if (err) {
        console.error('Fisherman follow buyer error:', err);
        return res.status(500).json({ success: false, message: err.message });
      }
      res.json({ success: true, message: 'Buyer followed' });
    });
  });

  // ── DELETE /api/fisherman/:fishermanId/follow/:buyerId - Unfollow buyer
  app.delete('/api/fisherman/:fishermanId/follow/:buyerId', (req, res) => {
    const { fishermanId, buyerId } = req.params;

    const sql = `
      DELETE FROM fisherman_follows_buyers
      WHERE fisherman_id = ? AND buyer_id = ?
    `;

    db.query(sql, [fishermanId, buyerId], (err, result) => {
      if (err) {
        console.error('Fisherman unfollow buyer error:', err);
        return res.status(500).json({ success: false, message: err.message });
      }
      res.json({ success: true, message: 'Buyer unfollowed' });
    });
  });

  // ── GET /api/fisherman/:fishermanId/following - Get followed buyers list
  app.get('/api/fisherman/:fishermanId/following', (req, res) => {
    const { fishermanId } = req.params;

    const sql = `
      SELECT u.id, u.name, u.zone AS location, u.avatar, u.mobile, u.email
      FROM fisherman_follows_buyers ffb
      JOIN users u ON ffb.buyer_id = u.id
      WHERE ffb.fisherman_id = ?
      ORDER BY ffb.followed_at DESC
      LIMIT 100
    `;

    db.query(sql, [fishermanId], (err, buyers) => {
      if (err) {
        console.error('Fisherman following list fetch error:', err);
        return res.status(500).json({ success: false, message: err.message });
      }

      const formatted = buyers.map(b => {
        let avatar = b.avatar;
        if (avatar && !avatar.startsWith('http')) {
          avatar = `${req.protocol}://${req.get('host')}${avatar}`;
        }
        return {
          id: b.id,
          name: b.name,
          location: b.location || 'Unknown',
          mobile: b.mobile || null,
          email: b.email || null,
          avatar: avatar,
        };
      });

      res.json({ success: true, following: formatted });
    });
  });

// ── PUT /api/notifications/:notificationId/read - Mark as read ────────────────
app.put('/api/notifications/:notificationId/read', (req, res) => {
  const { notificationId } = req.params;

  const sql = `UPDATE user_notifications SET is_read = TRUE, read_at = NOW() WHERE id = ?`;

  db.query(sql, [notificationId], (err, result) => {
    if (err) {
      console.error('Mark read error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
    res.json({ success: true, message: 'Notification marked as read' });
  });
});

// ── DELETE /api/notifications/:notificationId - Delete notification ──────────
app.delete('/api/notifications/:notificationId', (req, res) => {
  const { notificationId } = req.params;

  const sql = `DELETE FROM user_notifications WHERE id = ?`;

  db.query(sql, [notificationId], (err, result) => {
    if (err) {
      console.error('Delete notification error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
    res.json({ success: true, message: 'Notification deleted' });
  });
});

// ── POST /api/notifications/create - Create notification (for fisherman actions) ────
app.post('/api/notifications/create', (req, res) => {
  const { buyer_id, fisherman_id, notification_type, title, description, related_id } = req.body;

  if (!buyer_id || !fisherman_id || !notification_type || !title) {
    return res.status(400).json({ success: false, message: 'Missing required fields' });
  }

  const sql = `
    INSERT INTO notifications (buyer_id, fisherman_id, notification_type, title, description, related_id)
    VALUES (?, ?, ?, ?, ?, ?)
  `;

  db.query(sql, [buyer_id, fisherman_id, notification_type, title, description, related_id || null], (err, result) => {
    if (err) {
      console.error('Create notification error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
    res.json({ success: true, message: 'Notification created', id: result.insertId });
  });
});

// ── Chat REST endpoints ──────────────────────────────────────────────────────
// Get list of conversations for a user (with last message preview)
app.get('/api/conversations/:userId', (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const sql = `
    SELECT c.id, c.user_a, c.user_b,
      u_a.name AS user_a_name,
      u_b.name AS user_b_name,
      u_a.avatar AS user_a_avatar,
      u_b.avatar AS user_b_avatar,
      (SELECT message_text FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
      (SELECT message_type FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_type,
      (SELECT attachment_url FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_attachment_url,
      (SELECT created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_at
    FROM conversations c
    LEFT JOIN users u_a ON c.user_a = u_a.id
    LEFT JOIN users u_b ON c.user_b = u_b.id
    WHERE c.user_a = ? OR c.user_b = ?
    ORDER BY (last_at IS NULL), last_at DESC
  `;
  db.query(sql, [userId, userId], (err, convs) => {
    if (err) {
      console.error('Get conversations error:', err);
      return res.status(500).json({ success: false, message: 'Failed to load conversations.' });
    }
    // DEBUG: log conversation rows
    console.log('Get conversations result:', JSON.stringify(convs, null, 2));
    // Ensure avatar paths are returned as stored (client will format full URL)
    res.json({ success: true, conversations: convs || [] });
  });
});

// Get messages between two users
app.get('/api/messages/:userId/:otherId', (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const otherId = parseInt(req.params.otherId, 10);
  // Find conversation id
  const findConvSql = `SELECT id FROM conversations WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?) LIMIT 1`;
  db.query(findConvSql, [userId, otherId, otherId, userId], (err, rows) => {
    if (err) return res.status(500).json({ success: false, message: 'Server error.' });
    if (rows.length === 0) return res.json({ success: true, messages: [] });
    const convId = rows[0].id;
    const sql = `SELECT message_id, sender_id, receiver_id, message_text, attachment_url, message_type, status, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at ASC`;
    db.query(sql, [convId], (err, messages) => {
      if (err) return res.status(500).json({ success: false, message: 'Failed to load messages.' });
      res.json({ success: true, messages });
    });
  });
});

  // POST /api/messages - create conversation (if needed) and persist a message
  app.post('/api/messages', (req, res) => {
    const { sender_id, receiver_id, message_text, message_type } = req.body || {};
    if (!sender_id || !receiver_id) return res.status(400).json({ success: false, message: 'Missing sender or receiver' });

    const sender = parseInt(sender_id, 10);
    const receiver = parseInt(receiver_id, 10);
    const text = (message_text || '').trim();
    const now = new Date();

    const findConvSql = `SELECT id FROM conversations WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?) LIMIT 1`;
    db.query(findConvSql, [sender, receiver, receiver, sender], (err, rows) => {
      if (err) return res.status(500).json({ success: false, message: 'DB error' });

      const createAndInsert = (convId) => {
        const insertSql = `INSERT INTO messages (conversation_id, sender_id, receiver_id, message_text, message_type, status, created_at) VALUES (?, ?, ?, ?, ?, 'sent', ?)`;
        db.query(insertSql, [convId, sender, receiver, text || null, message_type || 'text', now], (err, result) => {
          if (err) return res.status(500).json({ success: false, message: 'Insert failed' });

          const message = {
            message_id: result.insertId,
            conversation_id: convId,
            sender_id: sender,
            receiver_id: receiver,
            message_text: text || null,
            attachment_url: null,
            message_type: message_type || 'text',
            status: 'sent',
            created_at: now,
          };

          // Notify via socket.io
          const toSocket = onlineUsers.get(String(receiver));
          if (toSocket) io.to(toSocket).emit('new_message', message);
          // Notify sender as well
          io.emit('conversation_updated', { user_a: sender, user_b: receiver });

          return res.json({ success: true, message });
        });
      };

      if (rows && rows.length > 0) {
        createAndInsert(rows[0].id);
      } else {
        const usersOrdered = sender < receiver ? [sender, receiver] : [receiver, sender];
        const createConvSql = `INSERT INTO conversations (user_a, user_b, created_at) VALUES (?, ?, ?)`;
        db.query(createConvSql, [usersOrdered[0], usersOrdered[1], now], (err, result) => {
          if (err) return res.status(500).json({ success: false, message: 'Conv create failed' });
          createAndInsert(result.insertId);
        });
      }
    });
  });

// Mark conversation as read
app.put('/api/conversations/:userId/:otherId/read', (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const otherId = parseInt(req.params.otherId, 10);
  
  const findConvSql = `SELECT id FROM conversations WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?) LIMIT 1`;
  db.query(findConvSql, [userId, otherId, otherId, userId], (err, rows) => {
    if (err || !rows.length) {
      return res.json({ success: true });
    }
    
    const convId = rows[0].id;
    const updateSql = `UPDATE messages SET status = 'read' WHERE conversation_id = ? AND receiver_id = ? AND status = 'sent'`;
    db.query(updateSql, [convId, userId], (err) => {
      res.json({ success: true });
    });
  });
});

// ── Start server with Socket.IO ──────────────────────────────────────────────
const PORT = 3001;
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

io.on('connection', (socket) => {
  console.log('🔌 Socket connected:', socket.id);

  socket.on('join', (userId) => {
    if (!userId) return;
    onlineUsers.set(String(userId), socket.id);
    socket.userId = String(userId);
    console.log(`User ${userId} joined with socket ${socket.id}`);
    // Notify others that this user is online
    io.emit('user_online', { userId });
  });

  socket.on('leave', (userId) => {
    onlineUsers.delete(String(userId));
    io.emit('user_offline', { userId });
  });

  socket.on('typing', (data) => {
    // data: { from: senderId, to: receiverId, isTyping: true/false }
    try {
      const toSocket = onlineUsers.get(String(data.to));
      if (toSocket) io.to(toSocket).emit('typing', { from: data.from, isTyping: data.isTyping });
    } catch (e) { console.error('Typing emit error', e); }
  });

  socket.on('send_message', (data, callback) => {
    console.log('📨 [send_message] Received:', data);
    
    if (!data || !data.sender_id || !data.receiver_id) {
      console.error('❌ [send_message] Missing required fields');
      if (callback) callback({ success: false });
      return;
    }
    
    const sender = parseInt(data.sender_id, 10);
    const receiver = parseInt(data.receiver_id, 10);
    const messageText = (data.message_text || '').trim();
    const now = new Date();

    if (isNaN(sender) || isNaN(receiver)) {
      console.error('❌ [send_message] Invalid user IDs - sender:', sender, 'receiver:', receiver);
      if (callback) callback({ success: false });
      return;
    }

    console.log(`📨 [send_message] Valid IDs - sender: ${sender}, receiver: ${receiver}, text: "${messageText.substring(0, 30)}..."`);

    // Find or create conversation
    const findConvSql = `SELECT id FROM conversations WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?) LIMIT 1`;
    
    db.query(findConvSql, [sender, receiver, receiver, sender], (err, rows) => {
      if (err) {
        console.error('❌ [send_message] Conv lookup error:', err.message);
        if (callback) callback({ success: false });
        return;
      }

      let convId;

      if (rows && rows.length > 0) {
        convId = rows[0].id;
        console.log(`✅ [send_message] Found existing conversation: ${convId}`);
        insertMessage(convId);
      } else {
        // Create new conversation
        const usersOrdered = sender < receiver ? [sender, receiver] : [receiver, sender];
        const createConvSql = `INSERT INTO conversations (user_a, user_b, created_at) VALUES (?, ?, ?)`;

        console.log(`📝 [send_message] Creating new conversation with users: ${usersOrdered[0]}, ${usersOrdered[1]}`);

        db.query(createConvSql, [usersOrdered[0], usersOrdered[1], now], (err, result) => {
          if (err) {
            console.error('❌ [send_message] Create conversation error:', err.message);
            if (callback) callback({ success: false });
            return;
          }

          convId = result.insertId;
          console.log(`✅ [send_message] Created conversation: ${convId}`);
          insertMessage(convId);
        });
      }

      function insertMessage(conversationId) {
        const insertSql = `INSERT INTO messages (conversation_id, sender_id, receiver_id, message_text, message_type, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`;

        db.query(insertSql, [conversationId, sender, receiver, messageText, 'text', 'sent', now], (err, result) => {
          if (err) {
            console.error('❌ [send_message] Insert message error:', err.message);
            if (callback) callback({ success: false });
            return;
          }

          const messageId = result.insertId;
          console.log(`✅ [send_message] Message inserted with ID: ${messageId}`);

          const message = {
            message_id: messageId,
            conversation_id: conversationId,
            sender_id: sender,
            receiver_id: receiver,
            message_text: messageText,
            message_type: 'text',
            status: 'sent',
            created_at: now,
          };

          // Emit to receiver if online
          const receiverSocket = onlineUsers.get(String(receiver));
          if (receiverSocket) {
            console.log(`📤 [send_message] Receiver ${receiver} is online, sending new_message`);
            io.to(receiverSocket).emit('new_message', message);
          } else {
            console.log(`📤 [send_message] Receiver ${receiver} is offline`);
          }

          // Emit to sender to confirm
          console.log(`📤 [send_message] Sending confirmation to sender`);
          socket.emit('new_message', message);
          socket.emit('message_sent', message);

          // Notify both users to refresh their conversations
          io.emit('conversation_updated', { user_a: sender, user_b: receiver, message_id: messageId });

          if (callback) callback({ success: true, message });
        });
      }
    });
  });

  socket.on('disconnect', () => {
    if (socket.userId) {
      onlineUsers.delete(String(socket.userId));
      io.emit('user_offline', { userId: socket.userId });
    }
    console.log('🔌 Socket disconnected:', socket.id);
  });
});

// ── GET /api/debug/operations-totals/:userId ─────────────────────────────────
app.get('/api/debug/operations-totals/:userId', (req, res) => {
  const userId = req.params.userId;
  const { startDate, endDate } = req.query;
  if (!startDate || !endDate) return res.status(400).json({ success: false, message: 'startDate and endDate required' });

  const revenueSql = `SELECT COALESCE(SUM(total_amount),0) AS revenue FROM orders WHERE fisherman_id = ? AND order_date BETWEEN ? AND ? AND status IN ('accepted','completed')`;
  const expensesSql = `SELECT COALESCE(SUM(amount),0) AS expenses FROM expenses WHERE user_id = ? AND expense_date BETWEEN ? AND ?`;

  db.query(revenueSql, [userId, startDate, endDate], (err, revenueRes) => {
    if (err) return res.status(500).json({ success: false, message: 'Server error' });
    db.query(expensesSql, [userId, startDate, endDate], (err, expensesRes) => {
      if (err) return res.status(500).json({ success: false, message: 'Server error' });
      return res.json({ success: true, revenue: parseFloat(revenueRes[0].revenue) || 0, expenses: parseFloat(expensesRes[0].expenses) || 0 });
    });
  });
});

// ── POST /api/revenue ─────────────────────────────────────────────────────────
app.post('/api/revenue', (req, res) => {
  const { user_id, trip_id, amount, revenue_date, trip_name, notes } = req.body;
  if (!user_id || !amount || !revenue_date) {
    return res.status(400).json({ success: false, message: 'Required fields missing.' });
  }

  const sql = `INSERT INTO revenues (user_id, trip_id, amount, revenue_date, trip_name, notes) VALUES (?, ?, ?, ?, ?, ?)`;
  db.query(sql, [user_id, trip_id || null, amount, revenue_date, trip_name || null, notes || null], (err, result) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to add revenue.' });
    res.json({ success: true, revenueId: result.insertId });
  });
});

// ── GET /api/revenue (query by userId, optional date range) ───────────────────
app.get('/api/revenue', (req, res) => {
  const { userId, startDate, endDate } = req.query;
  if (!userId) return res.status(400).json({ success: false, message: 'userId is required.' });

  let sql = `SELECT id, trip_id, amount, revenue_date, trip_name, notes, created_at FROM revenues WHERE user_id = ?`;
  const params = [userId];
  if (startDate && endDate) {
    sql += ` AND revenue_date BETWEEN ? AND ?`;
    params.push(startDate, endDate);
  }
  sql += ` ORDER BY revenue_date DESC`;

  db.query(sql, params, (err, results) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to fetch revenues.' });
    res.json({ success: true, revenues: results });
  });
});

// ── GET /api/revenue/:userId ─────────────────────────────────────────────────
app.get('/api/revenue/:userId', (req, res) => {
  const { startDate, endDate } = req.query;
  let sql = `SELECT id, trip_id, amount, revenue_date, trip_name, notes, created_at FROM revenues WHERE user_id = ?`;
  const params = [req.params.userId];
  if (startDate && endDate) {
    sql += ` AND revenue_date BETWEEN ? AND ?`;
    params.push(startDate, endDate);
  }
  sql += ` ORDER BY revenue_date DESC`;

  db.query(sql, params, (err, results) => {
    if (err) return res.status(500).json({ success: false, message: 'Failed to fetch revenues.' });
    res.json({ success: true, revenues: results });
  });
});

// ── GET /api/buyers - Get list of buyers (for fishermen to discover buyers)
app.get('/api/buyers', (req, res) => {
  const { search, fisherman_id } = req.query;

  let sql = `
    SELECT u.id, u.name, u.zone AS location, u.verified, u.avatar, u.mobile, u.email
    FROM users u
    WHERE u.role = 'buyer'
  `;

  const params = [];
  if (search && search.trim()) {
    sql += ` AND (u.name LIKE ? OR u.zone LIKE ? OR u.mobile LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }

  sql += ` ORDER BY u.name LIMIT 50`;

  db.query(sql, params, (err, buyers) => {
    if (err) {
      console.error('Buyers fetch error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }

    const formatted = buyers.map(b => {
      let avatar = b.avatar;
      if (avatar && !avatar.startsWith('http')) {
        avatar = `${req.protocol}://${req.get('host')}${avatar}`;
      }
      return {
        id: b.id,
        name: b.name,
        location: b.location || 'Unknown',
        mobile: b.mobile || null,
        email: b.email || null,
        avatar: avatar,
      };
    });

    res.json({ success: true, buyers: formatted });
  });
});

// ── GET /api/notifications/fisherman/:fishermanId - Get notifications for fisherman
app.get('/api/notifications/fisherman/:fishermanId', (req, res) => {
  const { fishermanId } = req.params;
  const { limit = 100 } = req.query;
  
  let sql = `
    SELECT n.id, n.type as notification_type, n.title, n.description, n.created_at, n.is_read,
           n.related_id, n.navigation_route
    FROM user_notifications n
    WHERE n.user_id = ?
    ORDER BY n.created_at DESC LIMIT ?
  `;

  db.query(sql, [fishermanId, parseInt(limit) || 100], (err, notifications) => {
    if (err) {
      console.error('Fisherman notifications fetch error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }

    const formatted = notifications.map(n => ({
      id: n.id,
      notification_type: n.notification_type,
      title: n.title,
      description: n.description,
      timestamp: n.created_at,
      read: n.is_read === 1,
      related_id: n.related_id,
      navigationRoute: n.navigation_route,
    }));

    res.json({ success: true, notifications: formatted });
  });
});

// ── CUSTOM LOCATIONS API ────────────────────────────────────────────────────

// POST /api/custom-locations - Add custom location
app.post('/api/custom-locations', (req, res) => {
  const { user_id, location_name, latitude, longitude } = req.body;
  
  if (!user_id || !location_name || latitude === undefined || longitude === undefined) {
    return res.status(400).json({ success: false, error: 'Missing required fields' });
  }

  const sql = `
    INSERT INTO user_custom_locations (user_id, location_name, latitude, longitude)
    VALUES (?, ?, ?, ?)
  `;

  db.query(sql, [user_id, location_name, latitude, longitude], (err, result) => {
    if (err) {
      console.error('Add custom location error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }

    res.json({ 
      success: true, 
      locationId: result.insertId,
      location: {
        id: result.insertId,
        user_id,
        location_name,
        latitude,
        longitude
      }
    });
  });
});

// GET /api/custom-locations/:userId - Get user's custom locations
app.get('/api/custom-locations/:userId', (req, res) => {
  const { userId } = req.params;
  const sql = `SELECT * FROM user_custom_locations WHERE user_id = ? ORDER BY created_at DESC`;

  db.query(sql, [userId], (err, locations) => {
    if (err) {
      console.error('Fetch custom locations error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }

    res.json({ success: true, locations: locations || [] });
  });
});

// DELETE /api/custom-locations/:locationId - Delete custom location
app.delete('/api/custom-locations/:locationId', (req, res) => {
  const { locationId } = req.params;
  const sql = `DELETE FROM user_custom_locations WHERE id = ?`;

  db.query(sql, [locationId], (err, result) => {
    if (err) {
      console.error('Delete custom location error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }

    res.json({ success: true, message: 'Location deleted' });
  });
});

// ── Register Notification API Endpoints ──────────────────────────────────────
notificationApi(app, db, notificationService);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀  AquaTrade API + Socket.IO running at http://0.0.0.0:${PORT}`);
});