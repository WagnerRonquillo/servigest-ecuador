# ServiGest Ecuador — Plataforma Full Stack de Gestión de Solicitudes

Plataforma web desacoplada para registrar, asignar, dar seguimiento, notificar en tiempo real y auditar solicitudes de soporte técnico corporativo bajo acuerdos de nivel de servicio (SLA).

## Arquitectura y Stack Tecnológico

* **Backend (`servigest-backend`):** Node.js, Express, `mysql2/promise`, JWT con revocación en *logout*, control de acceso por roles (RBAC), Socket.IO y documentación interactiva OpenAPI/Swagger en `/api/docs`.
* **Frontend (`servigest-frontend`):** React 18, Vite, React Router, React Hook Form + Zod, Axios con interceptores y Socket.IO Client.
* **Base de Datos:** MySQL 8.0+ (`servigest_db`) con transacciones ACID, cálculo de plazos SLA (`parametros_sla`) y bitácora histórica (`historial_solicitudes`).

## Características Principales

* **Autenticación y Roles:** Inicio de sesión con JWT, cierre de sesión con invalidación de token (`POST /api/auth/logout`) y vistas/permisos diferenciados para `administrador`, `coordinador`, `tecnico` y `cliente`.
* **Registro y Catálogos Dinámicos:** Creación de solicitudes (`POST /api/solicitudes`) con cálculo automático de `fecha_limite_sla` y carga dinámica de categorías (`/api/catalogos/categorias`) y clientes (`/api/catalogos/clientes` para roles operativos en `NuevaSolicitudPage.jsx`).
* **Asignación y Reglas de Negocio:** Validación de especialidad técnica, disponibilidad y capacidad máxima de carga, documentación obligatoria al cerrar o reabrir y trazabilidad inalterable.
* **Tiempo Real y Dashboard:** Alertas instantáneas mediante Socket.IO (`NotificacionesBell.jsx`) y panel de indicadores SLA y carga técnica (`DashboardPage.jsx`).

## Pasos Rápidos para Ejecutar Localmente

1. **Base de datos:** Ejecuta `database/servigest_db.sql` en MySQL / MySQL Workbench para crear `servigest_db`, tablas y datos semilla.
2. **Backend:**
   ```bash
   cd servigest-backend
   npm install
   # Configura .env (PORT, API_BASE_URL, DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, JWT_SECRET, FRONTEND_URL)
   npm run dev
   ```
   * Para generar una clave segura para JWT_SECRET, debe de ejecutar: node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
   * API / Healthcheck: `http://localhost:3000/api/health`
   * Swagger UI: `http://localhost:3000/api/docs`
   * Pruebas automatizadas: `npm test`
3. **Frontend:**
   ```bash
   cd servigest-frontend
   npm install
   # Configura .env (VITE_API_URL, VITE_SOCKET_URL)
   npm run dev
   ```
   * Portal Web: `http://localhost:5173`

## Credenciales de Prueba

* **Administrador:** `admin@servigest.ec` / `123456`
* **Coordinador:** `coordinador@servigest.ec` / `123456`
* **Técnico:** `tecnico1@servigest.ec` / `123456`
* **Cliente:** `cliente1@empresa.ec` / `123456`

## Documentación del Proyecto

Los entregables, manuales y demostración del proyecto se encuentran en el repositorio (Entregable_01_Repositorio_ServiGest.docx, Manual_Tecnico_ServiGest.docx, Manual_Usuario_ServiGest.docx, Informe_Pruebas_Calidad_ServiGest.docx y la carpeta VideoDemostracion/).