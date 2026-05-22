const mysql = require("mysql2");

const db = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "sql123456",
  database: "aquatrade",
});

db.connect(() => {
  const sql = `
    SELECT t.id, t.trip_date, t.total_catch_kg, t.total_revenue, t.trip_status, t.notes,
           COALESCE(SUM(e.amount), 0) AS total_expenses,
           (t.total_revenue - COALESCE(SUM(e.amount), 0)) AS profit,
           GROUP_CONCAT(DISTINCT c.fish_type SEPARATOR ', ') AS fish_types
    FROM trips t
    LEFT JOIN expenses e ON t.id = e.trip_id
    LEFT JOIN catches c ON t.id = c.trip_id
    WHERE t.user_id = 1
    GROUP BY t.id
    ORDER BY t.trip_date DESC
  `;

  db.query(sql, (err, results) => {
    if (err) {
      console.error("Error:", err);
    } else {
      console.log("✅ API Response (trips with expenses):");
      console.log(JSON.stringify(results, null, 2));
    }
    process.exit();
  });
});
