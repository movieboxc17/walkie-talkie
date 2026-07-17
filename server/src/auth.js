import { createRemoteJWKSet, jwtVerify } from 'jose';
import { query } from './db.js';

let jwks = null;

function getJwks() {
  const issuer = process.env.KEYCLOAK_ISSUER;
  if (!issuer || issuer.includes('CHANGE_ME')) {
    throw new Error(
      'KEYCLOAK_ISSUER is not configured. Set it (and KEYCLOAK_CLIENT_ID) in server/.env'
    );
  }
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`${issuer}/protocol/openid-connect/certs`));
  }
  return jwks;
}

export async function verifyToken(token) {
  const issuer = process.env.KEYCLOAK_ISSUER;
  const { payload } = await jwtVerify(token, getJwks(), { issuer });
  return payload;
}

export async function findOrCreateUser(payload) {
  const sub = payload.sub;
  const username = payload.preferred_username || payload.email || sub;
  const email = payload.email || null;
  const { rows } = await query(
    `INSERT INTO users (keycloak_sub, username, email)
     VALUES ($1, $2, $3)
     ON CONFLICT (keycloak_sub)
     DO UPDATE SET username = EXCLUDED.username, email = EXCLUDED.email
     RETURNING *`,
    [sub, username, email]
  );
  return rows[0];
}

export async function authenticate(token) {
  const payload = await verifyToken(token);
  return findOrCreateUser(payload);
}

export function authMiddleware() {
  return async (req, res, next) => {
    try {
      const header = req.headers.authorization || '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : null;
      if (!token) return res.status(401).json({ error: 'missing bearer token' });
      req.user = await authenticate(token);
      next();
    } catch (err) {
      res.status(401).json({ error: 'invalid token', detail: err.message });
    }
  };
}
