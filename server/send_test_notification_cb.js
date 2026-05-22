const mysql = require('mysql2');
const notificationService = require('./notificationService');
const path = require('path');

const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT || path.join(__dirname, 'aquatrade-firebase-key.json');
console.log('Using Firebase service account path:', serviceAccountPath);
notificationService.init(serviceAccountPath);

const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: 'sql123456',
  database: 'aquatrade',
});

db.connect((err) => {
  if (err) {
    console.error('DB connect failed:', err);
    process.exit(1);
  }
  db.query("SELECT id FROM users WHERE role = 'fisherman' LIMIT 1", async (err, rows) => {
    if (err) { console.error('Query failed:', err); process.exit(1); }
    const fishermanId = (rows && rows[0] && rows[0].id) ? rows[0].id : 1;
    const listing = {
      id: 888888,
      fisherman_id: fishermanId,
      fish_type: 'Test Fish (DB)',
      quantity_kg: 2,
      unit_price: 50,
      catch_zone: 'Colombo',
      image_url: null,
    };

    console.log('Triggering DB-based test notification for fisherman id', fishermanId);
    try {
      await notificationService.sendListingNotification(db, listing);
      console.log('DB-based test notification finished');
    } catch (e) {
      console.error('DB-based test failed:', e);
    } finally {
      db.end(() => process.exit(0));
    }
  });
});
