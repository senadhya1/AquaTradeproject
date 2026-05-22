const mysql = require('mysql2');
const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: 'sql123456',
  database: 'aquatrade',
});

db.connect();

db.query('ALTER TABLE expenses ADD COLUMN trip_name VARCHAR(255) DEFAULT "Trip"', (err, res) => {
  if (err) {
    if (err.code === 'ER_DUP_FIELDNAME') {
      console.log('✅ Column already exists');
    } else {
      console.log('❌ Error:', err.message);
    }
  } else {
    console.log('✅ Column added successfully');
  }
  db.end();
});
