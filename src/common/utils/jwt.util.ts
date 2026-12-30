import { createHmac, timingSafeEqual } from 'node:crypto';
import { Role } from '../enums/role.enum.js';


interface JwtPayload {
  sub: string;
  email: string;
  role: Role;
  iat?: number;
  exp?: number;
}

const JWT_ALGORITHM = 'HS256';

function base64UrlEncode(value: string): string {
  return Buffer.from(value).toString('base64url');
}

function createSignature(data: string, secret: string): string {
  return createHmac('sha256', secret)
    .update(data)
    .digest('base64url');
}

export function generateJwt(
  payload: JwtPayload,
  secret: string,
  expiresInSeconds = 7 * 24 * 60 * 60,
): string {
  if (!secret) {
    throw new Error('JWT_SECRET is not configured');
  }

  const now = Math.floor(Date.now() / 1000);

  const header = {
    alg: JWT_ALGORITHM,
    typ: 'JWT',
  };

  const jwtPayload = {
    ...payload,
    iat: now,
    exp: now + expiresInSeconds,
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(jwtPayload));

  const data = `${encodedHeader}.${encodedPayload}`;
  const signature = createSignature(data, secret);

  return `${data}.${signature}`;
}

export function verifyJwt(token: string, secret: string): JwtPayload {
  if (!secret) {
    throw new Error('JWT_SECRET is not configured');
  }

  const parts = token.split('.');

  if (parts.length !== 3) {
    throw new Error('Invalid JWT format');
  }

  const [encodedHeader, encodedPayload, receivedSignature] = parts;

  const header = JSON.parse(
    Buffer.from(encodedHeader, 'base64url').toString('utf8'),
  );

  if (header.alg !== JWT_ALGORITHM || header.typ !== 'JWT') {
    throw new Error('Invalid JWT algorithm');
  }

  const data = `${encodedHeader}.${encodedPayload}`;
  const expectedSignature = createSignature(data, secret);

  const received = Buffer.from(receivedSignature, 'base64url');
  const expected = Buffer.from(expectedSignature, 'base64url');

  if (
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  ) {
    throw new Error('Invalid JWT signature');
  }

  const payload = JSON.parse(
    Buffer.from(encodedPayload, 'base64url').toString('utf8'),
  ) as JwtPayload;

  if (typeof payload.exp !== 'number' || payload.exp <= Math.floor(Date.now() / 1000)) {
    throw new Error('JWT has expired or has no valid expiry');
  }

  return payload;
}