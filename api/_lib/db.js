const { Pool } = require('pg');
let pool;
function getPool() {
  if (!pool) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false },
      max: 3,
    });
    pool.on('error', (e) => console.error('pg pool error', e.message));
  }
  return pool;
}
const query = (text, params) => getPool().query(text, params);
module.exports = { query, getPool };
