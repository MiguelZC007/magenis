# Producción — Personalserver

El frontend se publica en https://magenis.store y la API en https://api.magenis.store/api. Traefik termina HTTPS y renueva los certificados mediante el resolver existente `le`. El navegador mantiene sus solicitudes en `/api` del frontend; Next.js las reenvía al backend por la red Docker. MinIO no necesita un dominio público.

## Imágenes y configuración

El `Dockerfile` ofrece los targets `api` y `web`: Node.js 26.13.1 fijado por digest, dependencias del lockfile, ejecución sin root y comprobaciones de salud. El frontend usa el servidor standalone de Next.js. Las credenciales y los archivos `.env` se excluyen del contexto de construcción.

```bash
docker build --target api -t magenis-api:RELEASE .
docker build --target web -t magenis-web:RELEASE .
docker image save magenis-api:RELEASE magenis-web:RELEASE | gzip | ssh Personalserver 'gzip -d | docker image load'
```

En el servidor, `/opt/magenis/compose.yaml` corresponde a `deploy/compose.yaml`. Sus archivos `.env`, `.env.api` y `.env.web` tienen permisos 0600. Los ejemplos en `deploy/` describen las variables sin incluir secretos. `RELEASE` identifica las dos imágenes que se ejecutarán. `SITE_ORIGIN` también se define durante la compilación del frontend para generar las URL de SEO correctas; cambiar el dominio requiere reconstruir esa imagen.

La configuración de PostgreSQL y MinIO permanece en `/opt/magenis-infra`, con datos persistentes y puertos publicados únicamente en loopback. La API utiliza la base `magenis`, el usuario `magenis_app` y un usuario S3 limitado al bucket privado `magenis-monorepo`. Los contenedores de la aplicación utilizan las redes externas `magenis` y `traefik-public`; no publican puertos adicionales.

## Actualización y recuperación

Antes de actualizar, guarda un respaldo de la base y el valor anterior de `RELEASE`. No ejecutes la semilla de demostración en producción.

```bash
cd /opt/magenis
umask 077
docker exec magenis-postgres pg_dump -U postgres -d magenis -Fc > backups/before-update.dump
# Cambia RELEASE en .env a la etiqueta de las imágenes previamente cargadas.
docker compose run --rm --no-deps api node node_modules/prisma/build/index.js migrate deploy
docker compose up -d --wait --wait-timeout 180
docker compose ps
```

Comprueba el catálogo, una ficha con galería, la entrada administrativa, `/sitemap.xml`, `/robots.txt` y `https://api.magenis.store/api/categories`. Revisa los logs con `docker compose logs --tail 100`. Para volver a una versión compatible con el esquema vigente, restaura el valor anterior de `RELEASE` y ejecuta `docker compose up -d --wait`. Una migración incompatible requiere un procedimiento de recuperación de datos; cambiar la imagen no revierte migraciones.

El despliegue inicial importa el catálogo local y sus medios, sin cuentas ni sesiones de desarrollo. La cuenta administrativa inicial y su contraseña aleatoria se guardan exclusivamente en `/opt/magenis/admin-credentials.env` (0600). No se incluyen en las imágenes ni en Git. La recuperación posterior de acceso se realiza manualmente según el SRS.
