# Magenis Store — Especificación de Requisitos de Software

**Versión:** 0.25 — **Borrador para validación**\
**Estado:** borrador con requisitos confirmados, propuestos y pendientes.  
**Idioma del documento:** español. **Interfaz:** español por defecto e inglés por selección explícita. **Mercado inicial:** Cochabamba, Bolivia.

Este documento define el catálogo público, el carrito de compras y el panel privado de Magenis Store. Los visitantes podrán seleccionar artículos y revisar su compra dentro de la tienda. Al finalizar, el cliente enviará una cotización al panel para que un vendedor decida si la aprueba. Aprobarla registra la venta y descuenta sus unidades en una sola operación. El cliente podrá volver a su cuenta con su celular y contraseña para consultar sus pedidos. El panel llevará las existencias y los registros comerciales.

## 1. Propósito y alcance

El sistema permitirá a los visitantes explorar productos de cualquier categoría, consultar precios públicos y disponibilidad, y agregar productos a su carrito. Los administradores actuarán como vendedores al revisar cotizaciones y completar ventas. Compartirán permisos para gestionar el catálogo, las existencias, los registros comerciales y el acceso administrativo.

El **carrito de compras** conserva la selección mientras el visitante navega. Permite modificar cantidades, quitar productos y revisar el total en Bs antes de finalizar la compra.

### 1.1 Convención de estado

- **Confirmado:** decisión expresada por la persona solicitante.
- **Propuesto:** requisito o medida recomendada para revisión, aún sin aprobación.
- **Pendiente:** falta una decisión o dato para cerrar el requisito.

Los identificadores son estables. En la versión 0.15 se retiran RF-24, RF-25 y RP-01, correspondientes al canal externo de la versión anterior. Un estado pendiente no impide validar el resto del borrador.

## 2. Actores

| Actor | Descripción |
|---|---|
| Visitante | Consulta el catálogo y gestiona su carrito sin iniciar sesión. |
| Cliente registrado | Accede a su cuenta con su celular y contraseña y consulta el historial y el estado de sus pedidos. |
| Administrador | Accede al área privada y gestiona productos, medios, categorías, existencias, registros de cotizaciones y ventas, y acceso administrativo. Todos los administradores tienen los mismos permisos. |
| Almacenamiento de medios | MinIO existente en el servidor de la tienda, previsto para guardar imágenes y videos. |

## 3. Requisitos funcionales

### Catálogo público

| ID | Estado | Requisito |
|---|---|---|
| RF-01 | Confirmado | El sistema presentará un catálogo público centralizado de productos físicos de Magenis Store. |
| RF-02 | Confirmado | El catálogo admitirá todo tipo de productos físicos. Los filtros de categoría mostrarán las categorías activas que los administradores gestionen en el panel. |
| RF-03 | Confirmado | El visitante podrá buscar por nombre de producto y filtrar por categoría o subcategoría. |
| RF-43 | Confirmado | El catálogo público cargará 20 productos por defecto y utilizará scroll infinito para solicitar los siguientes bloques de 20 al acercarse al final de la lista. La paginación se aplicará desde el backend y conservará la búsqueda, la categoría y el ordenamiento seleccionados. |
| RF-44 | Confirmado | Estadísticas mostrará navegadores únicos, activos en los últimos cinco minutos, vistas, sesiones por pestaña (30 minutos de inactividad), tendencia diaria, detalle por hora, dispositivo, procedencia y pasos del catálogo a la cotización. Admitirá Hoy, 7 días, 30 días e intervalos personalizados en hora de Bolivia, en español e inglés. |
| RF-45 | Confirmado | Estadísticas mostrará las transiciones y secuencias más frecuentes entre tipos de página de la tienda, y un ranking de productos por navegadores únicos y aperturas de su ficha. El ranking podrá filtrarse por nombre y categoría. Las tablas administrativas aplicarán filtros y paginación en el servidor, con 10 filas inicialmente y opciones de 25 y 50. Se agruparán ambos idiomas por producto y se conservarán los registros durante los últimos 12 meses. |
| RF-46 | Confirmado | El filtro depurado excluirá por navegador y día el tráfico interno, los bots identificados y la actividad sospechosa. Incluirá los registros sin clasificar. Las visitas a la tienda con sesión administrativa o desde un navegador marcado para pruebas contarán como internas. La marca adicional persistirá tras cerrar sesión hasta quitarla o perder la cookie. El administrador podrá consultar todos los tipos y revisar o revertir la clasificación de los grupos repetitivos de un día sin borrar sus vistas. |
| RF-47 | Confirmado | Estadísticas mostrará la distribución mundial de navegadores por país y las principales ciudades y regiones disponibles. Permitirá filtrar el informe y el ranking por país, fuera de Bolivia o sin ubicación. Se estimará la ubicación localmente por IP sin almacenarla ni restringir el acceso a la tienda por país. |
| RF-48 | Confirmado | Estadísticas se organizará en Resumen, Tráfico, Ubicaciones, Productos y Recorridos. Solo se consultará el contenido de la pestaña activa. Se conservarán los filtros compartidos al navegar y la pestaña al recargar o cambiar de idioma. En pantallas pequeñas la barra de pestañas admitirá desplazamiento horizontal. |
| RF-04 | Confirmado | Para publicar un producto se requerirán nombre, al menos una foto, categoría habilitada, precio de venta y costo unitario de compra. La descripción y los videos serán opcionales. Desde el catálogo se podrá abrir una página de detalle por producto con los datos públicos, el estado y una galería manual de sus imágenes. La ficha no mostrará el costo. |
| RF-05 | Confirmado | Cada publicación representará un producto sin variantes, con una o varias unidades idénticas. El sistema controlará el stock por producto y asignará **1 unidad por defecto** al darlo de alta. |
| RF-06 | Confirmado | El precio público se mostrará en Bs, para el mercado inicial de Cochabamba, Bolivia. |
| RF-07 | Confirmado | La ficha mostrará uno de tres estados: **Disponible**, **En cotización** o **Vendido**. Con stock positivo, el administrador podrá elegir Disponible o En cotización. Ambos permiten agregar el producto al carrito si la publicación está activa y hay stock suficiente. En cotización no reserva unidades ni impide que otra persona agregue el producto a su carrito. Con stock cero, el estado será Vendido. |
| RF-08 | Confirmado | Un producto Vendido seguirá visible con ese estado mientras su publicación esté activa, incluso si su categoría o subcategoría histórica se deshabilitó. No se podrá agregar al carrito ni comprar. |

### Administración de productos y acceso

| ID | Estado | Requisito |
|---|---|---|
| RF-09 | Confirmado | Un administrador podrá crear y modificar productos, precios y estados respetando RF-07. La creación y edición se harán en una página con información general, fotos, precios, existencias, publicación y vista previa. El stock inicial se define al crear el producto y se ajusta desde Inventario. Editar el carrito no modifica el stock ni el estado. Vender o retirar la última unidad cambia el estado a Vendido. Reponer unidades desde cero lo cambia a Disponible. |
| RF-10 | Confirmado | El costo unitario de compra solo estará disponible para los administradores. No se expondrá en el catálogo, el carrito ni las respuestas públicas. |
| RF-11 | Confirmado | El sistema permitirá varios administradores con los mismos permisos, incluidos gestionar catálogo y acceso administrativo. No habrá roles separados de propietario y colaborador. No se podrá dar de baja al último administrador habilitado. |
| RF-12 | Confirmado | El acceso al panel administrativo requerirá una cuenta de administrador y autenticación con correo electrónico y contraseña. La cuenta no necesitará confirmar su dirección de correo para iniciar sesión. El enlace «Administración» abrirá el inicio del panel con una sesión administrativa válida y el formulario de acceso administrativo para visitantes y clientes. |
| RF-13 | Confirmado | La administración permitirá agregar y retirar fotos y videos, ordenar los medios y elegir una foto como portada. |

### Medios de producto

| ID | Estado | Requisito |
|---|---|---|
| RF-14 | Confirmado | El administrador podrá cargar archivos de imagen y videos cortos para asociarlos con productos. Se admitirá más de un medio por producto. No se usarán enlaces a publicaciones de redes sociales como sustituto de los archivos. |
| RF-15 | Confirmado | La duración máxima de cada video será de 15 segundos. |
| RF-16 | Confirmado | Los medios se almacenarán en el MinIO existente en el servidor de la tienda, usando AWS S3 SDK configurado para apuntar a MinIO. No se requiere almacenamiento en AWS Cloud. La infraestructura no ha sido verificada. |
| RF-17 | Confirmado | Por ahora no se fija una cuota de negocio para cantidad o tamaño de archivos. Los límites prácticos de infraestructura y los controles de seguridad siguen pendientes (RP-09). Los archivos deberán validarse antes de aceptarse. |
| RF-18 | Confirmado | Las imágenes se optimizarán dinámicamente para su visualización. Se conservará el original en MinIO y se servirán representaciones derivadas de tamaño y calidad apropiados. En cada bloque de productos se cargará inicialmente una portada por producto, sin precargar las galerías ni los videos. Si una tarjeta tiene más imágenes, pasar el cursor por su portada activará su carrusel y se solicitarán las imágenes adicionales a medida que se muestren. El carrusel recorrerá las imágenes en bucle con una línea de progreso y un fundido entre fotos. Al retirar el cursor se detendrá el avance automático. Habrá controles manuales para teclado o pantalla táctil y no habrá avance automático si el dispositivo pide movimiento reducido. El ejemplo de un original de 3 MB no fija un tamaño objetivo. No se exige ImageKit ni otro SaaS de pago. |
| RF-19 | Propuesto | Cargar de forma diferida las portadas que estén fuera de pantalla y renovar las representaciones derivadas cuando se sustituya una imagen. Validar la estrategia de caché y actualización durante el diseño técnico. |
| RF-20 | Pendiente | Definir formatos de archivo aceptados, límites técnicos operativos, validaciones y manejo de fallos de carga. No se requiere transcodificación automática de video. |

### Carrito de compras

| ID | Estado | Requisito |
|---|---|---|
| RF-21 | Confirmado | Desde la ficha de una publicación activa, el visitante podrá agregar al carrito un producto Disponible o En cotización con stock suficiente. |
| RF-22 | Confirmado | El visitante podrá ver su carrito, cambiar cantidades enteras positivas, quitar artículos o vaciarlo. La selección se conservará en el mismo navegador al navegar, recargar la página o cerrar y volver a abrir el navegador. |
| RF-23 | Confirmado | Cada línea mostrará el producto, la cantidad, el precio público unitario y el subtotal en Bs. El total será la suma de los subtotales y se actualizará al cambiar cantidades o quitar artículos. |
| RF-26 | Confirmado | Agregar productos, modificar cantidades o abandonar el carrito no generará ventas, cobros ni movimientos de inventario. |
| RF-27 | Confirmado | Al recuperar el carrito y antes de finalizar la compra, el sistema verificará la activación, el estado, el precio y el stock de cada producto. Si se desactivó o se agotó, avisará y lo excluirá de la compra y del total. Si quedan menos unidades que las solicitadas, indicará cuántas hay y pedirá ajustar la cantidad o quitar el artículo. Si cambió el precio, mostrará el cambio y exigirá aceptar el nuevo total. Solo se podrá continuar con un carrito válido y con al menos un producto. |
| RF-34 | Confirmado | Para finalizar la compra, el visitante accederá a su cuenta de cliente. El miniformulario de registro tendrá tres campos obligatorios: número de celular, nombre y contraseña. Con un número nuevo y los tres campos completos se creará la cuenta. Si el celular normalizado ya existe, el cliente iniciará sesión con ese número y su contraseña. Un intento de registro con un número existente conservará las credenciales, el nombre y el historial. El administrador podrá corregir el nombre. |
| RF-39 | Confirmado | Al finalizar un carrito válido, se registrará una cotización pendiente de aprobación con el cliente, los productos, las cantidades y los precios unitarios aceptados en Bs. Aparecerá en el panel del vendedor. El cliente verá que su cotización fue recibida y está pendiente de aprobación. Al confirmarse el registro de la cotización, el carrito se vaciará automáticamente y la cotización quedará en «Mis pedidos». Si el registro falla, el carrito conservará los productos y cantidades para reintentar. Podrán recibirse varias cotizaciones pendientes por el mismo producto. Enviar la cotización no reserva ni descuenta unidades. |
| RF-40 | Confirmado | Al aprobar una cotización pendiente, el vendedor completará la venta en la misma acción. El sistema comprobará el stock de todas las líneas, registrará una única venta vinculada a la cotización y descontará sus unidades en una sola operación. Si falta stock, la cotización seguirá pendiente y se conservará el inventario. Un rechazo manual cerrará la cotización sin vender ni descontar unidades. |

### Cuenta e historial de pedidos

| ID | Estado | Requisito |
|---|---|---|
| RF-41 | Confirmado | Al ingresar con su celular y contraseña, el cliente podrá consultar en «Mis pedidos» sus propias cotizaciones con sus productos, cantidades, importes y estado. Una cotización rechazada seguirá en el historial. Cuando se complete una venta, el pedido mostrará el resultado y conservará los importes acordados. |
| RF-42 | Confirmado | El vendedor decidirá cuáles de las cotizaciones pendientes aprobar, dentro de las existencias disponibles para todos sus productos. Cada aprobación consumirá el stock de sus líneas. Dos vendedores que aprueben al mismo tiempo no podrán vender dos veces una misma unidad. Las cotizaciones que excedan ese límite seguirán pendientes hasta que el vendedor las rechace manualmente o haya stock para aprobarlas. El rechazo será visible en «Mis pedidos». |

### Publicaciones, categorías y registros comerciales

| ID | Estado | Requisito |
|---|---|---|
| RF-28 | Confirmado | Los administradores podrán publicar u ocultar un producto desde la tabla y deshacer el cambio sin alterar las existencias ni los registros históricos. Mientras esté desactivada, no aparecerá en el catálogo ni se podrá agregar al carrito o comprar. La activación es independiente del estado Vendido, que sí puede mostrarse en el catálogo (RF-08). Si una reposición desde cero devuelve unidades a un producto con categoría o subcategoría deshabilitada, se repondrá el stock y el producto quedará Disponible y despublicado. Para volver a publicarlo, el administrador deberá reclasificarlo con una categoría habilitada y solo subcategorías aplicables y habilitadas. |
| RF-29 | Confirmado | Los administradores podrán crear, consultar, editar y dar de baja lógicamente categorías y subcategorías sin cambios de código. Antes de una baja deberán reclasificarse las publicaciones activas Disponibles o En cotización que utilicen la clasificación afectada. Las publicaciones Vendidas conservarán su clasificación histórica y su visibilidad previa. Los productos despublicados podrán conservar sus vínculos históricos hasta su reclasificación para volver a publicarse. Una subcategoría se creará una sola vez y podrá vincularse con varias categorías o quedar disponible para cualquiera. Por ejemplo, **Infantil** podrá reutilizarse en **Ropa** y **Zapatos** sin duplicarla. Un producto podrá pertenecer a varias subcategorías aplicables. Ambos listados administrativos podrán filtrarse por nombre y vinculación. Los formularios de creación y edición se abrirán en modales. En el modal de subcategorías, las categorías asociadas se elegirán mediante un selector de selección múltiple. |
| RF-30 | Confirmado | Además de atender las cotizaciones recibidas del carrito, el administrador podrá registrar manualmente cotizaciones y ventas. Cada registro llevará su cliente, productos, cantidades y precios de venta unitarios acordados en Bs. Cambiar el precio del catálogo no modificará esos registros. Una cotización manual podrá incluir una cantidad superior al stock disponible. |
| RF-31 | Confirmado | El administrador podrá gestionar el stock disponible. La cantidad de cada producto en el carrito o en una venta no podrá exceder las unidades disponibles. Agregar al carrito o registrar una cotización no descontará ni reservará stock. |
| RF-32 | Confirmado | Registrar una venta concretada descontará las unidades vendidas. Si no hay unidades suficientes para completar toda la venta, no se registrará ni se descontarán unidades. Al venderse la última unidad, el producto quedará Vendido. |
| RF-33 | Confirmado | Debajo de los datos del producto, la página de detalle mostrará hasta cuatro publicaciones relacionadas visibles en el catálogo, sin incluir el producto seleccionado. Primero se mostrarán las que compartan alguna subcategoría. Si quedan lugares, se completarán con otras de la misma categoría. Cada sugerencia abrirá su propia ficha. Si no hay coincidencias, se omitirá la sección. |
| RF-35 | Confirmado | Aprobar una cotización pendiente la convertirá completa en una venta una sola vez, con los mismos productos, cantidades, precios y cliente. En el momento de la conversión deberá haber stock suficiente para todas sus líneas. Si falta alguna unidad, se conservará la cotización sin convertir y el inventario quedará intacto. Si cambia el acuerdo, se registrará una nueva cotización sin modificar la anterior. |
| RF-36 | Confirmado | Anular una venta repondrá todas sus unidades una sola vez y conservará el historial. La anulación se usará si la venta no ocurrió o se recuperaron todas las unidades. Una corrección se registrará como nueva venta, sin editar la original. La reposición se aplicará aun si la clasificación histórica está deshabilitada, de acuerdo con RF-28. |
| RF-37 | Confirmado | El panel permitirá registrar entradas y salidas de inventario con motivo. No permitirá que el stock quede negativo. Una salida que agote las unidades dejará el producto Vendido. Una entrada que reponga stock desde cero lo dejará Disponible, con la regla de publicación de RF-28. |
| RF-38 | Confirmado | Una cotización o venta manual requerirá un cliente. El vendedor buscará al cliente por celular normalizado desde el panel y, si existe, asociará la operación a su cuenta. Si el número es nuevo, el alta incluirá el nombre del cliente y la contraseña elegida por el propio cliente, conforme a RF-34. Las operaciones registradas para ese cliente quedarán vinculadas a la misma cuenta. |

## 4. Reglas de negocio

| ID | Estado | Regla |
|---|---|---|
| RN-01 | Confirmado | El costo de compra unitario y el precio público de venta son valores independientes. El sistema no los derivará uno del otro. |
| RN-02 | Confirmado | Los administradores pueden consultar el costo. El catálogo y el carrito solo usarán el precio público de venta. |
| RN-03 | Confirmado | Ejemplo ilustrativo: costo Bs 50 y precio público Bs 100. La diferencia de Bs 50 representa el margen bruto unitario solo si el artículo se vende a ese precio. No equivale a utilidad neta. |
| RN-04 | Confirmado | El panel conserva los registros internos de cotizaciones, ventas, lotes de compra y gastos. Los reportes internos usan los importes registrados en el sistema. |
| RN-05 | Confirmado | El subtotal de cada producto es su precio público en Bs multiplicado por la cantidad seleccionada. El total del carrito suma esos subtotales. |
| RN-06 | Confirmado | Un cambio de precio rige para las nuevas operaciones. Las ventas o cotizaciones anteriores conservan el precio acordado. Si se guardaron a Bs 20 y el precio vigente cambia a Bs 25, esos registros quedan a Bs 20 y una nueva venta al precio vigente toma Bs 25. La venta por conversión conserva el precio cotizado, incluido el aceptado por el cliente al finalizar el carrito. |
| RN-07 | Confirmado | El stock es una cantidad entera no negativa. Vender una unidad de una publicación con stock mayor a 1 reduce la cantidad sin marcarla Vendido. El estado pasa a Vendido al llegar a cero por venta o ajuste. Al reponer unidades desde cero pasa a Disponible. |
| RN-08 | Confirmado | Un descuento puede asignarse a varios productos. Desde la edición de un producto se podrá asignar o retirar una promoción existente, consultar su estado y revisar el precio con descuento antes de guardar. Cada producto solo puede pertenecer a un descuento, aun si está inactivo, programado o vencido. Para cambiarlo de promoción hay que quitarlo de la anterior o eliminarla. |
| RN-09 | Confirmado | El catálogo muestra el precio original tachado junto al precio rebajado de los productos en oferta. |
| RN-10 | Propuesto | Una promoción activa se aplica desde el inicio inclusive hasta el fin exclusivo (hora de Bolivia); ambos límites son opcionales. El porcentaje o monto fijo por unidad debe dejar un precio positivo menor que el original. El catálogo ordena por el precio final. El carrito y la caja aplican ese importe sin acumular descuentos; los comprobantes conservan los precios acordados. |

## 5. Restricciones y requisitos técnicos

| ID | Estado | Requisito |
|---|---|---|
| RT-01 | Confirmado | El almacenamiento previsto para medios es el MinIO ya existente en el servidor de la tienda, accedido mediante AWS S3 SDK configurado para MinIO. La existencia, capacidad y configuración no se han verificado en este trabajo. |
| RT-02 | Confirmado | Los archivos originales no tienen una cuota de negocio fijada por ahora. La solución deberá respetar límites reales del servidor y controles de seguridad aún por definir. |
| RT-03 | Confirmado | La optimización de imagen debe reducir lo transferido para visualización mediante representaciones adecuadas, sin exigir un proveedor externo de pago ni establecer un porcentaje de compresión no acordado. |
| RT-04 | Confirmado | Monorepo de Bun con dos aplicaciones en TypeScript estricto. Next.js App Router, MUI y Zod presentan la interfaz. NestJS sobre Fastify implementa la lógica de negocio con arquitectura hexagonal, DTOs validados con class-validator y acceso a PostgreSQL mediante Prisma. Se elegirán las últimas versiones estables compatibles de las dependencias. Los parámetros operativos de carga y despliegue se acuerdan en RP-09 y RP-12. |
| RT-05 | Confirmado | En esta versión, la recuperación de acceso administrativo se atenderá manualmente por base de datos como tarea operativa autorizada. No se incluye un flujo de recuperación por correo ni desde el panel. |
| RT-06 | Confirmado | El contrato de transporte compartido define API_ENDPOINTS, agrupado por módulo, con métodos HTTP y patrones de ruta. Controladores y cliente web consumen ese contrato. Identificadores, archivos y rutas usan nombres en inglés. |
| RT-07 | Confirmado | La API protege las operaciones privadas mediante JWT Bearer. Los clientes acceden con celular y contraseña, y los administradores con correo y contraseña. |

## 6. Calidad y seguridad

Los objetivos marcados como **propuestos** requieren revisión. Sus criterios medibles y pruebas se acordarán antes de aprobar la especificación final.

| ID | Estado | Requisito |
|---|---|---|
| RC-01 | Propuesto | La interfaz será adaptable a pantallas móviles y de escritorio. Definir navegadores y tamaños objetivo. |
| RC-02 | Propuesto | Usar contraste legible y controles accesibles en catálogo y administración. Definir estándar y nivel objetivo de accesibilidad. |
| RC-03 | Propuesto | Proteger el área administrativa y verificar permisos en operaciones privadas. Credenciales, costos y datos de configuración no se expondrán en respuestas públicas. La recuperación de acceso administrativo es una tarea operativa manual (RT-05). |
| RC-04 | Propuesto | Validar el contenido y tipo real de los archivos y manejar errores de carga sin publicar medios inválidos ni exponer información sensible. Acordar formatos y límites técnicos. |
| RC-05 | Propuesto | Evitar cargar galerías completas y videos al listar productos. Priorizar una portada optimizada por producto y diferir medios fuera de pantalla. No se fija aún un tiempo de respuesta objetivo. |
| RC-06 | Pendiente | Acordar objetivos de rendimiento, disponibilidad, navegadores, accesibilidad, seguridad, copias de respaldo, privacidad y retención. |
| RC-07 | Confirmado | El acceso administrativo y el panel compartirán un layout propio, independiente del encabezado y el pie de página de la tienda. El panel administrativo tendrá un menú lateral izquierdo fijo de arriba abajo que se puede expandir y contraer mediante botones de solo ícono, con un nombre accesible para cada acción. Al abrirse, se desplazará desde el borde izquierdo hacia la derecha, salvo cuando el dispositivo pida movimiento reducido. Al contraerlo, cada sección conservará su icono navegable, nombre accesible e indicador de selección. En pantallas chicas, quedará contraído inicialmente y, al expandirse, se superpondrá al contenido. |
| RC-08 | Confirmado | Toda la interfaz, incluido el panel, estará disponible en español e inglés. Las rutas sin prefijo de idioma mostrarán español y /en mostrará inglés. Cambiar de idioma conservará la ruta, los filtros y el carrito. El contenido cargado por la tienda conservará su idioma y todos los importes estarán en BOB. |

## 7. Identidad gráfica

| ID | Estado | Requisito |
|---|---|---|
| RG-01 | Confirmado | La identidad visual debe usar el logo oficial de Magenis Store e inspirarse en sus colores. |
| RG-02 | Pendiente | No se dispone de una lectura verificable de la imagen del logo en el contexto de este documento. La paleta, la tipografía y la guía de uso del logo deberán validarse con el recurso visual legible antes de definir la interfaz. Quedan pendientes los nombres de color y los valores HEX. |
| RG-03 | Confirmado | El encabezado tendrá fondo transparente y permanecerá visible al desplazarse en móvil y escritorio. El pie de página incluirá enlaces a Facebook, WhatsApp y TikTok. El enlace a WhatsApp es independiente del flujo de cotizaciones. |
| RG-04 | Confirmado | La portada mostrará un carrusel de categorías con productos publicados. Ocupará una altura de pantalla, con el encabezado superpuesto, dos arcos laterales de categorías y una columna central más ancha con el título arriba y las tarjetas de producto en abanico al pie. Al pasar el cursor sobre un círculo o enfocarlo con el teclado, se mostrará un abanico de productos de esa categoría. Al pasar el cursor sobre una tarjeta del abanico o enfocarla con el teclado, la tarjeta se elevará suavemente y volverá a su posición al salir. Con movimiento reducido se resaltará mediante la sombra. Al cambiar de categoría, el abanico saliente se desvanecerá y el entrante aparecerá gradualmente. Con movimiento reducido, la sustitución será inmediata. La vista previa rotará en bucle. Una línea de progreso rodeará el círculo activo durante su turno y, al completarse, se mostrará la siguiente categoría. Al pausar la rotación se conservará el avance del anillo. Al activar el círculo con clic, toque o teclado, el catálogo aplicará el filtro de esa categoría y conservará la búsqueda. |
| RG-05 | Confirmado | En escritorio, los resultados mostrarán el buscador y los filtros en una columna izquierda de hasta el 20 % del ancho y una cuadrícula de al menos cuatro productos por fila a la derecha. Los controles permanecerán visibles al desplazarse por los productos. En móvil, el buscador y el botón de filtros permanecerán visibles. El panel de filtros estará contraído inicialmente y se cerrará al seleccionar una opción. El selector de categorías empezará en «Todos» y permitirá combinar la búsqueda y la categoría con el orden por precio público ascendente o descendente. El orden inicial será por nombre. |
| RG-06 | Confirmado | Cada tarjeta del listado incluirá un botón de solo icono para agregar una unidad al carrito, habilitado según la disponibilidad. En móvil, Catálogo, Mis pedidos y Carrito se presentarán como enlaces de solo icono con nombres accesibles. |

## 8. Criterios de aceptación de la versión 1

Los criterios describen resultados observables. Las decisiones pendientes relacionadas deben cerrarse antes de convertirlos en pruebas finales.

| ID | Estado | Criterio |
|---|---|---|
| CA-01 | Confirmado | Un visitante puede ver el catálogo público, buscar por nombre y filtrar por cualquiera de las categorías activas. Al crear una categoría en el panel y asignarle un producto publicado, el visitante puede seleccionarla y encontrar ese producto. |
| CA-02 | Confirmado | Las fichas muestran precio público en Bs y disponibilidad. El costo unitario está ausente del carrito y de todos los datos públicos. |
| CA-03 | Confirmado | Un administrador puede gestionar artículos independientes, su precio público, costo privado, disponibilidad y medios. Con archivos válidos, un video de 15 segundos se admite y uno de más de 15 segundos se rechaza. En la ficha pública se pueden ver las imágenes y reproducir los videos publicados. |
| CA-04 | Confirmado | Si una unidad cuesta Bs 100 y hay dos disponibles, agregarla desde su ficha y cambiar la cantidad a dos muestra Bs 200. Bajar la cantidad a una actualiza el total a Bs 100. Quitar el único artículo deja el carrito vacío e impide finalizar la compra. |
| CA-05 | Confirmado | Los medios originales se guardan en MinIO configurado mediante AWS S3 SDK y la vista de catálogo usa imágenes optimizadas sin cargar la galería completa ni videos por producto. |
| CA-06 | Pendiente | Completar criterios para formatos, límites y errores de archivos. |
| CA-07 | Pendiente | Aprobar la paleta y guía visual a partir del logo oficial legible. No aceptar colores inferidos sin validación. |
| CA-08 | Confirmado | Se pueden agregar productos Disponibles y En cotización. Un producto Vendido permanece visible con su etiqueta, pero no se puede agregar. Si pasa a Vendido mientras está en el carrito, se informa al visitante y el producto queda fuera de la compra y del total. Editar el carrito no cambia el estado. |
| CA-09 | Confirmado | Una cuenta de administrador con correo sin confirmar puede iniciar sesión con su correo y contraseña correctos, sin un paso de confirmación. Una contraseña incorrecta no permite acceder al panel. |
| CA-10 | Confirmado | Para publicar se necesitan nombre, al menos una foto, categoría habilitada, precio de venta y costo unitario de compra. Si falta cualquiera de los cinco datos, se rechaza la publicación. Con los cinco se puede publicar sin descripción ni video. Si no se indica stock al darlo de alta, empieza con 1 unidad. |
| CA-11 | Confirmado | Con 1 unidad disponible no se pueden incluir 2 en el carrito ni registrar una venta de 2. Sí se puede guardar una cotización manual por 2 y el stock sigue en 1. Registrar la venta de 1 deja el stock en 0 y el producto visible como Vendido si sigue activo. |
| CA-12 | Confirmado | Tras guardar una venta y una cotización a Bs 20 por unidad, el administrador puede cambiar el precio a Bs 25. Los dos registros anteriores conservan Bs 20. Una nueva venta al precio vigente queda a Bs 25. |
| CA-13 | Confirmado | Desactivar una publicación la quita del catálogo y impide agregarlo al carrito o comprarlo sin borrar sus cotizaciones ni ventas anteriores. |
| CA-14 | Confirmado | Un administrador crea Infantil una sola vez y la vincula a Ropa y Zapatos. Puede aplicar esa misma subcategoría a productos de ambas categorías y encontrarlos al filtrar por cada combinación. Un producto de Ropa también puede clasificarse en otra subcategoría aplicable, como Accesorios. |
| CA-15 | Confirmado | El administrador podrá filtrar Categorías por nombre y por si tienen subcategorías, y Subcategorías por nombre y por categoría asociada o uso general. Crear o editar en cualquiera de las dos secciones abre un modal. El selector de categorías del modal de subcategorías permite elegir varias y muestra las asociaciones existentes al editar. Cancelar cierra el formulario sin guardar. |
| CA-16 | Confirmado | El administrador puede colapsar y volver a desplegar el menú desde la izquierda sin perder la sección activa, mediante controles sin texto visible e identificados como «Abrir menú» y «Cerrar menú» para tecnologías de asistencia. En una pantalla chica, elegir una sección cierra el menú y muestra esa sección. |
| CA-17 | Confirmado | Cada tarjeta muestra una sola portada al inicio. Si tiene varias imágenes, al pasar el cursor se muestran más sin abandonar el catálogo. Los controles manuales funcionan sin hover. Al abrir el producto se muestra su página de detalle con una galería que se recorre manualmente. |
| CA-18 | Confirmado | Al abrir la ficha de un producto con coincidencias, se ven debajo sus productos relacionados, sin repetir el que se está viendo. Se priorizan subcategorías compartidas y se puede abrir la ficha de cada sugerencia. Si no hay coincidencias, no se muestra la sección. |
| CA-19 | Confirmado | Si queda un solo administrador habilitado, el sistema rechaza la baja de esa cuenta y esta conserva el acceso. |
| CA-20 | Confirmado | Si el precio cambió, el carrito muestra el total actualizado y exige aceptarlo antes de finalizar la compra. Esto también se cumple al recuperar el carrito guardado en el navegador. |
| CA-21 | Confirmado | El formulario muestra los campos «Número de celular», «Nombre» y «Contraseña». Si falta alguno, se impide el alta. Con los tres completos y un celular nuevo se crea una cuenta de cliente. Si luego introduce el mismo celular en un formato equivalente, el sistema le pide su contraseña existente. Con la correcta accede a la misma cuenta. Con una incorrecta no obtiene acceso ni puede reemplazar la contraseña mediante otro registro. |
| CA-22 | Confirmado | Una cotización a Bs 20 se convierte una sola vez conservando su precio, cantidades y cliente aunque el precio vigente sea Bs 25. Si cualquier línea supera las existencias, no se crea la venta ni se cambia el inventario de ninguna línea. La cotización puede convertirse completa cuando haya stock suficiente. |
| CA-23 | Confirmado | Anular una venta restituye todas las unidades una sola vez, sin eliminar la venta ni alterar sus importes originales. |
| CA-24 | Confirmado | Los ajustes requieren motivo. Un ajuste de salida que excede el stock se rechaza sin aplicar cambios. Una salida por la cantidad exacta deja el stock en cero y el producto Vendido. Una entrada posterior desde cero lo devuelve a Disponible. |
| CA-25 | Confirmado | Las cotizaciones y ventas manuales requieren un cliente y reutilizan su cuenta por celular normalizado. Si la primera venta se registró desde el panel con el alta del cliente, este puede ingresar con su celular y la contraseña que eligió y ver esa venta en su historial. |
| CA-26 | Confirmado | Con una blusa Disponible, otra En cotización y otra Vendida, todas publicadas en Ropa, se bloquea la baja lógica de Ropa hasta reclasificar las dos primeras. Después de la baja, la Vendida sigue visible con su clasificación histórica. La misma regla se cumple al dar de baja una subcategoría. |
| CA-27 | Confirmado | Se vende la última unidad de una blusa y se da de baja su categoría. Al anular esa venta, la blusa recupera una unidad, queda Disponible y despublicada, y la venta original se conserva como anulada con sus importes. Repetir la anulación deja el stock en una unidad. Se puede volver a publicar la blusa después de reclasificarla. Una entrada de inventario desde cero con clasificación deshabilitada también repone unidades y deja el producto despublicado. |
| CA-28 | Confirmado | Al recargar la página o cerrar y volver a abrir el mismo navegador, el carrito recupera los productos y las cantidades y comprueba la selección conforme a RF-27. Si el visitante lo vacía o se vacía automáticamente tras confirmarse el registro de una cotización, sigue vacío al volver a abrirlo. Si el registro falla, al volver a abrirlo se conserva la selección. |
| CA-29 | Confirmado | Un cliente finaliza su carrito con dos unidades a Bs 100. Ve la confirmación de recepción y el vendedor encuentra en el panel una cotización pendiente de aprobación por Bs 200 asociada a ese cliente. Las existencias se mantienen. Al pulsar «Aprobar», el vendedor registra en ese momento una venta por Bs 200 y se descuentan dos unidades. Reintentar la misma aprobación conserva una sola venta y un solo descuento. |
| CA-30 | Confirmado | Si se vende la última unidad mientras una cotización sigue pendiente, el panel impide aprobarla. La cotización permanece pendiente y conserva sus líneas y precios. Si la rechaza, el cliente ve el rechazo en su historial. |
| CA-31 | Confirmado | Con dos unidades físicas y tres cotizaciones pendientes de una unidad cada una, el vendedor puede aceptar dos. Un intento simultáneo de aceptar la tercera no puede comprometer la misma unidad dos veces. La tercera sigue pendiente hasta que el vendedor la rechace manualmente o vuelvan a existir unidades para aprobarla. |
| CA-32 | Confirmado | Un cliente se registra con su número de celular, nombre y contraseña y envía una cotización. Al confirmarse la recepción, su carrito queda vacío automáticamente. Al volver a ingresar con esas credenciales, encuentra la cotización con su importe y estado en «Mis pedidos». Al completarse la venta o rechazarse la cotización, el resultado aparece en ese mismo pedido. Una contraseña incorrecta impide el acceso. Otra cuenta solo puede consultar sus propios pedidos. |
| CA-33 | Confirmado | Con 45 publicaciones coincidentes, el catálogo muestra 20 productos al inicio, añade los siguientes 20 al desplazarse al final y termina con los cinco restantes. Cambiar la búsqueda, categoría u ordenamiento reinicia la lista desde el primer bloque. |
| CA-34 | Confirmado | Un navegador con dos pestañas suma un visitante. Las señales de presencia mantienen su actividad mientras alguna pestaña de la tienda esté visible y sale de Activos al pasar cinco minutos sin señal. El panel y su API requieren permisos de administrador. |
| CA-35 | Confirmado | Abrir catálogo, una ficha y carrito en una pestaña registra ese recorrido. Recargar la ficha añade una apertura y conserva el visitante único. El scroll, las galerías y la actividad periódica conservan los conteos de aperturas. Una pestaña distinta o una pausa de 30 minutos inicia otro recorrido. |
| CA-36 | Confirmado | En Productos, la columna Fotos muestra una cuadrícula compacta de dos por dos, separada del nombre. Se ven hasta tres miniaturas en orden de portada y galería. Solo cuando hay más de tres fotos aparece un signo «+» en la cuarta posición. Al pulsar la cuadrícula se abre el detalle con todas las fotos, incluso si el producto está oculto. |

### Lotes, gastos y reportes internos

- Un lote se registra con fecha de compra y precio total en Bs. Vincular productos suma las unidades recibidas al inventario. Desvincular revierte la entrada de las unidades restantes y conserva los movimientos anteriores. Los cambios de contenido recalculan el costo promedio del lote y su margen histórico.
- Caja y las cotizaciones aprobadas registran de qué lotes o existencias Sin lote salen las unidades. El administrador elige la distribución cuando hay más de una posible. Una anulación repone unidades en sus orígenes. El inventario anterior conserva su cantidad como Sin lote.
- Los gastos registran fecha, concepto e importe. Pueden ser generales o estar asociados a un lote. El reporte por fechas de Bolivia muestra ventas netas, inversión por fecha de compra, costo de lo vendido, gastos, saldo y ganancia tras gastos. Señala los ingresos cuyo costo se desconoce.
- En cada lote, la recuperación acumulada usa las ventas netas atribuidas a sus unidades y se compara con el precio total más los gastos asociados. Los costos y reportes son privados del panel de administración.

## 9. Exclusiones y fase futura

Fuera de la versión 1: procesamiento de pagos en línea, reservas, coordinación automática de entregas, contabilidad fiscal y recuperación de contraseña automatizada.

## 10. Decisiones pendientes

| ID | Decisión necesaria | Motivo |
|---|---|---|
| RP-03 | Decidir si las fichas Vendido ofrecerán un contacto exclusivamente informativo en una ampliación futura. | En esta etapa, las fichas Vendido impiden agregar el producto al carrito. Un eventual canal informativo queda por definir. |
| RP-09 | Definir formatos admitidos, límites técnicos de archivos y controles operativos de carga. | La ausencia de cuota de negocio no elimina los límites técnicos ni la necesidad de validar los archivos. |
| RP-10 | Acordar paleta, tipografía y reglas de uso del logo oficial. | La imagen no fue legible para extraer colores verificables. |
| RP-11 | Acordar objetivos medibles de rendimiento, disponibilidad, navegadores, accesibilidad, seguridad, respaldos y privacidad/retención. | Cerrar los requisitos propuestos de calidad. |
| RP-12 | Definir parámetros de despliegue y verificar el MinIO existente. | Confirmar capacidad y configuración sin asumir infraestructura no verificada. |
