const mysql = require('mysql2/promise');

(async () => {
  try {
    const connection = await mysql.createConnection({
      host: 'localhost',
      user: 'root',
      password: 'sql123456',
      database: 'aquatrade'
    });

    console.log('\n=== CONVERSATIONS TABLE ===');
    const [convSchema] = await connection.query('DESCRIBE conversations');
    console.log('Schema:', convSchema);

    const [convCount] = await connection.query('SELECT COUNT(*) as count FROM conversations');
    console.log('Total rows:', convCount[0].count);

    const [convData] = await connection.query('SELECT * FROM conversations LIMIT 5');
    console.log('First 5 rows:', convData);

    console.log('\n=== MESSAGES TABLE ===');
    const [msgSchema] = await connection.query('DESCRIBE messages');
    console.log('Schema:', msgSchema);

    const [msgCount] = await connection.query('SELECT COUNT(*) as count FROM messages');
    console.log('Total rows:', msgCount[0].count);

    const [msgData] = await connection.query('SELECT * FROM messages LIMIT 5');
    console.log('First 5 rows:', msgData);

    await connection.end();
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
})();
