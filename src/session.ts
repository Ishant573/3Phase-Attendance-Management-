import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';

export interface FlashMessage {
  tags: 'success' | 'danger' | 'warning' | 'info';
  text: string;
}

export interface SessionData {
  userId?: number;
  username?: string;
  messages?: FlashMessage[];
  attendanceFilters?: {
    date_from?: string;
    date_to?: string;
    class_id?: string;
    section_id?: string;
    subject_id?: string;
  };
  exp?: number;
}

declare global {
  namespace Express {
    interface Request {
      session: SessionData;
    }
  }
}

const COOKIE_NAME = 'att_sid';
const MAX_AGE_MS = 86400 * 1000;
const SECRET = process.env.SESSION_SECRET || '3phase-attendance-system-session-secret-v1';

function sign(payloadB64: string): string {
  return crypto.createHmac('sha256', SECRET).update(payloadB64).digest('base64url');
}

function encodeSession(data: SessionData): string {
  const payload: SessionData = {
    ...data,
    exp: Date.now() + MAX_AGE_MS,
  };
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${b64}.${sign(b64)}`;
}

function decodeSession(token: string | undefined): SessionData {
  if (!token) return {};
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return {};

  const b64 = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = sign(b64);

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return {};
  }

  try {
    const parsed = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as SessionData;
    if (parsed.exp && parsed.exp < Date.now()) {
      return {};
    }
    return parsed;
  } catch {
    return {};
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0) {
      const key = part.slice(0, eq).trim();
      const val = part.slice(eq + 1).trim();
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const xfp = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  if (xfp.includes('https')) return true;
  if (String(req.headers['x-forwarded-ssl'] || '').toLowerCase() === 'on') return true;
  const origin = String(req.headers.origin || '').toLowerCase();
  if (origin.startsWith('https://')) return true;
  const referer = String(req.headers.referer || '').toLowerCase();
  if (referer.startsWith('https://')) return true;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  if (host && !host.startsWith('localhost') && !host.startsWith('127.0.0.1')) return true;
  return false;
}

function stableSnapshot(data: SessionData): string {
  const { userId, username, messages, attendanceFilters } = data;
  return JSON.stringify({
    userId: userId ?? null,
    username: username ?? null,
    messages: messages && messages.length > 0 ? messages : [],
    attendanceFilters: attendanceFilters ?? null,
  });
}

export function cookieSessionMiddleware(req: Request, res: Response, next: NextFunction) {
  const cookies = parseCookies(req.headers.cookie);
  const session = decodeSession(cookies[COOKIE_NAME]);
  delete session.exp;
  req.session = session;

  const initialSnapshot = stableSnapshot(req.session);
  let committed = false;

  const commitCookie = () => {
    if (committed) return;
    committed = true;

    const currentSnapshot = stableSnapshot(req.session);
    if (currentSnapshot === initialSnapshot) return;

    const https = isHttpsRequest(req);
    const sameSiteAttr = https ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax';

    const hasData =
      req.session.userId !== undefined ||
      (req.session.messages && req.session.messages.length > 0) ||
      req.session.attendanceFilters !== undefined;

    let cookieStr: string;
    if (!hasData) {
      cookieStr = `${COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0; ${sameSiteAttr}`;
    } else {
      const token = encodeSession(req.session);
      cookieStr = `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Max-Age=${Math.floor(
        MAX_AGE_MS / 1000
      )}; ${sameSiteAttr}`;
    }

    const existing = res.getHeader('Set-Cookie');
    if (!existing) {
      res.setHeader('Set-Cookie', cookieStr);
    } else if (Array.isArray(existing)) {
      res.setHeader('Set-Cookie', [...existing.map(String), cookieStr]);
    } else {
      res.setHeader('Set-Cookie', [String(existing), cookieStr]);
    }
  };

  const origWriteHead = res.writeHead.bind(res);
  res.writeHead = ((...args: unknown[]) => {
    commitCookie();
    return (origWriteHead as (...a: unknown[]) => Response)(...args);
  }) as typeof res.writeHead;

  next();
}
