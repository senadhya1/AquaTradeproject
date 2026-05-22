const mysql = require('mysql2/promise');
const notificationService = require('./notificationService');
const path = require('path');
const fs = require('fs');

// Initialize notification service in this process
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT || path.join(__dirname, 'aquatrade-firebase-key.json');
console.log('Using Firebase service account path:', serviceAccountPath);
notificationService.init(serviceAccountPath);

(async () => {
  const db = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'sql123456',
    database: 'aquatrade',
  });

  try {
    // Try to find a fisherman id that exists
    const [rows] = await db.execute("SELECT id FROM users WHERE role = 'fisherman' LIMIT 1");
    const fishermanId = (rows && rows[0] && rows[0].id) ? rows[0].id : 1;

    const listing = {
      id: 999999,
      fisherman_id: fishermanId,
      fish_type: 'Test Fish',
      quantity_kg: 1,
      unit_price: 1,
      catch_zone: 'Colombo',
      image_url: null,
    };

    console.log('Triggering test notification for fisherman id', fishermanId);
    await notificationService.sendListingNotification(db, listing);
    console.log('Test notification attempt finished');
  } catch (e) {
    console.error('Test notification failed:', e);
  } finally {
    try { await db.end(); } catch (e) {}
    process.exit(0);
  }
})();
