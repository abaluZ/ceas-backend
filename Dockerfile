# =====================================================
# DOCKERFILE SEGURO - API CEAS
# Diseño Secure by Design - ISO/IEC 27034
# =====================================================

FROM node:18-alpine

WORKDIR /app

# Copiar archivos de dependencias
COPY package*.json ./

# Instalar solo dependencias de producción
RUN npm ci --only=production && npm cache clean --force

# Copiar código fuente
COPY . .

# ⚠️ SEGURIDAD: Crear usuario sin privilegios (equivalente a User=ceas-app en systemd)
# El contenedor NO ejecuta como root, reduciendo el impacto de una vulnerabilidad
RUN addgroup -S ceas && adduser -S ceas-app -G ceas -s /bin/false
RUN chown -R ceas-app:ceas /app

# Cambiar al usuario sin privilegios
USER ceas-app

# Exponer puerto (solo accesible dentro de la red Docker)
EXPOSE 3000

# Comando por defecto
CMD ["node", "src/server.js"]
