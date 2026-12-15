# Producción — Personalserver

El frontend se publica en https://magenis.store y la API en https://api.magenis.store/api. Traefik termina HTTPS y renueva los certificados mediante el resolver existente `le`. El navegador mantiene sus solicitudes en `/api` del frontend; Next.js las reenvía al backend por la red Docker. MinIO no necesita un dominio público.

## Imágenes y configuración

El `Dockerfile` ofrece los targets `api` y `web`: Bun 1.4.5 fijado por digest, dependencias de `bun.lock`, ejecución sin root y comprobaciones de salud. El frontend usa el servidor standalone de Next.js. Las credenciales y los archivos `.env` se excluyen del contexto de construcción.

```bash
docker build --target api -t magenis-api:RELEASE .
docker build --target web -t magenis-web:RELEASE .
docker image save magenis-api:RELEASE magenis-web:RELEASE | gzip | ssh Personalserver 'gzip -d | docker image load'
```

En el servidor, `/opt/magenis/compose.yaml` corresponde a `deploy/compose.yaml`. Sus archivos `.env`, `.env.api` y `.env.web` tienen permisos 0600. Los ejemplos en `deploy/` describen las variables sin incluir secretos. `RELEASE` identifica las dos imágenes que se ejecutarán. `SITE_ORIGIN` también se define durante la compilación del frontend para generar las URL de SEO correctas; cambiar el dominio requiere reconstruir esa imagen.

La configuración de PostgreSQL y MinIO permanece en `/opt/magenis-infra`, con datos persistentes y puertos publicados únicamente en loopback. La API utiliza la base `magenis`, el usuario `magenis_app` y un usuario S3 limitado al bucket privado `magenis-monorepo`. Los contenedores de la aplicación utilizan las redes externas `magenis` y `traefik-public`; no publican puertos adicionales.

### Ubicación de visitas

Las imágenes de producción activan `ANALYTICS_TRUST_PROXY=1` para la topología Traefik → web → API y Traefik → API. Traefik debe añadir el origen de la conexión al final de `X-Forwarded-For`. Solo se reenvía esa última dirección para vistas y actividad. Si se exponen los puertos directamente, configura `ANALYTICS_TRUST_PROXY=0` en ambos servicios. El desarrollo local ignora estas cabeceras por defecto.

La API carga en memoria una copia local de DB-IP City Lite (~120 MiB descomprimida). Para actualizar los datos, cambia la versión de `dbip-city-lite` en la API y el lockfile, verifica las pruebas de geolocalización y reconstruye la imagen. La consulta no necesita una clave ni una conexión a DB-IP.

## Actualización y recuperación

Antes de actualizar, guarda un respaldo de la base y el valor anterior de `RELEASE`. No ejecutes la semilla de demostración en producción.

```bash
cd /opt/magenis
umask 077
docker exec magenis-postgres pg_dump -U postgres -d magenis -Fc > backups/before-update.dump
# Cambia RELEASE en .env a la etiqueta de las imágenes previamente cargadas.
docker compose run --rm --no-deps api bun node_modules/prisma/build/index.js migrate deploy
docker compose up -d --wait --wait-timeout 180
docker compose ps
```

Comprueba el catálogo, una ficha con galería, la entrada administrativa, `/sitemap.xml`, `/robots.txt` y `https://api.magenis.store/api/categories`. Revisa los logs con `docker compose logs --tail 100`. Para volver a una versión compatible con el esquema vigente, restaura el valor anterior de `RELEASE` y ejecuta `docker compose up -d --wait`. Una migración incompatible requiere un procedimiento de recuperación de datos; cambiar la imagen no revierte migraciones.

El despliegue inicial importa el catálogo local y sus medios, sin cuentas ni sesiones de desarrollo. La cuenta administrativa inicial y su contraseña aleatoria se guardan exclusivamente en `/opt/magenis/admin-credentials.env` (0600). No se incluyen en las imágenes ni en Git. La recuperación posterior de acceso se realiza manualmente según el SRS.

## Despliegue desde GitHub Actions

El workflow **CI** valida los PR a `develop` y `main`. El job **Pruebas** es obligatorio para fusionar a `develop`. Cuando se actualiza `develop`, CI vuelve a probar el commit fusionado y publica ese SHA en producción si las pruebas pasan. SonarQube y Playwright quedan fuera de CI: ejecuta `bun run quality:sonar` para el análisis local o `bun run quality:full` para agregar Playwright.

El entorno `production` de GitHub admite exclusivamente la rama `develop`. Configura estas variables en el entorno.

| Variable             | Uso                                                                 |
| -------------------- | ------------------------------------------------------------------- |
| `DEPLOY_HOST`        | Host SSH de Personalserver.                                         |
| `DEPLOY_PORT`        | Puerto SSH.                                                         |
| `DEPLOY_USER`        | Cuenta magenis-deploy.                                              |
| `DEPLOY_KNOWN_HOSTS` | Entrada `known_hosts` verificada con la clave pública del servidor. |
| `SITE_ORIGIN`        | https://magenis.store, usada en la compilación y en ejecución.      |
| `API_ORIGIN`         | URL interna de la API en la red Docker.                             |
| `FACEBOOK_URL`       | Enlace público opcional.                                            |
| `WHATSAPP_URL`       | Enlace público opcional.                                            |
| `TIKTOK_URL`         | Enlace público opcional.                                            |

Guarda la llave privada dedicada en el secreto `DEPLOY_SSH_KEY` y el contenido íntegro de `.env.api` en `PROD_API_ENV`. Para inicializar o rotar este último, usa la entrada estándar de `gh-personal secret set` con --env `production`. Usa las credenciales vigentes para conservar las sesiones y el acceso a los servicios. Las opciones públicas de la web se editan en las variables del entorno. La semilla de CI solo usa servicios temporales del runner.

Instala `deploy/scripts/deploy-production.py` como /usr/local/sbin/magenis-deploy, propiedad de root y con modo 0755. La cuenta magenis-deploy usa una entrada restrict en `authorized_keys` que fuerza `/usr/bin/sudo -n /usr/local/sbin/magenis-deploy`. Su regla sudo permite únicamente ese ejecutable sin argumentos. Instala cambios futuros del script mediante la sesión administrativa de Personalserver.

El script exige al menos 4 GiB libres en los sistemas de archivos de la aplicación y del motor Docker. Conserva cada respaldo y las imágenes existentes. Antes de migrar guarda el dump verificado y la configuración anterior en un subdirectorio privado de `/opt/magenis/backups`. Mantén las migraciones de `develop` compatibles con la versión que está atendiendo tráfico durante la actualización. Si una migración exige una ventana de mantenimiento, coordina su aplicación con el procedimiento manual.

GitHub Actions registra el SHA desplegado después de verificar ambos contenedores y las rutas públicas por HTTPS. Si falla la activación, el script intenta volver a la configuración y a las imágenes del respaldo. Si también falla la recuperación, revisa el respaldo indicado en el log y el estado de Prisma antes de restaurar datos. Reintenta un despliegue fallido desde el mismo run de Actions mientras su SHA siga en la punta de `develop`.
