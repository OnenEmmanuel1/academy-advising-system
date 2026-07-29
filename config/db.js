const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'advisepro_user',
  password: process.env.DB_PASSWORD || 'AdvisePro_Secure_2024!',
  database: process.env.DB_NAME || 'advisepro_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

module.exports = pool;
