const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

async function verificarToken(req, res, next) {
  if (!process.env.JWT_SECRET) {
    return res.status(500).json({ message: 'Error de configuracion: JWT_SECRET no definido.' });
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Token de autenticacion requerido.' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ message: 'Token de autenticacion vacio.' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ message: 'Token invalido o expirado.' });
  }

  try {
    const tokenHash = sha256(token);
    const [revokedRows] = await pool.execute(
      'SELECT 1 FROM tokens_revocados WHERE token_hash = ? AND expira_en > NOW() LIMIT 1',
      [tokenHash]
    );

    if (revokedRows.length > 0) {
      return res.status(401).json({ message: 'La sesion ha sido cerrada. Inicie sesion nuevamente.' });
    }

    const [userRows] = await pool.execute(
      'SELECT activo FROM usuarios WHERE id_usuario = ? LIMIT 1',
      [decoded.id_usuario]
    );

    if (!userRows[0] || !userRows[0].activo) {
      return res.status(401).json({ message: 'Usuario inactivo o inexistente.' });
    }

    req.user = {
      ...decoded,
      rol: decoded?.rol ? String(decoded.rol).toLowerCase() : decoded?.rol,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

function autorizarRoles(...rolesPermitidos) {
  const permitidosNormalizados = rolesPermitidos.map((r) => String(r).toLowerCase());

  return (req, res, next) => {
    const rolUsuario = req.user?.rol ? String(req.user.rol).toLowerCase() : null;
    if (!req.user || !rolUsuario || !permitidosNormalizados.includes(rolUsuario)) {
      return res.status(403).json({ message: 'No tiene permisos para esta accion.' });
    }
    return next();
  };
}

module.exports = { verificarToken, autorizarRoles };