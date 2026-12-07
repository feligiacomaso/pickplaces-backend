# PickPaces - Backend

API desarrollada con Node.js y Express. Gestiona los lugares disponibles, los usuarios y sus favoritos. Utiliza PostgreSQL como base de datos.

## Instalación y ejecución local

```bash
npm install
```

Crear un archivo `.env` tomando como referencia `.env.example` y completar las variables de entorno necesarias:

- `PORT`
- `DATABASE_URL`
- `JWT_SECRET`
- `FRONTEND_URL`
- `NODE_ENV`
- `DATABASE_SSL`

Iniciar el servidor:

```bash
npm start
```

## Rutas principales

- `GET /places`: obtiene los lugares disponibles.
- `/user-places`: gestiona los lugares favoritos del usuario. Requiere autenticación mediante token JWT.

## Despliegue

Backend desplegado en Render:

https://pickplaces-backend-qjdz.onrender.com

Repositorio: https://github.com/feligiacomaso/pickplaces-backend
