# 🚀 Inicio Rápido - Backend y Base de Datos

Guía paso a paso para poner en funcionamiento el backend y la base de datos.

## Opción 1: Docker (Más Fácil) ⭐

### 1. Configurar variables de entorno

```bash
cd backend
cp .env.example .env
# Editar .env si es necesario (por defecto funciona con Docker)
```

### 2. Iniciar servicios

```bash
cd backend
docker-compose up -d
```

Esto iniciará:
- PostgreSQL en el puerto 5432
- Backend en el puerto 3000

### 3. Verificar que todo funciona

```bash
# Ver logs del backend
docker-compose logs -f backend

# Probar login
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.local","password":"Test123!","dispositivo":"web"}'
```

## Opción 2: Desarrollo Local

### 1. Instalar PostgreSQL

Asegúrate de tener PostgreSQL 12+ instalado y corriendo.

### 2. Crear base de datos

```bash
psql -U postgres -c "CREATE DATABASE app_movil_segura;"
```

### 3. Ejecutar scripts SQL en orden

```bash
cd "base de datos"

# 1. Esquema base
psql -U postgres -d app_movil_segura -f schema.sql

# 2. Row Level Security
psql -U postgres -d app_movil_segura -f rls.sql

# 3. Triggers de auditoría
psql -U postgres -d app_movil_segura -f audit_triggers.sql

# 4. Datos iniciales (roles y permisos)
psql -U postgres -d app_movil_segura -f seed.sql

# 5. Usuarios de prueba
psql -U postgres -d app_movil_segura -f seed_usuarios_prueba.sql
```

### 4. Configurar backend

```bash
cd backend

# Instalar dependencias
npm install

# Configurar variables de entorno
cp .env.example .env
# Editar .env con tus credenciales de PostgreSQL
```

### 5. Iniciar servidor

```bash
npm run dev
```

El servidor estará en `http://localhost:3000`

## ✅ Verificar Instalación

### Probar Login

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@demo.local",
    "password": "Test123!",
    "dispositivo": "web"
  }'
```

Deberías recibir un response con `accessToken` y `refreshToken`.

### Probar Endpoint Protegido

```bash
# Primero obtener el token del login anterior
TOKEN="tu-access-token-aqui"

# Probar endpoint protegido
curl -X GET http://localhost:3000/api/users/me \
  -H "Authorization: Bearer $TOKEN"
```

## 📋 Usuarios de Prueba

Todos tienen la contraseña: **`Test123!`**

| Email | Rol |
|-------|-----|
| `admin@demo.local` | SUPER_ADMINISTRADOR |
| `financiero@demo.local` | ADMINISTRADOR_FINANCIERO |
| `deportivo@demo.local` | ADMINISTRADOR_DEPORTIVO |
| `hotel@demo.local` | ADMINISTRADOR_HOTEL_SALONES |
| `comedor@demo.local` | ADMINISTRADOR_COMEDORES |
| `usuario1@demo.local` | USUARIO_GENERAL |
| `usuario2@demo.local` | USUARIO_GENERAL |
| `usuario3@demo.local` | USUARIO_GENERAL |

## 🐛 Solución de Problemas

### Error: "Cannot connect to database"

1. Verificar que PostgreSQL está corriendo
2. Verificar variables de entorno en `.env`
3. Verificar que la base de datos existe

### Error: "relation does not exist"

Ejecutar los scripts SQL en el orden correcto (ver paso 3 de Opción 2).

### Error: "Invalid credentials"

Verificar que ejecutaste `seed_usuarios_prueba.sql` y que el hash de contraseña es correcto.

### Error: "Permission denied" (403)

Verificar que el usuario tiene el rol necesario para acceder al endpoint.

## 📚 Próximos Pasos

1. ✅ Backend funcionando
2. ✅ Base de datos configurada
3. ✅ Usuarios de prueba creados
4. 🎯 **Listo para conectar el frontend**

El backend está listo para recibir peticiones del frontend Flutter.
