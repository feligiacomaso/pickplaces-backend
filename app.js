
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

import { conexion } from './database.js';

const app = express();
const PUERTO = process.env.PORT || 3000;
const ORIGENES_PERMITIDOS = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map(origen => origen.trim())
  .filter(Boolean);

// Ruta de los lugares disponibles
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rutaLugares = path.join(__dirname, 'data', 'places.json');

// Clave secreta para firmar los tokens
const CLAVE_JWT = process.env.JWT_SECRET;

if (!CLAVE_JWT) {
  throw new Error('Falta configurar la variable JWT_SECRET.');
}

// Middlewares
app.use(express.json());
app.use(express.static(path.join(__dirname, 'images')));

app.use((req, res, next) => {
  const origen = req.headers.origin;
  if (origen && (ORIGENES_PERMITIDOS.includes(origen) || ORIGENES_PERMITIDOS.includes('*'))) {
    res.setHeader('Access-Control-Allow-Origin', ORIGENES_PERMITIDOS.includes('*') ? '*' : origen);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization'
  );

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  next();
});

// Middleware para verificar el token JWT
function verificarToken(req, res, next) {
  const encabezado = req.headers.authorization;

  if (!encabezado || !encabezado.startsWith('Bearer ')) {
    return res.status(401).json({
      message: 'Token has not been provided.'
    });
  }

  const token = encabezado.split(' ')[1];

  try {
    const datosUsuario = jwt.verify(token, CLAVE_JWT);
    req.usuarioId = datosUsuario.id;
    next();
  } catch (error) {
    return res.status(401).json({
      message: 'Token invalid or expired.'
    });
  }
}

// Obtener todos los lugares disponibles
app.get('/places', async (req, res) => {
  try {
    const { default: fs } = await import('node:fs/promises');
    const contenido = await fs.readFile(rutaLugares, 'utf-8');
    const lugares = JSON.parse(contenido);

    res.status(200).json({ places: lugares });
  } catch (error) {
    console.error('Error al obtener lugares:', error.message);

    res.status(500).json({
      message: 'places not found'
    });
  }
});

// Registrar un usuario
app.post('/register', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      email.trim().length > 255 ||
      password.length < 6
    ) {
      return res.status(400).json({
        message: 'Please enter a valid email and a password with at least 6 characters.'
      });
    }

    const emailNormalizado = email.trim().toLowerCase();

    const contraseñaHash = await bcrypt.hash(password, 10);

    await conexion.query(
      `INSERT INTO users (id, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, email`,
      [randomUUID(), emailNormalizado, contraseñaHash]
    );

    res.status(201).json({
      message: 'User registered successfully.'
    });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({
        message: 'That email is already registered.'
      });
    }

    console.error('Error al registrar usuario:', error.message);

    res.status(500).json({
      message: 'Failed to register user.'
    });
  }
});

// Iniciar sesión
app.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== 'string' ||
      typeof password !== 'string'
    ) {
      return res.status(400).json({
        message: 'Please enter your email and password.'
      });
    }

    const resultado = await conexion.query(
      `SELECT id, email, password_hash
       FROM users
       WHERE email = $1`,
      [email.trim().toLowerCase()]
    );

    const usuario = resultado.rows[0];

    if (!usuario) {
      return res.status(401).json({
        message: 'Email or password is incorrect.'
      });
    }

    const contraseñaValida = await bcrypt.compare(
      password,
      usuario.password_hash
    );

    if (!contraseñaValida) {
      return res.status(401).json({
        message: 'Email or password is incorrect.'
      });
    }

    const token = jwt.sign(
      { id: usuario.id },
      CLAVE_JWT,
      { expiresIn: '2h' }
    );

    res.status(200).json({
      message: 'Login successful.',
      token,
      userId: usuario.id,
      email: usuario.email
    });
  } catch (error) {
    console.error('Error al iniciar sesión:', error.message);

    res.status(500).json({
      message: 'Failed to login user.'
    });
  }
});

// Obtener los favoritos del usuario autenticado
app.get('/user-places', verificarToken, async (req, res) => {
  try {
    const resultado = await conexion.query(
      `SELECT place_data
       FROM favorites
       WHERE user_id = $1`,
      [req.usuarioId]
    );

    const lugaresUsuario = resultado.rows.map(
      favorito => favorito.place_data
    );

    res.status(200).json({
      places: lugaresUsuario
    });
  } catch (error) {
    console.error('Error al obtener favoritos:', error.message);

    res.status(500).json({
      message: 'Failed to fetch user places.'
    });
  }
});

// Actualizar los favoritos del usuario autenticado
app.put('/user-places', verificarToken, async (req, res) => {
  const { places } = req.body;

  if (
    !Array.isArray(places) ||
    !places.every(
      lugar =>
        lugar &&
        typeof lugar.id === 'string' &&
        typeof lugar.title === 'string' &&
        lugar.id.length > 0
    )
  ) {
    return res.status(400).json({
      message: 'The list of favorite places is not valid.'
    });
  }

  let cliente;

  try {
    cliente = await conexion.connect();
    await cliente.query('BEGIN');

    await cliente.query(
      'DELETE FROM favorites WHERE user_id = $1',
      [req.usuarioId]
    );

    const lugaresUnicos = [...new Map(places.map(lugar => [lugar.id, lugar])).values()];
    for (const lugar of lugaresUnicos) {
      await cliente.query(
        `INSERT INTO favorites (user_id, place_id, place_data)
         VALUES ($1, $2, $3)`,
        [req.usuarioId, lugar.id, JSON.stringify(lugar)]
      );
    }

    await cliente.query('COMMIT');

    res.status(200).json({
      message: 'Favorite places updated successfully.'
    });
  } catch (error) {
    if (cliente) {
      await cliente.query('ROLLBACK').catch(() => {});
    }

    console.error('Error al actualizar favoritos:', error.message);

    res.status(500).json({
      message: 'Failed to update favorite places.'
    });
  } finally {
    cliente?.release();
  }
});

// Ruta para endpoints inexistentes
app.use((req, res) => {
  res.status(404).json({
    message: '404 - Not Found'
  });
});

// Iniciar servidor
app.listen(PUERTO, () => {
  console.log(`Servidor funcionando en el puerto ${PUERTO}`);
});
