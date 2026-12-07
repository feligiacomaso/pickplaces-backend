import 'dotenv/config';
import pg from 'pg';

const { Pool } = pg;

export const conexion = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' || process.env.DATABASE_SSL === 'true'
    ? { rejectUnauthorized: false }
    : undefined
});

conexion.on('error', error => {
  console.error('Error inesperado en el pool de PostgreSQL:', error.message);
});
