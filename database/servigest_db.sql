DROP DATABASE IF EXISTS servigest_db;
CREATE DATABASE servigest_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE servigest_db;

CREATE TABLE roles (
    id_rol INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(30) NOT NULL UNIQUE,
    descripcion VARCHAR(150) NULL
) ENGINE=InnoDB;

CREATE TABLE usuarios (
    id_usuario INT AUTO_INCREMENT PRIMARY KEY,
    id_rol INT NOT NULL,
    nombre_completo VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    activo TINYINT(1) NOT NULL DEFAULT 1,
    creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_usuarios_rol FOREIGN KEY (id_rol) REFERENCES roles(id_rol)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE clientes (
    id_cliente INT AUTO_INCREMENT PRIMARY KEY,
    id_usuario INT NOT NULL UNIQUE,
    razon_social VARCHAR(120) NOT NULL,
    ruc_cedula VARCHAR(20) NOT NULL UNIQUE,
    telefono VARCHAR(20) NULL,
    direccion_principal VARCHAR(200) NULL,
    activo TINYINT(1) NOT NULL DEFAULT 1,
    CONSTRAINT fk_clientes_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE tecnicos (
    id_tecnico INT AUTO_INCREMENT PRIMARY KEY,
    id_usuario INT NOT NULL UNIQUE,
    codigo_empleado VARCHAR(20) NOT NULL UNIQUE,
    telefono VARCHAR(20) NULL,
    disponible TINYINT(1) NOT NULL DEFAULT 1,
    capacidad_maxima INT NOT NULL DEFAULT 5,
    activo TINYINT(1) NOT NULL DEFAULT 1,
    CONSTRAINT chk_tecnicos_capacidad CHECK (capacidad_maxima > 0),
    CONSTRAINT fk_tecnicos_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE especialidades (
    id_especialidad INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(80) NOT NULL UNIQUE,
    descripcion VARCHAR(200) NULL,
    activo TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB;

CREATE TABLE tecnico_especialidades (
    id_tecnico INT NOT NULL,
    id_especialidad INT NOT NULL,
    PRIMARY KEY (id_tecnico, id_especialidad),
    CONSTRAINT fk_tecesp_tecnico FOREIGN KEY (id_tecnico) REFERENCES tecnicos(id_tecnico)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_tecesp_especialidad FOREIGN KEY (id_especialidad) REFERENCES especialidades(id_especialidad)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE categorias_servicio (
    id_categoria INT AUTO_INCREMENT PRIMARY KEY,
    id_especialidad_requerida INT NOT NULL,
    nombre VARCHAR(80) NOT NULL UNIQUE,
    descripcion VARCHAR(200) NULL,
    activo TINYINT(1) NOT NULL DEFAULT 1,
    CONSTRAINT fk_categorias_especialidad FOREIGN KEY (id_especialidad_requerida) REFERENCES especialidades(id_especialidad)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE parametros_sla (
    id_parametro INT AUTO_INCREMENT PRIMARY KEY,
    prioridad ENUM('baja', 'media', 'alta', 'critica') NOT NULL UNIQUE,
    horas_plazo_atencion INT NOT NULL,
    horas_alerta_vencimiento INT NOT NULL,
    CONSTRAINT chk_sla_horas CHECK (horas_plazo_atencion > 0 AND horas_alerta_vencimiento > 0)
) ENGINE=InnoDB;

CREATE TABLE estados_solicitud (
    id_estado INT AUTO_INCREMENT PRIMARY KEY,
    codigo VARCHAR(30) NOT NULL UNIQUE,
    nombre VARCHAR(50) NOT NULL,
    es_final TINYINT(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB;

CREATE TABLE solicitudes (
    id_solicitud INT AUTO_INCREMENT PRIMARY KEY,
    codigo_ticket VARCHAR(20) NOT NULL UNIQUE,
    id_cliente INT NOT NULL,
    id_categoria INT NOT NULL,
    id_estado_actual INT NOT NULL,
    id_tecnico_actual INT NULL,
    prioridad ENUM('baja', 'media', 'alta', 'critica') NOT NULL DEFAULT 'media',
    descripcion TEXT NOT NULL,
    sede VARCHAR(120) NOT NULL,
    equipo_afectado VARCHAR(120) NOT NULL,
    adjunto_url VARCHAR(255) NULL,
    resolucion_documentada TEXT NULL,
    fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_limite_sla DATETIME NOT NULL,
    fecha_resolucion DATETIME NULL,
    fecha_cierre DATETIME NULL,
    CONSTRAINT fk_solicitudes_cliente FOREIGN KEY (id_cliente) REFERENCES clientes(id_cliente)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_solicitudes_categoria FOREIGN KEY (id_categoria) REFERENCES categorias_servicio(id_categoria)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_solicitudes_estado FOREIGN KEY (id_estado_actual) REFERENCES estados_solicitud(id_estado)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_solicitudes_tecnico FOREIGN KEY (id_tecnico_actual) REFERENCES tecnicos(id_tecnico)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE asignaciones (
    id_asignacion INT AUTO_INCREMENT PRIMARY KEY,
    id_solicitud INT NOT NULL,
    id_tecnico INT NOT NULL,
    id_asignado_por INT NOT NULL,
    motivo_reasignacion VARCHAR(255) NULL,
    activa TINYINT(1) NOT NULL DEFAULT 1,
    fecha_asignacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_asignaciones_solicitud FOREIGN KEY (id_solicitud) REFERENCES solicitudes(id_solicitud)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_asignaciones_tecnico FOREIGN KEY (id_tecnico) REFERENCES tecnicos(id_tecnico)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_asignaciones_usuario FOREIGN KEY (id_asignado_por) REFERENCES usuarios(id_usuario)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE historial_solicitudes (
    id_historial INT AUTO_INCREMENT PRIMARY KEY,
    id_solicitud INT NOT NULL,
    id_usuario_responsable INT NOT NULL,
    id_estado_anterior INT NULL,
    id_estado_nuevo INT NOT NULL,
    observacion TEXT NOT NULL,
    fecha_cambio DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_historial_solicitud FOREIGN KEY (id_solicitud) REFERENCES solicitudes(id_solicitud)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_historial_usuario FOREIGN KEY (id_usuario_responsable) REFERENCES usuarios(id_usuario)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_historial_estado_ant FOREIGN KEY (id_estado_anterior) REFERENCES estados_solicitud(id_estado)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_historial_estado_nvo FOREIGN KEY (id_estado_nuevo) REFERENCES estados_solicitud(id_estado)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE notificaciones (
    id_notificacion INT AUTO_INCREMENT PRIMARY KEY,
    id_usuario_destino INT NOT NULL,
    id_solicitud INT NULL,
    tipo_evento VARCHAR(40) NOT NULL,
    mensaje VARCHAR(255) NOT NULL,
    leida TINYINT(1) NOT NULL DEFAULT 0,
    fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notificaciones_usuario FOREIGN KEY (id_usuario_destino) REFERENCES usuarios(id_usuario)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_notificaciones_solicitud FOREIGN KEY (id_solicitud) REFERENCES solicitudes(id_solicitud)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE tokens_revocados (
    id_token INT AUTO_INCREMENT PRIMARY KEY,
    token_hash VARCHAR(255) NOT NULL,
    expira_en DATETIME NOT NULL,
    creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_tokens_hash (token_hash),
    INDEX idx_tokens_expira (expira_en)
) ENGINE=InnoDB;

CREATE INDEX idx_solicitudes_estado ON solicitudes(id_estado_actual);
CREATE INDEX idx_solicitudes_cliente ON solicitudes(id_cliente);
CREATE INDEX idx_solicitudes_tecnico ON solicitudes(id_tecnico_actual);
CREATE INDEX idx_solicitudes_prioridad ON solicitudes(prioridad);
CREATE INDEX idx_solicitudes_fechas ON solicitudes(fecha_creacion, fecha_limite_sla);
CREATE INDEX idx_asignaciones_solicitud_activa ON asignaciones(id_solicitud, activa);
CREATE INDEX idx_historial_solicitud ON historial_solicitudes(id_solicitud, fecha_cambio);
CREATE INDEX idx_notificaciones_destino_leida ON notificaciones(id_usuario_destino, leida);

-- SEED DATA (Contrasena para todos: 123456)
INSERT INTO roles (id_rol, nombre, descripcion) VALUES
(1, 'administrador', 'Control total de catalogos, usuarios, parametros SLA y auditoria'),
(2, 'coordinador', 'Aprobacion, asignacion y reasignacion de solicitudes y supervision operativa'),
(3, 'tecnico', 'Ejecucion de servicios asignados y actualizacion de estado tecnico'),
(4, 'cliente', 'Registro y seguimiento de sus propias solicitudes de servicio');

INSERT INTO usuarios (id_usuario, id_rol, nombre_completo, email, password_hash, activo) VALUES
(1, 1, 'Wagner Ronquillo', 'admin@servigest.ec', '$2a$10$orE1EuGycA1emrskbFlItuCmXrxR9en8ULw/Bf5SSJgedXjQNmPd6', 1),
(2, 2, 'Newton Toledo', 'coordinador@servigest.ec', '$2a$10$orE1EuGycA1emrskbFlItuCmXrxR9en8ULw/Bf5SSJgedXjQNmPd6', 1),
(3, 3, 'Ronald Zambrano', 'tecnico1@servigest.ec', '$2a$10$orE1EuGycA1emrskbFlItuCmXrxR9en8ULw/Bf5SSJgedXjQNmPd6', 1),
(4, 3, 'Royer Montalvan', 'tecnico2@servigest.ec', '$2a$10$orE1EuGycA1emrskbFlItuCmXrxR9en8ULw/Bf5SSJgedXjQNmPd6', 1),
(5, 4, 'IMPORDISPAC Cia. Ltda.', 'cliente1@empresa.ec', '$2a$10$orE1EuGycA1emrskbFlItuCmXrxR9en8ULw/Bf5SSJgedXjQNmPd6', 1),
(6, 4, 'Clinica Kennedy', 'cliente2@comercial.ec', '$2a$10$orE1EuGycA1emrskbFlItuCmXrxR9en8ULw/Bf5SSJgedXjQNmPd6', 1);

INSERT INTO clientes (id_cliente, id_usuario, razon_social, ruc_cedula, telefono, direccion_principal) VALUES
(1, 5, 'IMPORDISPAC Cia. Ltda.', '0991234567001', '04-2551020', 'Av. Francisco de Orellana, Edif. Centrum, Guayaquil'),
(2, 6, 'Clinica Kennedy', '0998765432001', '04-2883344', 'Av. Carlos Julio Arosemena Km 2.5, Guayaquil');

INSERT INTO tecnicos (id_tecnico, id_usuario, codigo_empleado, telefono, disponible, capacidad_maxima) VALUES
(1, 3, 'TEC-001', '0991112233', 1, 5),
(2, 4, 'TEC-002', '0994445566', 1, 4);

INSERT INTO especialidades (id_especialidad, nombre, descripcion) VALUES
(1, 'Redes y Conectividad', 'Cableado estructurado, switches, routers, enlaces y Wi-Fi empresarial'),
(2, 'Climatizacion HVAC', 'Mantenimiento preventivo y correctivo de aires acondicionados centrales y split'),
(3, 'Soporte Hardware y Servidores', 'Diagnostico de estaciones de trabajo, UPS y servidores locales');

INSERT INTO tecnico_especialidades (id_tecnico, id_especialidad) VALUES
(1, 1),
(1, 3),
(2, 2);

INSERT INTO categorias_servicio (id_categoria, id_especialidad_requerida, nombre, descripcion) VALUES
(1, 1, 'Falla de Red / Internet Corporativo', 'Caida de enlaces, configuracion de VLAN o puntos de red'),
(2, 2, 'Mantenimiento de Aire Acondicionado', 'Fugas, limpieza de filtros, fallas de compresor o termostato'),
(3, 3, 'Reparacion de Servidor / UPS', 'Fallas electricas de respaldo o hardware critico');

INSERT INTO parametros_sla (prioridad, horas_plazo_atencion, horas_alerta_vencimiento) VALUES
('critica', 4, 1),
('alta', 12, 3),
('media', 24, 6),
('baja', 48, 12);

INSERT INTO estados_solicitud (id_estado, codigo, nombre, es_final) VALUES
(1, 'registrada', 'Registrada', 0),
(2, 'aprobada', 'Aprobada', 0),
(3, 'asignada', 'Asignada', 0),
(4, 'en_proceso', 'En Proceso', 0),
(5, 'pendiente_informacion', 'Pendiente de Informacion', 0),
(6, 'resuelta', 'Resuelta', 0),
(7, 'cerrada', 'Cerrada', 1),
(8, 'cancelada', 'Cancelada', 1);

INSERT INTO solicitudes (
    id_solicitud, codigo_ticket, id_cliente, id_categoria, id_estado_actual,
    id_tecnico_actual, prioridad, descripcion, sede, equipo_afectado,
    resolucion_documentada, fecha_creacion, fecha_limite_sla, fecha_resolucion, fecha_cierre
) VALUES
(
    1, 'SRG-2026-0001', 1, 1, 7, 1, 'alta',
    'Perdida intermitente de conectividad en el piso 4 del area financiera.',
    'Matriz Norte - Orellana', 'Switch Cisco Catalyst 2960 - Rack B',
    'Se reemplazo patch cord danado en puerto 14 y se reconfiguro el enlace troncal. Pruebas de ping estables al 100%.',
    '2026-11-20 08:30:00', '2026-11-20 20:30:00', '2026-11-20 14:15:00', '2026-11-20 16:00:00'
),
(
    2, 'SRG-2026-0002', 2, 2, 4, 2, 'critica',
    'Equipo de climatizacion del area de servidores no enfria y sube temperatura.',
    'Sede Principal - Carlos Julio Arosemena', 'Aire Precision Liebert 5 TR',
    NULL,
    '2026-11-26 09:00:00', '2026-11-26 13:00:00', NULL, NULL
),
(
    3, 'SRG-2026-0003', 1, 3, 1, NULL, 'media',
    'UPS del cuarto de comunicaciones emite alarma sonora constante.',
    'Sucursal Sur - Av. 25 de Julio', 'UPS APC Smart-UPS 3000VA',
    NULL,
    '2026-11-26 11:30:00', '2026-11-27 11:30:00', NULL, NULL
);

INSERT INTO asignaciones (id_asignacion, id_solicitud, id_tecnico, id_asignado_por, motivo_reasignacion, activa, fecha_asignacion) VALUES
(1, 1, 1, 2, NULL, 1, '2026-11-20 09:00:00'),
(2, 2, 2, 2, NULL, 1, '2026-11-26 09:15:00');

INSERT INTO historial_solicitudes (id_solicitud, id_usuario_responsable, id_estado_anterior, id_estado_nuevo, observacion, fecha_cambio) VALUES
(1, 5, NULL, 1, 'Solicitud registrada por el cliente desde el portal web.', '2026-11-20 08:30:00'),
(1, 2, 1, 2, 'Solicitud validada y aprobada por coordinacion.', '2026-11-20 08:45:00'),
(1, 2, 2, 3, 'Asignada al tecnico Ronald Zambrano por especialidad en Redes.', '2026-11-20 09:00:00'),
(1, 3, 3, 4, 'Tecnico en sitio iniciando diagnostico de puerto en rack.', '2026-11-20 10:30:00'),
(1, 3, 4, 6, 'Se reemplazo patch cord danado en puerto 14 y se reconfiguro el enlace troncal.', '2026-11-20 14:15:00'),
(1, 2, 6, 7, 'Cierre conforme tras verificacion de resolucion documentada.', '2026-11-20 16:00:00'),
(2, 6, NULL, 1, 'Solicitud critica registrada por alta temperatura en sala.', '2026-11-26 09:00:00'),
(2, 2, 1, 3, 'Aprobada y asignada de urgencia al tecnico Royer Montalvan (Climatizacion).', '2026-11-26 09:15:00'),
(2, 4, 3, 4, 'Revision de presion de gas refrigerante y tarjeta de control en curso.', '2026-11-26 09:45:00'),
(3, 5, NULL, 1, 'Solicitud registrada pendiente de aprobacion.', '2026-11-26 11:30:00');

INSERT INTO notificaciones (id_usuario_destino, id_solicitud, tipo_evento, mensaje, leida, fecha_creacion) VALUES
(2, 3, 'registro', 'Nueva solicitud SRG-2026-0003 registrada por IMPORDISPAC Cia. Ltda.', 0, '2026-11-26 11:30:00'),
(4, 2, 'asignacion', 'Se te ha asignado la solicitud critica SRG-2026-0002.', 1, '2026-11-26 09:15:00'),
(5, 1, 'cierre', 'Tu solicitud SRG-2026-0001 ha sido resuelta y cerrada.', 1, '2026-11-20 16:00:00');