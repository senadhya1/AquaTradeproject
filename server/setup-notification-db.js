/**
 * AquaTrade Notification System Database Setup
 * 
 * Creates required tables for FCM tokens, notification history, and preferences
 */

const mysql = require('mysql2/promise');

const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'sql123456',
  database: process.env.DB_NAME || 'aquatrade',
};

const TABLES = [
  // Store FCM device tokens for each user
  `CREATE TABLE IF NOT EXISTS fcm_tokens (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    fcm_token VARCHAR(255) UNIQUE NOT NULL,
    device_name VARCHAR(100),
    platform VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_used_at TIMESTAMP,
    is_active BOOLEAN DEFAULT TRUE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_user_id (user_id),
    INDEX idx_token (fcm_token)
  )`,

  // Store notification history for analytics and audit
  `CREATE TABLE IF NOT EXISTS notification_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    type VARCHAR(50) NOT NULL,
    zone VARCHAR(100),
    title VARCHAR(255),
    body TEXT,
    recipient_count INT DEFAULT 0,
    success_count INT DEFAULT 0,
    failure_count INT DEFAULT 0,
    payload JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_type (type),
    INDEX idx_zone (zone),
    INDEX idx_created (created_at)
  )`,

  // Track notification preferences per user
  `CREATE TABLE IF NOT EXISTS notification_preferences (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL UNIQUE,
    listing_notifications BOOLEAN DEFAULT TRUE,
    weather_notifications BOOLEAN DEFAULT TRUE,
    order_notifications BOOLEAN DEFAULT TRUE,
    price_alert_notifications BOOLEAN DEFAULT TRUE,
    quiet_hours_enabled BOOLEAN DEFAULT FALSE,
    quiet_start_time TIME,
    quiet_end_time TIME,
    preferred_zones JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_user_id (user_id)
  )`,

  // Track which fishermen a buyer follows (for topic subscription)
  `CREATE TABLE IF NOT EXISTS buyer_follows_fisherman (
    id INT AUTO_INCREMENT PRIMARY KEY,
    buyer_id INT NOT NULL,
    fisherman_id INT NOT NULL,
    followed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_follow (buyer_id, fisherman_id),
    FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (fisherman_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_buyer (buyer_id),
    INDEX idx_fisherman (fisherman_id)
  )`,

  // User notification inbox/history
  `CREATE TABLE IF NOT EXISTS user_notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(255),
    description TEXT,
    related_id INT,
    related_type VARCHAR(50),
    is_read BOOLEAN DEFAULT FALSE,
    navigation_route VARCHAR(100),
    navigation_params JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_user (user_id),
    INDEX idx_type (type),
    INDEX idx_read (is_read),
    INDEX idx_created (created_at)
  )`,

  // Listing creation events (to trigger notifications)
  `CREATE TABLE IF NOT EXISTS listing_notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    listing_id INT NOT NULL,
    fisherman_id INT NOT NULL,
    notification_sent BOOLEAN DEFAULT FALSE,
    notification_sent_at TIMESTAMP NULL,
    recipients_count INT DEFAULT 0,
    sent_via_topic BOOLEAN DEFAULT FALSE,
    sent_via_tokens BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (fisherman_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_listing (listing_id),
    INDEX idx_fisherman (fisherman_id),
    INDEX idx_sent (notification_sent)
  )`,
];

async function setupDatabase() {
  let connection;

  try {
    connection = await mysql.createConnection(DB_CONFIG);
    console.log('✅ Connected to database');

    for (const sql of TABLES) {
      try {
        await connection.execute(sql);
        console.log('✅ Table created/verified');
      } catch (err) {
        console.error('❌ Table creation error:', err.message);
      }
    }

    console.log('✅ All notification tables setup complete');
  } catch (err) {
    console.error('❌ Database connection error:', err);
    process.exit(1);
  } finally {
    if (connection) await connection.end();
  }
}

// Run if called directly
if (require.main === module) {
  setupDatabase();
}

module.exports = { setupDatabase };
