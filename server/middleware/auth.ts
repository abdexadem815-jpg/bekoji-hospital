import type { NextFunction, Request, Response } from 'express';
import { verifyAuthToken } from '../services/securityService.ts';
import { getUserWithPermissionsById } from '../services/userLookup.ts';
import { AppError } from './errorHandler.ts';
import type { AuthUser } from '../../shared/types.ts';

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

export function extractSessionToken(req: Request): string {
  const authHeader = req.headers.authorization ?? '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = req.headers.cookie ?? '';
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === 'bekoji_session') {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return '';
      }
    }
  }
  return '';
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractSessionToken(req);

    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required to access this resource.');
    }

    const payload = verifyAuthToken(token);
    if (!payload) {
      throw new AppError(401, 'INVALID_TOKEN', 'Your session has expired or is invalid. Please sign in again.');
    }

    const user = await getUserWithPermissionsById(payload.sub);
    if (!user) {
      throw new AppError(401, 'USER_NOT_FOUND', 'Account no longer exists.');
    }
    if (!user.is_active) {
      throw new AppError(403, 'ACCOUNT_INACTIVE', 'Your staff account has been deactivated. Contact an administrator.');
    }

    req.authUser = user;
    next();
  } catch (err) {
    next(err);
  }
}
