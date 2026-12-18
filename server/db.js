require('dotenv').config();
const { Pool, types } = require('pg');
types.setTypeParser(1082, (val) => val);
if (!process.env.DATABASE_URL) {
  console.error('\nDATABASE_URL is not set.\nCopy .env.example to .env and fill in your Postgres connection string, then retry.\n');
  process.exit(1);
}
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : false,
});
pool.on('error', (err) => { console.error('Unexpected Postgres pool error:', err); });
module.exports = { pool, query: (text, params) => pool.query(text, params) };
