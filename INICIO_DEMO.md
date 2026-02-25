# 🚀 GUÍA RÁPIDA PARA LA DEMO

## ⚡ Inicio Rápido (5 minutos)

### 1. Verificar PostgreSQL
```bash
# Verificar que PostgreSQL esté corriendo
Get-Service -Name postgresql*
# O verificar puerto
netstat -ano | findstr :5432
```

### 2. Verificar Base de Datos
```bash
# Conectar a PostgreSQL
psql -U postgres

# Verificar que la base de datos existe
\l

# Si NO existe, crearla:
CREATE DATABASE app_movil_segura;

# Salir
\q
```

### 3. Ejecutar Scripts SQL (si no se han ejecutado)
```bash
cd "base de datos"

# En orden:
psql -U postgres -d app_movil_segura -f schema.sql
psql -U postgres -d app_movil_segura -f rls.sql
psql -U postgres -d app_movil_segura -f audit_triggers.sql
psql -U postgres -d app_movil_segura -f seed.sql
psql -U postgres -d app_movil_segura -f seed_usuarios_prueba.sql
```

### 4. Iniciar Backend
```bash
cd backend

# Verificar que .env existe
if (Test-Path .env) { Write-Host "✅ .env existe" } else { Write-Host "❌ Crear .env" }

# Detener procesos en puerto 3000 (si hay)
Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess | ForEach-Object { taskkill /F /PID $_ }

# Iniciar backend
npm run dev
```

**✅ Deberías ver:**
```
✅ API segura escuchando en puerto 3000
   Ambiente: development
   Base de datos: app_movil_segura
```

### 5. Iniciar Frontend
```bash
cd frontend\ceas_app

# Verificar emulador
flutter devices

# Iniciar app
flutter run -d emulator-5554
```

## 🔑 Credenciales de Prueba

**Todos los usuarios tienen la contraseña: `Test123!`**

| Email | Rol |
|-------|-----|
| `admin@demo.local` | SUPER_ADMINISTRADOR |
| `financiero@demo.local` | ADMINISTRADOR_FINANCIERO |
| `deportivo@demo.local` | ADMINISTRADOR_DEPORTIVO |
| `hotel@demo.local` | ADMINISTRADOR_HOTEL_SALONES |
| `comedor@demo.local` | ADMINISTRADOR_COMEDORES |
| `usuario1@demo.local` | USUARIO_GENERAL |

## 🐛 Solución de Problemas

### Error: "Puerto 3000 en uso"
```powershell
# Detener todos los procesos en puerto 3000
Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue | 
  Select-Object -ExpandProperty OwningProcess | 
  ForEach-Object { taskkill /F /PID $_ }
```

### Error: "Cannot connect to database"
1. Verificar PostgreSQL corriendo:
   ```powershell
   Get-Service -Name postgresql*
   ```

2. Verificar credenciales en `backend/.env`:
   ```
   DB_HOST=localhost
   DB_PORT=5432
   DB_USER=postgres
   DB_PASSWORD=postgres
   DB_NAME=app_movil_segura
   ```

3. Verificar que la base de datos existe:
   ```bash
   psql -U postgres -c "\l" | findstr app_movil_segura
   ```

### Error: "relation does not exist"
Ejecutar scripts SQL en orden (ver paso 3 arriba).

### Error: "JWT secret missing"
Verificar que `backend/.env` tenga:
```
JWT_ACCESS_SECRET=tu-secret-key-super-segura-para-access-token-cambiar-en-produccion
JWT_REFRESH_SECRET=tu-secret-key-super-segura-para-refresh-token-cambiar-en-produccion
```

## ✅ Verificación Final

1. **Backend corriendo**: `http://localhost:3000/health` debería responder
2. **Frontend corriendo**: App abierta en emulador
3. **Login funciona**: Puedes hacer login con `admin@demo.local` / `Test123!`
4. **Navegación funciona**: Puedes ver las diferentes pantallas

## 📱 Para la Demo

1. Mostrar login con diferentes roles
2. Mostrar dashboard personalizado por rol
3. Mostrar navegación dinámica
4. Mostrar diferentes pantallas según permisos

¡Éxito en tu demo! 🎉
