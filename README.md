# Magenis Store

Tienda de productos de distintas categorías para Cochabamba. El equipo de la tienda gestiona las categorías desde el panel. El visitante arma su carrito y envía una cotización. Al aprobarla, el vendedor registra la venta y descuenta las existencias en PostgreSQL.

## Desarrollo local

El monorepo usa Bun 1.4.5 (`.bun-version`) para instalar dependencias, comprobar tipos y ejecutar la API y Next.js. Instala también Node.js 26.13.1 (`.node-version`) para herramientas locales como Vitest con cobertura V8 y Playwright. Las dependencias directas tienen versiones exactas. Al actualizar, selecciona la última versión estable compatible y conserva `bun.lock`.

El entorno configurado usa estos servicios locales:

| Recurso                 | Dirección                 |
| ----------------------- | ------------------------- |
| Frontend                | http://localhost:3000     |
| API                     | http://127.0.0.1:4310/api |
| PostgreSQL existente    | 127.0.0.1:9000            |
| MinIO existente, API S3 | http://127.0.0.1:9002     |

En otro equipo, crea `.env` a partir de `.env.example` y `apps/web/.env` a partir de su ejemplo. La API y Prisma leen el archivo de la raíz. El frontend usa `API_ORIGIN` y `SITE_ORIGIN`. `FACEBOOK_URL`, `WHATSAPP_URL` y `TIKTOK_URL` en `apps/web/.env` permiten cambiar los destinos de los botones sociales. Los valores por defecto son los enlaces oficiales proporcionados por la tienda; WhatsApp abre el contacto +591 69680252. Configura una base de desarrollo, un bucket privado, sus credenciales y una clave JWT aleatoria. Los archivos locales con credenciales están excluidos de Git.

```bash
fnm use
bun ci
bun run hooks:install
bun run prepare:workspace
bun run --cwd apps/api db:deploy
bun run --cwd apps/api build
bun run --cwd apps/api seed
bun run dev
```

Al cambiar de pnpm a Bun, retira primero los `node_modules` de la raíz, `apps/api`, `apps/web` y `packages/api-contract`. `bun ci` instala las versiones bloqueadas con dependencias aisladas. `bun run dev` prepara el contrato y Prisma antes de arrancar ambos servidores. Repite `bun run prepare:workspace` tras modificar el contrato o el esquema.

La semilla carga tres productos de muestra y crea el administrador inicial si están definidos `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD`. Repetirla conserva los registros existentes. La entrada al panel es `/admin`. Una sesión administrativa abre Productos y cualquier otro visitante accede al formulario de ingreso administrativo.

## Estructura

El procedimiento de producción con Docker, Traefik y los servicios del servidor está en [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

- `apps/web` presenta las páginas en Next.js con MUI y valida formularios con Zod. Las rutas sin prefijo muestran español. El selector abre la ruta equivalente en `/en` y conserva los parámetros de búsqueda. Los mensajes están en `apps/web/messages`.
- `apps/api` contiene los módulos de autenticación, catálogo, clientes, administradores, inventario, carrito, cotizaciones y ventas. Los casos de uso y los puertos aíslan las reglas comerciales de los controladores NestJS y de los adaptadores Prisma y S3.
- `packages/api-contract` exporta `API_ENDPOINTS`, los tipos de transporte y el constructor de URL. Para incorporar un endpoint, añade su método y patrón al módulo correspondiente, usa ese descriptor en el controlador y consúmelo desde el cliente. El prefijo `/api` lo añade el transporte.
- `packages/tsconfig` contiene la configuración estricta común. El SRS está en [docs/SRS.md](docs/SRS.md).

La API expresa los importes en centavos de boliviano. Los precios, totales, estados y permisos los determina el backend. El acceso privado usa JWT Bearer de 15 minutos y una credencial de renovación rotativa con expiración de 14 días. Las cookies de producción requieren HTTPS.

La aplicación usa `Bun.password` y `Bun.S3Client`; el SDK de AWS solo se usa en las pruebas y para preparar MinIO en CI. Sharp mantiene la validación estricta de imágenes dañadas.

## Catálogo paginado

El catálogo y las categorías muestran 20 productos al inicio y solicitan el siguiente bloque al acercarse al final. Conservan búsqueda y ordenamiento; cambiar filtros reinicia la lista. Si falla una carga, se conservan las tarjetas existentes y se ofrece reintentar. Las fichas relacionadas mantienen su límite de cuatro productos.

`GET /api/products` acepta `q`, `category`, `sort`, `page` (desde 1) y `pageSize` (20 por defecto; máximo 100). Devuelve `{ items, total, page, pageSize, hasMore }`; Prisma aplica los filtros, el orden y la paginación en PostgreSQL. El costo de compra sigue excluido de los datos públicos. `GET /api/catalog/product-index` devuelve únicamente los slugs activos que necesita el sitemap.

Cada bloque tiene una URL `?page=n`, su canónica y enlaces rastreables para continuar sin depender de JavaScript. El sitemap conserva todas las fichas en español e inglés.

## Calidad local

| Comando                 | Qué ejecuta                                                                                                                   |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `bun run quality`       | Lint con Biome, compilación, verificación de tipos, Knip (código y dependencias sin uso) y comprobación de formato con Biome. |
| `bun run quality:sonar` | Lo anterior, más las pruebas de contrato, unitarias y de integración, y el análisis de cobertura con SonarQube.               |
| `bun run quality:full`  | Lo anterior, más las pruebas E2E de Playwright.                                                                               |

`bun run hooks:install` instala el pre-commit una vez por clon o actualiza el hook anterior del repositorio. Al hacer un commit, Git ejecuta `bun run quality` con el árbol de trabajo completo, no solo con los archivos preparados, y cancela el commit si falla un chequeo. Git necesita encontrar `bun` en su `PATH`. El instalador respeta hooks personalizados, no sigue enlaces a directorios de hooks compartidos y no modifica un `core.hooksPath` configurado. Si gestionas tus propios hooks, incorpora `bun run quality` en el tuyo.

Estos tres comandos no se agregan a GitHub Actions. Para verificar los scripts y la instalación del hook en repositorios de prueba, ejecuta `bun test ./tests/local-quality.test.mjs`.

## Pruebas

`bun check` comprueba los tipos de la API, la web, el contrato y las pruebas. Sin una compilación previa, ejecuta `bun run prepare:workspace` y `bun run typecheck` para generar también los tipos de rutas de Next.js. `bun check` no emite archivos; `tsc` genera las declaraciones del contrato y la API compilada.

`bun run biome:check` verifica el formato y las reglas de Biome en JavaScript, TypeScript y JSON, igual que en CI. Usa `bun run biome check --write <rutas>` para formatear, ordenar imports y aplicar correcciones seguras. Para Markdown, YAML y CSS usa `bun fmt <rutas>` o `bun fmt --check <rutas>`.

`DATABASE_URL` identifica la base de uso normal. `TEST_DATABASE_URL` identifica otra base del mismo servidor para las pruebas que crean clientes, alteran el stock o registran ventas. En el entorno local se usan `magenis` y `magenis_test`. Las pruebas del contrato y de mensajes pueden ejecutarse sin datos.

```bash
bun run biome:check
bun run build
bun check
bun test
bun run test:unit
bun run test:integration
bun run test:coverage
```

Aplica las migraciones de Prisma a la base indicada por `TEST_DATABASE_URL` antes de ejecutar las pruebas de integración. La prueba de medios usa un objeto temporal en MinIO y lo elimina al terminar.

`bun test` ejecuta contrato, caché y hooks. `bun run test:contract`, `bun run test:unit` y `bun run test:integration` guardan resultados correctos por suite en `.test-cache`. La clave incluye el código, pruebas, configuración, dependencias, versión de Bun y variables de entorno relevantes. Las suites unitarias (Vitest) y de integración (Bun) conservan sus informes LCOV y los restauran al reutilizar un resultado. `bun run test:unit --force` fuerza la ejecución.

`bun run test:coverage` combina las pruebas unitarias y de integración en `coverage/combined/`. Exige al menos un 95 % en cada métrica: ramas, funciones, sentencias y líneas. Vitest usa V8 para la web y el contrato. Para la API, ambas suites instrumentan el mismo TypeScript con Istanbul antes de transformarlo, de modo que cada rama se cuenta una sola vez.

`bun run quality:sonar` usa Docker, PostgreSQL de pruebas, MinIO y SonarQube local. Configura `SONAR_TOKEN` con una credencial de análisis para `monorepo-magenis` y `SONAR_HOST_URL` con la dirección del servidor en el archivo `.env`. El proyecto exige cero incidencias, cobertura mínima de 97,1 % y duplicación máxima de 0,9 %. Si ya generaste `coverage/combined/lcov.info`, `bun run sonar` ejecuta solo el análisis.

### Playwright manual

Playwright arranca la web en el puerto 3411 y la API en el 4311. El administrador de pruebas usa `TEST_ADMIN_PASSWORD` o, si falta, `SEED_ADMIN_PASSWORD`. La fuente de datos se elige al iniciar la sesión de Playwright:

- **Con `.e2e-seed/` local:** se restaura la misma copia de `snapshot.json` y `media/` en contenedores temporales de PostgreSQL (`postgres:18.6`, puerto 54321) y MinIO (imagen local `docker-personal-minio`, puerto 9012). Se necesita Docker. La copia contiene datos comerciales y clientes ficticios; queda fuera de Git y de las imágenes de despliegue. No se regenera al ejecutar pruebas ni se consulta desarrollo. Para repetir desde el estado inicial en modo UI, cierra y vuelve a abrir Playwright.
- **Sin esa carpeta o en CI:** se usa la semilla de muestra. Configura `TEST_DATABASE_URL` en `.env` con una base separada y ten PostgreSQL y MinIO activos.

```bash
bun run build
bun run playwright install chromium
bun run test:e2e
bun run test:e2e:ui
```

Con esos prerrequisitos listos, `bun run quality:full` ejecuta también la suite E2E. Usa `bun run test:e2e` para ejecutar solo esa suite en la terminal o `bun run test:e2e:ui` para seleccionar y depurar escenarios desde Playwright. Para repetir un flujo, usa `bun run test:e2e tests/e2e/inventory.spec.ts --repeat-each=3`. Abre el último informe con `bun run test:e2e:report`. Las capturas y trazas de fallos quedan en `test-results/`.

| Área                           | Flujos verificados                                                                                                  | Archivo en `tests/e2e`                                       |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Tienda y catálogo              | Idioma, filtros, carga incremental, galería, categorías y productos relacionados                                    | `store.spec.ts`, `storefront.spec.ts`                        |
| Carrito y cotizaciones         | Ajustes de precio y disponibilidad, envío, aprobación y rechazo visible al cliente                                  | `store.spec.ts`, `storefront.spec.ts`                        |
| Cuentas                        | Acceso protegido, alta y baja de acceso administrativo, cierre de sesión e historial privado tras editar un cliente | `store.spec.ts`, `accounts.spec.ts`                          |
| Catálogo del panel             | Filtros, categorías y subcategorías, publicación y retiro de productos con fotos en MinIO                           | `store.spec.ts`, `catalog-admin.spec.ts`                     |
| Caja y ventas                  | Registro de ventas con cliente, precio y descuentos, vista móvil, reparto por lote y anulación                      | `cashier.spec.ts`, `inventory.spec.ts`                       |
| Compras, inventario y reportes | Recepción de lotes, movimientos de stock, recuperación de inversión y gastos filtrados por fecha                    | `purchases.spec.ts`, `inventory.spec.ts`, `expenses.spec.ts` |
| Estadísticas                   | Recorridos, filtros, exclusión de pruebas y revisión reversible de un pico de tráfico                               | `statistics.spec.ts`                                         |

## Cómo interpretar las estadísticas

En **Estadísticas** hay cinco pestañas: **Resumen**, **Tráfico**, **Ubicaciones**, **Productos** y **Recorridos**. Al cambiar de pestaña se mantienen el período, el día seleccionado, el tipo de tráfico y el país. Puedes guardar la URL para volver a la misma vista. En celulares, desliza la barra de pestañas para ver las demás.

En **Resumen → 30 días**, las barras moradas muestran los navegadores del filtro y las rayas muestran los que quedaron fuera. Selecciona un día para consultar las horas en Bolivia y revisar los grupos repetitivos. Usa **Todo el tráfico** para contrastar el total original. Las clasificaciones manuales se aplican solo a las visitas del patrón de ese día y se pueden revertir con **Automática**.

- **Depurado** incluye los registros históricos sin clasificar. Una cookie identifica un navegador, no a una persona: otro perfil, el modo privado o borrar las cookies pueden generar otro visitante.
- **País → Fuera de Bolivia** muestra la actividad de navegadores con ubicación conocida en otros países. Para ver solo uno, elige su nombre. El mapa y los porcentajes mantienen la referencia mundial del período y tipo de tráfico. Un mismo navegador puede figurar en distintos países en días diferentes, pero cuenta una sola vez en el total mundial y una sola vez en el total del exterior.
- La primera ubicación disponible de cada día se estima en el servidor con [DB-IP City Lite](https://db-ip.com/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Estadísticas guarda país, región y ciudad cuando están disponibles, sin guardar la IP ni enviarla a servicios de geolocalización. La red móvil o una VPN pueden dar otra ubicación. Las visitas sin datos, incluidas las históricas y las de localhost, no cuentan como extranjeras. Las ciudades corresponden al último día incluido de cada navegador. Mapa simplificado a partir de [Natural Earth](https://www.naturalearthdata.com/).
- Para hacer pruebas, entra a la tienda con sesión administrativa o pulsa **Excluir este dispositivo** antes de cerrar sesión. Esta última opción marca solo el navegador actual durante un año, salvo que quites la exclusión o borres la cookie. La clasificación interna se aplica al día completo en que se registra actividad de prueba.
- **Sospechoso** indica señales de automatización, no una identidad confirmada. Además de las herramientas automatizadas, se buscan grupos de al menos 12 navegadores de una sola vista sin actividad posterior, con mayoría de dispositivos desconocidos e intervalos repetitivos. Una vista aislada por sí sola no se descarta.
- La procedencia muestra el primer canal registrado en el último día incluido de cada navegador. Solo se conserva el canal, no la URL de referencia. La duración media usa las sesiones con más de una marca de tiempo. El embudo cuenta pasos en orden dentro de la misma sesión; las cotizaciones anteriores a esta medición no se pueden reconstruir.

## Medios de muestra

La semilla usa tres fotos locales de [pantalón](https://images.unsplash.com/photo-1594633312681-425c7b97ccd1), [labial](https://images.unsplash.com/photo-1586495777744-4413f21062fa) y [abrigo](https://images.unsplash.com/photo-1548126032-079a0fb0099d). Las nuevas portadas se cargan desde el panel, se validan en la API y se guardan en MinIO. La tipografía y los colores del prototipo son provisionales hasta recibir el logo oficial.
