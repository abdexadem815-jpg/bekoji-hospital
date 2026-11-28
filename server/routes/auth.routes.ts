import { Router } from 'express';
import { getDb } from '../db/adapter.ts';
import { asyncHandler, AppError } from '../middleware/errorHandler.ts';
import { extractSessionToken, requireAuth } from '../middleware/auth.ts';
import { hashPassword, signAuthToken, verifyAuthToken, verifyPassword } from '../services/securityService.ts';
import { getLoginCandidate, getUserWithPermissionsById } from '../services/userLookup.ts';
import { generateStaffCode } from '../services/idService.ts';
import { logActivity } from '../services/auditService.ts';
import { getNowIsoDateTime, getSystemSettings } from '../services/settingsService.ts';
import { collapseWhitespace, normalizeEthiopianPhone } from '../../shared/validation.ts';

const router = Router();
const SESSION_COOKIE_NAME = 'bekoji_session';

router.get(
  '/bootstrap-status',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const row = await db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users');
    const settings = await getSystemSettings();

    let currentUser = null;
    const token = extractSessionToken(req);
    if (token) {
      const payload = verifyAuthToken(token);
      if (payload) {
        const candidateUser = await getUserWithPermissionsById(payload.sub);
        if (candidateUser && candidateUser.is_active) {
          currentUser = candidateUser;
        }
      }
    }

    res.json({
      data: {
        needsBootstrap: Number(row?.cnt || 0) === 0,
        hospitalName: settings.hospital_name,
        hospitalLocation: settings.hospital_location,
        user: currentUser,
      },
    });
  })
);

router.post(
  '/bootstrap-admin',
  asyncHandler(async (req, res) => {
    const fullName = collapseWhitespace(req.body?.full_name);
    const username = collapseWhitespace(req.body?.username).toLowerCase();
    const email = collapseWhitespace(req.body?.email).toLowerCase() || null;
    const phoneRaw = req.body?.phone;
    const password = String(req.body?.password ?? '');

    if (!fullName || fullName.length < 2) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Administrator full name is required.');
    }
    if (!/^[a-z0-9_.-]{3,40}$/.test(username)) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Username must be 3–40 characters (letters, numbers, underscore, dot, or hyphen).'
      );
    }
    if (password.length < 8) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Password must be at least 8 characters long.');
    }

    const phone = normalizeEthiopianPhone(phoneRaw);
    if (phone === 'INVALID') {
      throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid Ethiopian phone number or leave blank.');
    }

    const db = getDb();
    const createdUserId = await db.transaction(async (tx) => {
      const existingCount = await tx.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users');
      if (Number(existingCount?.cnt || 0) > 0) {
        throw new AppError(
          409,
          'ALREADY_INITIALIZED',
          'Initial administrator setup has already been completed. Please sign in.'
        );
      }

      const adminRole = await tx.queryOne<{ id: number }>("SELECT id FROM roles WHERE code = 'ADMIN'");
      if (!adminRole) {
        throw new AppError(500, 'ROLE_MISSING', 'System ADMIN role is not configured.');
      }

      const staffCode = await generateStaffCode(tx);
      const passwordHash = hashPassword(password);
      const insertRes = await tx.execute(
        `INSERT INTO users (staff_code, full_name, username, email, phone, password_hash, role_id, is_active, last_login_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [staffCode, fullName, username, email, phone, passwordHash, adminRole.id, getNowIsoDateTime()]
      );

      await logActivity(tx, {
        userId: insertRes.insertId,
        actionType: 'ADMIN_BOOTSTRAPPED',
        entityType: 'user',
        entityId: staffCode,
        summary: `Initial Hospital Administrator (${username}) configured`,
        ipAddress: req.ip ?? null,
      });

      return insertRes.insertId;
    });

    const user = await getUserWithPermissionsById(createdUserId);
    if (!user) throw new AppError(500, 'USER_LOAD_FAILED', 'Failed to load created administrator.');

    const token = signAuthToken(user.id, user.role_code);
    res.cookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 8 * 60 * 60 * 1000,
    });
    res.status(201).json({ data: { token, user } });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const identifier = collapseWhitespace(req.body?.username);
    const password = String(req.body?.password ?? '');

    if (!identifier || !password) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Username and password are required.');
    }

    const db = getDb();
    const candidate = await getLoginCandidate(identifier);
    if (!candidate || !verifyPassword(password, candidate.password_hash)) {
      await logActivity(db, {
        userId: candidate ? Number(candidate.id) : null,
        actionType: 'AUTH_LOGIN_FAILED',
        entityType: 'user',
        entityId: identifier,
        summary: `Failed sign-in attempt for "${identifier}"`,
        ipAddress: req.ip ?? null,
      });
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username or password.');
    }

    if (!candidate.is_active) {
      throw new AppError(403, 'ACCOUNT_INACTIVE', 'Your staff account is inactive. Contact an administrator.');
    }

    await db.execute('UPDATE users SET last_login_at = ? WHERE id = ?', [getNowIsoDateTime(), candidate.id]);
    const user = await getUserWithPermissionsById(Number(candidate.id));
    if (!user) {
      throw new AppError(500, 'USER_LOAD_FAILED', 'Unable to load user profile.');
    }

    await logActivity(db, {
      userId: user.id,
      actionType: 'AUTH_LOGIN_SUCCESS',
      entityType: 'user',
      entityId: user.staff_code,
      summary: `${user.full_name} (${user.role_code}) signed in`,
      ipAddress: req.ip ?? null,
    });

    const token = signAuthToken(user.id, user.role_code);
    res.cookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 8 * 60 * 60 * 1000,
    });
    res.json({ data: { token, user } });
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ data: { user: req.authUser } });
  })
);

router.post(
  '/logout',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    if (req.authUser) {
      await logActivity(db, {
        userId: req.authUser.id,
        actionType: 'AUTH_LOGOUT',
        entityType: 'user',
        entityId: req.authUser.staff_code,
        summary: `${req.authUser.full_name} signed out`,
        ipAddress: req.ip ?? null,
      });
    }
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.json({ data: { loggedOut: true } });
  })
);

router.post(
  '/change-password',
  requireAuth,
  asyncHandler(async (req, res) => {
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');

    if (newPassword.length < 8) {
      throw new AppError(400, 'VALIDATION_ERROR', 'New password must be at least 8 characters.');
    }

    const db = getDb();
    const row = await db.queryOne<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = ?',
      [req.authUser!.id]
    );

    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      throw new AppError(400, 'INVALID_PASSWORD', 'Current password is incorrect.');
    }

    await db.execute('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', [
      hashPassword(newPassword),
      getNowIsoDateTime(),
      req.authUser!.id,
    ]);

    await logActivity(db, {
      userId: req.authUser!.id,
      actionType: 'AUTH_PASSWORD_CHANGED',
      entityType: 'user',
      entityId: req.authUser!.staff_code,
      summary: `${req.authUser!.full_name} updated their password`,
      ipAddress: req.ip ?? null,
    });

    res.json({ data: { updated: true } });
  })
);

export default router;
