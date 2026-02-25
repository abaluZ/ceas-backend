# Backend - Aplicación Móvil Segura

Backend desarrollado con **Node.js + Express** siguiendo el enfoque **Secure by Design** y alineado con **ISO/IEC 27034**.

## 🚀 Inicio Rápido

### Opción 1: Con Docker (Recomendado)

```bash
# 1. Copiar archivo de variables de entorno
cp .env.example .env

# 2. Iniciar servicios (PostgreSQL + Backend)
docker-compose up -d

# 3. Ver logs
docker-compose logs -f backend
```

El backend estará disponible en `http://localhost:3000`

### Opción 2: Desarrollo Local

#### Requisitos

- Node.js 18+
- PostgreSQL 12+
- Base de datos configurada (ver carpeta `../base de datos`)

#### Pasos

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar variables de entorno
cp .env.example .env
# Editar .env con tus credenciales de PostgreSQL

# 3. Asegurar que la base de datos está configurada
# Ejecutar scripts SQL en orden (ver ../base de datos/README.md):
# - schema.sql
# - rls.sql
# - audit_triggers.sql
# - seed.sql
# - seed_usuarios_prueba.sql

# 4. Iniciar servidor en modo desarrollo
npm run dev

# O en modo producción
npm start
```

## 📋 Usuarios de Prueba

Todos los usuarios de prueba tienen la contraseña: **`Test123!`**

| Email | Rol | Descripción |
|-------|-----|-------------|
| `admin@demo.local` | SUPER_ADMINISTRADOR | Acceso completo |
| `financiero@demo.local` | ADMINISTRADOR_FINANCIERO | Gestión de pagos |
| `deportivo@demo.local` | ADMINISTRADOR_DEPORTIVO | Servicios deportivos |
| `hotel@demo.local` | ADMINISTRADOR_HOTEL_SALONES | Hoteles y salones |
| `comedor@demo.local` | ADMINISTRADOR_COMEDORES | Comedores |
| `usuario1@demo.local` | USUARIO_GENERAL | Usuario general |
| `usuario2@demo.local` | USUARIO_GENERAL | Usuario general |
| `usuario3@demo.local` | USUARIO_GENERAL | Usuario general |

## 🔐 Autenticación

### Login

```bash
POST /api/auth/login
Content-Type: application/json

{
  "email": "admin@demo.local",
  "password": "Test123!",
  "dispositivo": "web"
}
```

**Respuesta:**
```json
{
  "message": "Login exitoso",
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "abc123...",
  "user": {
    "id": "00000000-0000-0000-0000-000000000001",
    "email": "admin@demo.local",
    "nombre": "Super",
    "apellido": "Administrador",
    "roles": ["SUPER_ADMINISTRADOR"]
  }
}
```

### Refresh Token

```bash
POST /api/auth/refresh
Content-Type: application/json

{
  "refreshToken": "abc123..."
}
```

### Logout

```bash
POST /api/auth/logout
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "refreshToken": "abc123..."
}
```

## 📡 Endpoints Principales

### Autenticación
- `POST /api/auth/login` - Iniciar sesión
- `POST /api/auth/refresh` - Refrescar token
- `POST /api/auth/logout` - Cerrar sesión

### Usuarios
- `GET /api/users/me` - Perfil propio
- `GET /api/users` - Listar usuarios (Super Admin)
- `GET /api/users/:id` - Obtener usuario
- `POST /api/users` - Crear usuario (Super Admin)
- `PATCH /api/users/:id` - Actualizar usuario
- `DELETE /api/users/:id` - Eliminar usuario (Super Admin)

### Pagos
- `GET /api/payments` - Listar pagos (Admin Financiero)
- `GET /api/payments/my` - Mis pagos
- `POST /api/payments` - Crear pago
- `GET /api/payments/:id` - Obtener pago

### Servicios
- `GET /api/services` - Listar servicios
- `POST /api/services` - Crear servicio (Admin)
- `PATCH /api/services/:id` - Actualizar servicio (Admin)
- `DELETE /api/services/:id` - Eliminar servicio (Admin)

### Reservas
- `GET /api/reservations/my` - Mis reservas
- `GET /api/reservations` - Listar reservas (Admin)
- `POST /api/reservations` - Crear reserva
- `PATCH /api/reservations/:id/cancel` - Cancelar reserva

### Publicaciones
- `GET /api/publications` - Listar publicaciones
- `GET /api/publications/:id` - Obtener publicación
- `POST /api/publications` - Crear publicación (Admin)
- `PATCH /api/publications/:id` - Actualizar publicación (Admin)
- `DELETE /api/publications/:id` - Eliminar publicación (Admin)

### Auditoría
- `GET /api/audit/logs` - Logs de auditoría (Admin)
- `GET /api/audit/sessions` - Sesiones activas (Super Admin)

## 🏗️ Arquitectura

```
backend/
├── src/
│   ├── app.js                 # Configuración de Express
│   ├── server.js              # Punto de entrada
│   ├── config/
│   │   └── db.js              # Conexión PostgreSQL
│   ├── middlewares/
│   │   ├── authJwt.js        # Autenticación JWT
│   │   ├── rbac.js            # Autorización RBAC
│   │   ├── securityHeaders.js # Headers de seguridad
│   │   ├── errorHandler.js    # Manejo de errores
│   │   └── attachRequestId.js # ID de request
│   ├── services/             # Lógica de negocio
│   │   ├── auth.service.js
│   │   ├── user.service.js
│   │   ├── payment.service.js
│   │   ├── service.service.js
│   │   ├── reservation.service.js
│   │   ├── publication.service.js
│   │   └── audit.service.js
│   └── modules/               # Módulos por dominio
│       ├── auth/
│       ├── users/
│       ├── payments/
│       ├── services/
│       ├── reservations/
│       ├── publications/
│       └── audit/
├── .env.example               # Variables de entorno ejemplo
├── docker-compose.yml         # Docker Compose
├── Dockerfile                 # Dockerfile
└── package.json
```

## 🔒 Seguridad Implementada

### Autenticación
- ✅ JWT con Access Token (15 min) y Refresh Token (7 días)
- ✅ Rotación de Refresh Tokens
- ✅ Control de intentos fallidos (máx 5, bloqueo 30 min)
- ✅ Tokens almacenados como hash en BD

### Autorización
- ✅ RBAC (Role-Based Access Control)
- ✅ Middleware de autorización por rol
- ✅ Row Level Security (RLS) en PostgreSQL
- ✅ Principio de mínimo privilegio

### Protección de Datos
- ✅ Encriptación de datos sensibles (AES-256-GCM)
- ✅ Hashing de contraseñas (bcrypt)
- ✅ Soft delete (no eliminación física)
- ✅ Validación y sanitización de entradas

### Seguridad de Aplicación
- ✅ Helmet.js (headers de seguridad)
- ✅ CORS configurado
- ✅ Rate limiting
- ✅ Manejo seguro de errores (sin fuga de info)
- ✅ Validación con express-validator

### Auditoría
- ✅ Logs automáticos de todas las acciones
- ✅ Registro de sesiones
- ✅ Snapshots antes/después de cambios
- ✅ Trazabilidad completa

## 🧪 Pruebas

```bash
# Ejecutar tests (cuando estén implementados)
npm test
```

## 📝 Variables de Entorno

Ver `.env.example` para todas las variables disponibles.

**⚠️ IMPORTANTE**: Cambiar todos los secrets en producción:
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `ENCRYPTION_KEY` (32 caracteres exactos)

## 🐳 Docker

### Comandos Útiles

```bash
# Iniciar servicios
docker-compose up -d

# Ver logs
docker-compose logs -f

# Detener servicios
docker-compose down

# Reconstruir imágenes
docker-compose build --no-cache

# Acceder a PostgreSQL
docker exec -it app-movil-segura-db psql -U postgres -d app_movil_segura
```

## 📚 Documentación Adicional

- Ver `../base de datos/README.md` para configuración de BD
- Ver `../base de datos/diseno_bd.md` para diseño de BD

## 🆘 Troubleshooting

### Error de conexión a PostgreSQL

1. Verificar que PostgreSQL está corriendo
2. Verificar variables de entorno en `.env`
3. Verificar que la BD existe y tiene los scripts ejecutados

### Error de autenticación

1. Verificar que el usuario existe en la BD
2. Verificar que el password hash es correcto
3. Verificar que el usuario tiene roles asignados

### Error de permisos (403)

1. Verificar que el usuario tiene el rol necesario
2. Verificar que el token JWT es válido
3. Verificar políticas RLS en PostgreSQL

## 📄 Licencia

Proyecto académico - Tesis
