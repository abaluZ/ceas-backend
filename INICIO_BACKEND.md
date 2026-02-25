# 🚀 Inicio Rápido del Backend

## ✅ Estado Actual

El backend está **corriendo** en: `http://localhost:3000`

## 📋 Verificación

### 1. Verificar que el servidor está corriendo

```bash
# Ver procesos en puerto 3000
netstat -ano | findstr :3000

# O probar con curl
curl http://localhost:3000
```

### 2. Probar el endpoint de login

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"admin@demo.local\",\"password\":\"Test123!\",\"dispositivo\":\"web\"}"
```

### 3. Desde el navegador

Abre: `http://localhost:3000` (debería mostrar un mensaje o error 404, lo cual es normal)

## 🔧 Comandos Útiles

### Iniciar el servidor

```bash
cd backend
npm run dev    # Modo desarrollo (con nodemon)
# o
npm start      # Modo producción
```

### Detener el servidor

Presiona `Ctrl + C` en la terminal donde está corriendo

### Ver logs

Los logs aparecen en la terminal donde ejecutaste `npm run dev`

## 📝 Variables de Entorno

El archivo `.env` está configurado con:

- **Puerto**: 3000
- **Base de datos**: PostgreSQL en localhost:5432
- **Base de datos**: `app_movil_segura`
- **Usuario BD**: postgres
- **Password BD**: postgres

⚠️ **IMPORTANTE**: Asegúrate de que:
1. PostgreSQL esté corriendo
2. La base de datos `app_movil_segura` exista
3. Los scripts SQL estén ejecutados (ver `../base de datos/README.md`)

## 🐛 Solución de Problemas

### Error: "Cannot connect to database"

1. Verifica que PostgreSQL esté corriendo:
```bash
# Windows
Get-Service -Name postgresql*

# O verifica el puerto
netstat -ano | findstr :5432
```

2. Verifica las credenciales en `.env`

3. Verifica que la base de datos exista:
```bash
psql -U postgres -c "\l" | findstr app_movil_segura
```

### Error: "relation does not exist"

Ejecuta los scripts SQL en orden:
```bash
cd "../base de datos"
psql -U postgres -d app_movil_segura -f schema.sql
psql -U postgres -d app_movil_segura -f rls.sql
psql -U postgres -d app_movil_segura -f audit_triggers.sql
psql -U postgres -d app_movil_segura -f seed.sql
psql -U postgres -d app_movil_segura -f seed_usuarios_prueba.sql
```

### Error: "Redis connection failed"

Redis es opcional. El sistema funciona sin él. Si quieres usar Redis:

1. Instala Redis
2. Inícialo
3. O simplemente ignora el warning (el sistema funcionará igual)

## ✅ Próximos Pasos

1. ✅ Backend corriendo en puerto 3000
2. 🎯 **Conectar la app Flutter** (actualiza `.env` en `frontend/ceas_app` con `API_BASE_URL=http://localhost:3000/api`)
3. 🎯 **Probar login** desde la app móvil

## 📱 Configuración para Flutter

En `frontend/ceas_app/.env`:

```env
API_BASE_URL=http://localhost:3000/api
```

**Nota**: Si estás usando un emulador Android, usa `http://10.0.2.2:3000/api` en lugar de `localhost`.
