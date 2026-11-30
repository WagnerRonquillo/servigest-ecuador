const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const usuarioRepository = require('../repositories/usuario.repository');

const DUMMY_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function formatDateTimeForMySQL(dateObj) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())} ` +
    `${pad(dateObj.getHours())}:${pad(dateObj.getMinutes())}:${pad(dateObj.getSeconds())}`
  );
}

async function login(email, password) {
  if (!process.env.JWT_SECRET) {
    throw createHttpError(500, 'Error de configuracion: JWT_SECRET no definido.');
  }

  const normalizedEmail = String(email || '').trim().toLowerCase();
  const user = await usuarioRepository.findByEmailWithProfile(normalizedEmail);

  const hashToCompare = user && user.password_hash ? user.password_hash : DUMMY_HASH;
  const passwordValid = await bcrypt.compare(String(password || ''), hashToCompare);

  if (!user || !user.activo || !passwordValid) {
    throw createHttpError(401, 'Credenciales invalidas o usuario inactivo.');
  }

  const rolNormalizado = String(user.rol || '').toLowerCase();
  const idCliente = user.id_cliente || null;
  const idTecnico = user.id_tecnico || null;

  const payload = {
    id_usuario: user.id_usuario,
    rol: rolNormalizado,
    id_cliente: idCliente,
    id_tecnico: idTecnico,
  };

  const token = jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  });

  return {
    token,
    usuario: {
      id_usuario: user.id_usuario,
      nombre_completo: user.nombre_completo,
      email: user.email,
      rol: rolNormalizado,
      id_cliente: idCliente,
      id_tecnico: idTecnico,
    },
  };
}

async function logout(rawToken, decodedUser) {
  if (!rawToken || !decodedUser?.id_usuario) {
    throw createHttpError(401, 'Token de sesion no valido.');
  }

  const tokenHash = sha256(rawToken);
  const expDate = decodedUser.exp ? new Date(decodedUser.exp * 1000) : new Date(Date.now() + 8 * 3600 * 1000);
  const expiraEn = formatDateTimeForMySQL(expDate);

  await pool.execute(
    `INSERT IGNORE INTO tokens_revocados (token_hash, id_usuario, expira_en)
     VALUES (?, ?, ?)`,
    [tokenHash, decodedUser.id_usuario, expiraEn]
  );

  await pool.execute('DELETE FROM tokens_revocados WHERE expira_en < NOW()');

  return { message: 'Sesion cerrada correctamente.' };
}

async function solicitarRecuperacionPassword(email) {
  const genericResponse = {
    message: 'Si el correo electronico esta registrado y activo, se ha generado una solicitud de recuperacion.',
  };

  const user = await usuarioRepository.findByEmailWithProfile(email);
  if (!user || !user.activo) {
    return genericResponse;
  }

  const plainToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256(plainToken);
  const expiraEn = formatDateTimeForMySQL(new Date(Date.now() + 15 * 60 * 1000));

  await pool.execute(
    `INSERT INTO recuperacion_password (id_usuario, token_hash, expira_en, usado)
     VALUES (?, ?, ?, 0)`,
    [user.id_usuario, tokenHash, expiraEn]
  );

  if (process.env.NODE_ENV !== 'production') {
    return {
      ...genericResponse,
      reset_token: plainToken,
      expira_en: expiraEn,
    };
  }

  return genericResponse;
}

async function restablecerPassword(plainToken, nuevaPassword) {
  const tokenHash = sha256(plainToken);
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [rows] = await conn.execute(
      `SELECT id_recuperacion, id_usuario, expira_en, usado
       FROM recuperacion_password
       WHERE token_hash = ?
       FOR UPDATE`,
      [tokenHash]
    );

    const registro = rows[0];
    if (!registro || registro.usado === 1 || new Date(registro.expira_en) <= new Date()) {
      throw createHttpError(400, 'El token de recuperacion es invalido o ha expirado.');
    }

    const passwordHash = await bcrypt.hash(nuevaPassword, 10);

    await conn.execute(
      `UPDATE usuarios
       SET password_hash = ?
       WHERE id_usuario = ? AND activo = 1`,
      [passwordHash, registro.id_usuario]
    );

    await conn.execute(
      `UPDATE recuperacion_password
       SET usado = 1
       WHERE id_recuperacion = ?`,
      [registro.id_recuperacion]
    );

    await conn.commit();
    return { message: 'Contrasena restablecida correctamente.' };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  login,
  logout,
  solicitarRecuperacionPassword,
  restablecerPassword,
};