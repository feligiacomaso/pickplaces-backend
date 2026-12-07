import 'dotenv/config';
import pg from 'pg';

const { Pool } = pg;

const conexion = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' || process.env.DATABASE_SSL === 'true'
    ? { rejectUnauthorized: false }
    : undefined
});

async function crearTablas() {
  try {
    await conexion.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY,
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS favorites (
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        place_id TEXT NOT NULL,
        place_data JSONB NOT NULL,
        PRIMARY KEY (user_id, place_id)
      );
    `);

    console.log('¡Tablas creadas correctamente!');
  } catch (error) {
    console.error('Error al crear las tablas:', error.message);
    process.exitCode = 1;
  } finally {
    await conexion.end();
  }
}

crearTablas();
