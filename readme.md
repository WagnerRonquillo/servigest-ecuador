# ServiGest Ecuador — Plataforma Full Stack de Gestión de Solicitudes

Plataforma web desacoplada para registrar, asignar, dar seguimiento, notificar en tiempo real y auditar solicitudes de soporte técnico corporativo bajo acuerdos de nivel de servicio (SLA).

## Arquitectura y Stack Tecnológico

* **Backend (`servigest-backend`):** Node.js, Express, `mysql2/promise`, JWT con revocación en *logout*, control de acceso por roles (RBAC), Socket.IO y documentación interactiva OpenAPI/Swagger en `/api/docs`.
* **Frontend (`servigest-frontend`):** React 18, Vite, React Router, React Hook Form + Zod, Axios con interceptores y Socket.IO Client.
* **Base de Datos:** MySQL 8.0+ (`servigest_db`) con transacciones ACID, cálculo de plazos SLA (`parametros_sla`) y bitácora histórica (`historial_solicitudes`).

## Estructura del Repositorio

```text
servigest_ecuador_proyecto/
├── database/             # Script SQL (servigest_db.sql): esquema y datos semilla
├── docs/                 # Entregables y manuales en formato .docx
├── servigest-backend/    # API REST + WebSocket (Node.js / Express)
├── servigest-frontend/   # Aplicación web (React + Vite)
├── VideoDemostracion/    # Video de demostración del proyecto
└── readme.md
```

## Características Principales

* **Autenticación y Roles:** Inicio de sesión con JWT, cierre de sesión con invalidación de token (`POST /api/auth/logout`) y vistas/permisos diferenciados para `administrador`, `coordinador`, `tecnico` y `cliente`.
* **Registro y Catálogos Dinámicos:** Creación de solicitudes (`POST /api/solicitudes`) con cálculo automático de `fecha_limite_sla` y carga dinámica de categorías (`/api/catalogos/categorias`) y clientes (`/api/catalogos/clientes` para roles operativos en `NuevaSolicitudPage.jsx`).
* **Asignación y Reglas de Negocio:** Validación de especialidad técnica, disponibilidad y capacidad máxima de carga, documentación obligatoria al cerrar o reabrir y trazabilidad inalterable.
* **Tiempo Real y Dashboard:** Alertas instantáneas mediante Socket.IO (`NotificacionesBell.jsx`) y panel de indicadores SLA y carga técnica (`DashboardPage.jsx`).

## Pasos Rápidos para Ejecutar Localmente

1. **Base de datos:** Ejecuta `database/servigest_db.sql` en MySQL / MySQL Workbench para crear `servigest_db`, tablas y datos semilla.
   > ### ¡ATENCIÓN! ESTE SCRIPT BORRA LA BASE DE DATOS EXISTENTE
   > El archivo `servigest_db.sql` comienza con:
   > ```sql
   > DROP DATABASE IF EXISTS servigest_db;
   > ```
   > Si ya tienes una base llamada `servigest_db`, **se eliminará por completo (tablas y datos) y se volverá a crear desde cero.**
   >
   > **Si tienes información que quieras conservar, haz un respaldo ANTES de ejecutar el script.**
2. **Backend:**
   ```bash
   cd servigest-backend
   npm install
   cp .env.example .env      # En Windows (CMD): copy .env.example .env
   # Edita .env con tus valores (ver variables abajo)
   npm run dev
   ```
   * Variables de entorno (`.env`):
     * `PORT`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET`, `JWT_EXPIRES_IN` (duración del token, por defecto `8h`) y `FRONTEND_URL`.
     * `API_BASE_URL` (opcional, no viene en `.env.example`): URL base que muestra Swagger; si no se define, usa `http://localhost:<PORT>`.
   > ### Genera tu propia clave segura para `JWT_SECRET`
   > Antes de iniciar el backend, debe generar una clave y pegarla en `JWT_SECRET` dentro de su archivo `.env`. Ejecute en la terminal:
   > ```bash
   > node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
   > ```
   > **Copie el resultado completo y úselo como valor de `JWT_SECRET`.** No comparta ni suba esta clave al repositorio.
   * API / Healthcheck: `http://localhost:3000/api/health`
   * Swagger UI: `http://localhost:3000/api/docs`
   * Pruebas automatizadas: `npm test`
     > **Nota:** `npm test` incluye pruebas de integración (`tests/solicitudes.integration.test.js`) que se conectan a la base de datos real y ejecutan consultas y borrados sobre ella. Requieren **MySQL en ejecución, `.env` configurado y el script `servigest_db.sql` ya cargado** (datos semilla incluidos). Sin eso, esas pruebas fallarán.
3. **Frontend:**
   ```bash
   cd servigest-frontend
   npm install
   cp .env.example .env      # En Windows (CMD): copy .env.example .env
   # Configura .env (VITE_API_URL, VITE_SOCKET_URL)
   npm run dev
   ```
   * Portal Web: `http://localhost:5173`

## Credenciales de Prueba

> Estas credenciales son **solo para desarrollo y demostración**. No deben usarse en un entorno de producción.

* **Administrador:** `admin@servigest.ec` / `123456`
* **Coordinador:** `coordinador@servigest.ec` / `123456`
* **Técnico:** `tecnico1@servigest.ec` / `123456`
* **Cliente:** `cliente1@empresa.ec` / `123456`

## Documentación del Proyecto

Los entregables y manuales se encuentran en la carpeta `docs/`, y la demostración en `VideoDemostracion/`:

* `docs/Entregable_01_Repositorio_ServiGest.docx`
* `docs/Manual_Tecnico_ServiGest.docx`
* `docs/Manual_Usuario_ServiGest.docx`
* `docs/Informe_Pruebas_Calidad_ServiGest.docx`
* `docs/Diagramas_Arquitectura_y_ER.docx`
* `VideoDemostracion/` (video de demostración)
