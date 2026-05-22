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
  console.log("✅ Connected");

  // Add trip_id column if it doesn't exist
  db.query(
    "ALTER TABLE expenses ADD COLUMN trip_id INT AFTER user_id",
    (err) => {
      if (err && err.code !== "ER_DUP_FIELDNAME") {
        console.error("Error adding trip_id column:", err);
      } else if (err && err.code === "ER_DUP_FIELDNAME") {
        console.log("✅ trip_id column already exists");
      } else {
        console.log("✅ Added trip_id column to expenses table");
      }

      // Now link expenses to trips
      const updates = [
        { expenseId: 1, tripId: 2 }, // Apr 19 -> trip 2 (Prawn)
        { expenseId: 2, tripId: 1 }, // Apr 20 -> trip 1 (Tuna/Grouper)
        { expenseId: 3, tripId: 3 }, // Mar 30 -> trip 3 (old trip, but assign)
        { expenseId: 4, tripId: 3 },
      ];

      let updated = 0;
      updates.forEach((update) => {
        const sql =
          "UPDATE expenses SET trip_id = ? WHERE id = ? AND user_id = 1";
        db.query(sql, [update.tripId, update.expenseId], (err) => {
          if (err) {
            console.error(`Error linking expense ${update.expenseId}:`, err);
          } else {
            console.log(
              `✅ Linked expense ${update.expenseId} to trip ${update.tripId}`
            );
          }
          updated++;
          if (updated === updates.length) {
            console.log("\n✅ Database seeding complete!");
            process.exit();
          }
        });
      });
    }
  );
});
