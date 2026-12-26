import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function signToken(payload) {
  return jwt.sign(payload, env.jwt.secret, {
    expiresIn: env.jwt.expire,
  });
}

export function verifyToken(token) {
  return jwt.verify(token, env.jwt.secret);
}

export function getCookieOptions() {
  const maxAgeMs = env.jwt.cookieExpireDays * 24 * 60 * 60 * 1000;
  return {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? 'none' : 'lax',
    maxAge: maxAgeMs,
    path: '/',
  };
}

export function sendAuthCookie(res, token) {
  res.cookie('token', token, getCookieOptions());
}

export function clearAuthCookie(res) {
  res.clearCookie('token', {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? 'none' : 'lax',
    path: '/',
  });
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safeUser } = user;
  return safeUser;
}
