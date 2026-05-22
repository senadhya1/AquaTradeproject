const mysql = require("mysql2");

const db = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "sql123456",
  database: "aquatrade",
});

db.connect((err) => {
  if (err) {
    console.error("Connection failed:", err);
    process.exit(1);
  }
  console.log("✅ Connected to database");

  // Get users
  db.query("SELECT id, name, phone, role FROM users", (err, users) => {
    console.log("\n📋 USERS:", users);

    // Get trips with details
    db.query("SELECT COUNT(*) as total FROM trips", (err, tripCount) => {
      console.log("\n🚢 TOTAL TRIPS:", tripCount[0]);

      db.query("SELECT * FROM trips ORDER BY trip_date DESC LIMIT 10", (err, trips) => {
        console.log("\n🚢 TRIPS (sample):");
        console.log(trips);

        // Get expenses with details
        db.query("SELECT user_id, category, COUNT(*) as count, SUM(amount) as total FROM expenses GROUP BY user_id, category", (err, expenseSummary) => {
          console.log("\n💰 EXPENSES SUMMARY:");
          console.log(expenseSummary);

          db.query("SELECT * FROM expenses ORDER BY expense_date DESC LIMIT 10", (err, expenses) => {
            console.log("\n💰 EXPENSES (sample):");
            console.log(expenses);

            // Check if expenses have trip_id
            db.query("SELECT trip_id, COUNT(*) as count FROM expenses GROUP BY trip_id", (err, tripIdSummary) => {
              console.log("\n📌 EXPENSES BY TRIP_ID:");
              console.log(tripIdSummary);

              process.exit();
            });
          });
        });
      });
    });
  });
});
