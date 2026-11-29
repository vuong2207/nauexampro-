import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { SignJWT, jwtVerify } from 'jose';
import type { UserRole } from '../types.ts';
import { db } from './db.ts';

const RAW_SECRET = process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16
  ? process.env.JWT_SECRET
  : crypto.randomBytes(32).toString('hex');

const JWT_KEY = new TextEncoder().encode(RAW_SECRET);
export const AUTH_COOKIE_NAME = 'nau_exampro_token';

export interface AuthPayload {
  userId: number;
  email: string;
  role: UserRole;
}

export interface AuthedRequest extends Request {
  authUser?: {
    id: number;
    name: string;
    email: string;
    role: UserRole;
    studentCode: string | null;
    department: string | null;
    phone: string | null;
    bio: string | null;
    isLocked: boolean;
    createdAt: string;
  };
}

export async function signAuthToken(payload: AuthPayload): Promise<string> {
  return await new SignJWT({
    userId: payload.userId,
    email: payload.email,
    role: payload.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(JWT_KEY);
}

export async function verifyAuthToken(token: string): Promise<AuthPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_KEY, { algorithms: ['HS256'] });
    const userId = Number(payload.userId);
    const email = String(payload.email ?? '');
    const role = String(payload.role ?? '') as UserRole;
    if (!userId || !email || !['ADMIN', 'TEACHER', 'STUDENT'].includes(role)) {
      return null;
    }
    return { userId, email, role };
  } catch {
    return null;
  }
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] ?? '');
  return proto
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .includes('https');
}

export function extractAuthToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }
  return null;
}

export function setAuthCookie(req: Request, res: Response, token: string) {
  const isHttps = isHttpsRequest(req);
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    ...(isHttps ? { partitioned: true } : {}),
  });
}

export function clearAuthCookie(req: Request, res: Response) {
  const isHttps = isHttpsRequest(req);
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    path: '/',
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    ...(isHttps ? { partitioned: true } : {}),
  });
}

export function csrfOriginGuard(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }
  const xRequestedWith = req.headers['x-requested-with'];
  if (xRequestedWith === 'NAU-ExamPro') {
    return next();
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) ?? req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        return next();
      }
    } catch {
      // fall through
    }
  }
  return res.status(403).json({ error: 'Yêu cầu không hợp lệ (kiểm tra bảo mật Origin).' });
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractAuthToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
  }

  const verified = await verifyAuthToken(token);
  if (!verified) {
    return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn.' });
  }

  const row = db
    .prepare(
      `SELECT id, name, email, role, student_code, department, phone, bio, is_locked, created_at FROM users WHERE id = ?`
    )
    .get(verified.userId) as
    | {
        id: number;
        name: string;
        email: string;
        role: UserRole;
        student_code: string | null;
        department: string | null;
        phone: string | null;
        bio: string | null;
        is_locked: number;
        created_at: string;
      }
    | undefined;

  if (!row) {
    return res.status(401).json({ error: 'Tài khoản không tồn tại.' });
  }

  if (row.is_locked === 1) {
    clearAuthCookie(req, res);
    return res.status(403).json({ error: 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ Quản trị viên.' });
  }

  req.authUser = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    studentCode: row.student_code,
    department: row.department,
    phone: row.phone,
    bio: row.bio,
    isLocked: row.is_locked === 1,
    createdAt: row.created_at,
  };
  return next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser || !roles.includes(req.authUser.role)) {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    return next();
  };
}
