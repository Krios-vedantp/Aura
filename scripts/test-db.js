const { Pool } = require('pg');
require('dotenv').config({ path: 'backend/.env' });

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function check() {
  try {
    const res = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public';");
    console.log('Tables in database:', res.rows.map(r => r.table_name));

    const users = await pool.query('SELECT id, name, email, "employeeId" FROM "User";');
    console.log('Existing users in DB:', users.rows);
  } catch (e) {
    console.error('Error querying DB:', e);
  } finally {
    await pool.end();
  }
}

check();

