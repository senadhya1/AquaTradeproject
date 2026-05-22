const mysql = require('mysql2/promise');

async function runQueries() {
  const connection = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'sql123456',
    database: 'aquatrade'
  });

  try {
    console.log('====== Query 1: Users with IDs, Roles, and Zones ======');
    const [users] = await connection.execute('SELECT id, name, role, zone FROM users LIMIT 10');
    console.table(users);

    console.log('\n====== Query 2: Weather Notifications ======');
    const [notifications] = await connection.execute("SELECT * FROM user_notifications WHERE type='weather' ORDER BY created_at DESC LIMIT 5");
    console.table(notifications);

    console.log('\n====== Query 3: Server Current Time ======');
    const [time] = await connection.execute('SELECT NOW()');
    console.table(time);
  } catch (error) {
    console.error('Error executing queries:', error.message);
  } finally {
    await connection.end();
  }
}

runQueries();
