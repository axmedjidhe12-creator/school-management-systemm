const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

const pool = mysql.createPool({
  // Resolve host/port/user/password/database with flexible env‑var names
  host: process.env.MYSQLHOST || process.env.MYSQL_HOST || process.env.DB_HOST || 'localhost',
  port: Number(process.env.MYSQLPORT || process.env.MYSQL_PORT || process.env.DB_PORT || 3306),
  user: process.env.MYSQLUSER || process.env.MYSQL_USER || process.env.DB_USER || 'root',
  password: process.env.MYSQLPASSWORD !== undefined ? process.env.MYSQLPASSWORD : (process.env.MYSQL_PASSWORD || process.env.DB_PASSWORD || ''),
  database: process.env.MYSQL_DATABASE || process.env.MYSQLDATABASE || process.env.MYSQL_DB || process.env.DB_NAME || 'defaultdb',
  waitForConnections: true,
  connectionLimit: 15,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  // SSL/TLS support for Aiven – enable when DB_SSL=true or host is non‑local
  ssl: (process.env.MYSQL_SSL === 'true' || process.env.DB_SSL === 'true' || (process.env.MYSQLHOST && process.env.MYSQLHOST !== 'localhost')) ? (() => {
    const caPath = process.env.MYSQL_SSL_CA || process.env.DB_SSL_CA;
    if (caPath) {
      const fs = require('fs');
      return { ca: fs.readFileSync(caPath) };
    }
    // Aiven uses a self‑signed cert; rejecting unauthorized would fail, so disable verification
    return { rejectUnauthorized: false };
  })() : undefined
});

// Test connection on startup
(async () => {
  try {
    const connection = await pool.getConnection();
    console.log('✅ Connected to MySQL database successfully.');
    connection.release();
  } catch (err) {
    console.error('❌ MySQL Connection Error:', err.message);
  }
})();

module.exports = pool;
