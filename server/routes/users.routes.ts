import { Router } from 'express';
import { getDb } from '../db/adapter.ts';
import { asyncHandler, AppError } from '../middleware/errorHandler.ts';
import { requireAuth } from '../middleware/auth.ts';
import { requirePermission } from '../middleware/rbac.ts';
import { generateStaffCode } from '../services/idService.ts';
import { hashPassword } from '../services/securityService.ts';
import { logActivity } from '../services/auditService.ts';
import { getNowIsoDateTime } from '../services/settingsService.ts';
import { collapseWhitespace, normalizeEthiopianPhone } from '../../shared/validation.ts';
import type { RoleRecord } from '../../shared/types.ts';

const router = Router();

interface StaffRow {
  id: number;
  staff_code: string;
  full_name: string;
  username: string;
  email: string | null;
  phone: string | null;
  role_id: number;
  role_code: string;
  role_name: string;
  is_active: number | boolean;
  last_login_at: string | null;
  created_at: string;
}

router.get(
  '/roles',
  requireAuth,
  requirePermission('users.manage'),
  asyncHandler(async (_req, res) => {
    const db = getDb();
    const roles = await db.query<RoleRecord>('SELECT id, code, name, description FROM roles ORDER BY id ASC');
    res.json({ data: roles.map((r) => ({ ...r, id: Number(r.id) })) });
  })
);

router.get(
  '/',
  requireAuth,
  requirePermission('users.manage'),
  asyncHandler(async (_req, res) => {
    const db = getDb();
    const users = await db.query<StaffRow>(
      `SELECT u.id, u.staff_code, u.full_name, u.username, u.email, u.phone,
              u.role_id, r.code AS role_code, r.name AS role_name,
              u.is_active, u.last_login_at, u.created_at
       FROM users u
       JOIN roles r ON r.id = u.role_id
       ORDER BY u.created_at DESC`
    );

    res.json({
      data: users.map((u) => ({
        ...u,
        id: Number(u.id),
        role_id: Number(u.role_id),
        is_active: Boolean(u.is_active),
      })),
    });
  })
);

router.post(
  '/',
  requireAuth,
  requirePermission('users.manage'),
  asyncHandler(async (req, res) => {
    const fullName = collapseWhitespace(req.body?.full_name);
    const username = collapseWhitespace(req.body?.username).toLowerCase();
    const email = collapseWhitespace(req.body?.email).toLowerCase() || null;
    const roleCode = String(req.body?.role_code ?? '').trim();
    const password = String(req.body?.password ?? '');
    const phone = normalizeEthiopianPhone(req.body?.phone);
    const isActive = req.body?.is_active !== false;

    if (!fullName || fullName.length < 2) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Staff full name is required.');
    }
    if (!/^[a-z0-9_.-]{3,40}$/.test(username)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Username must be 3–40 characters (letters, digits, _, ., -).');
    }
    if (password.length < 8) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Password must be at least 8 characters long.');
    }
    if (phone === 'INVALID') {
      throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid Ethiopian phone number or leave blank.');
    }

    const db = getDb();
    const role = await db.queryOne<{ id: number; code: string; name: string }>(
      'SELECT id, code, name FROM roles WHERE code = ?',
      [roleCode]
    );
    if (!role) throw new AppError(400, 'INVALID_ROLE', 'Selected role does not exist.');

    const existing = await db.queryOne<{ id: number }>(
      'SELECT id FROM users WHERE LOWER(username) = ? OR (? IS NOT NULL AND LOWER(email) = ?)',
      [username, email, email]
    );
    if (existing) {
      throw new AppError(409, 'DUPLICATE_USER', 'A staff account with that username or email already exists.');
    }

    const createdId = await db.transaction(async (tx) => {
      const staffCode = await generateStaffCode(tx);
      const nowDt = getNowIsoDateTime();
      const insertRes = await tx.execute(
        `INSERT INTO users (staff_code, full_name, username, email, phone, password_hash, role_id, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [staffCode, fullName, username, email, phone, hashPassword(password), role.id, isActive ? 1 : 0, nowDt, nowDt]
      );

      await logActivity(tx, {
        userId: req.authUser!.id,
        actionType: 'USER_CREATED',
        entityType: 'user',
        entityId: staffCode,
        summary: `Created ${role.name} account for ${fullName} (${username})`,
        ipAddress: req.ip ?? null,
      });

      return insertRes.insertId;
    });

    const created = await db.queryOne<StaffRow>(
      `SELECT u.id, u.staff_code, u.full_name, u.username, u.email, u.phone,
              u.role_id, r.code AS role_code, r.name AS role_name,
              u.is_active, u.last_login_at, u.created_at
       FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
      [createdId]
    );
    res.status(201).json({
      data: {
        ...created!,
        id: Number(created!.id),
        role_id: Number(created!.role_id),
        is_active: Boolean(created!.is_active),
      },
    });
  })
);

router.patch(
  '/:id',
  requireAuth,
  requirePermission('users.manage'),
  asyncHandler(async (req, res) => {
    const userId = Number(req.params.id);
    if (!userId) throw new AppError(400, 'INVALID_ID', 'Invalid user identifier.');

    const db = getDb();
    const existing = await db.queryOne<StaffRow>(
      `SELECT u.*, r.code AS role_code, r.name AS role_name
       FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
      [userId]
    );
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Staff user not found.');

    const fullName = req.body?.full_name !== undefined ? collapseWhitespace(req.body.full_name) : existing.full_name;
    const email =
      req.body?.email !== undefined ? collapseWhitespace(req.body.email).toLowerCase() || null : existing.email;
    const phone = req.body?.phone !== undefined ? normalizeEthiopianPhone(req.body.phone) : existing.phone;
    const nextActive = req.body?.is_active !== undefined ? Boolean(req.body.is_active) : Boolean(existing.is_active);
    const newPassword = req.body?.password ? String(req.body.password) : null;

    if (phone === 'INVALID') {
      throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid Ethiopian phone number or leave blank.');
    }
    if (newPassword !== null && newPassword.length < 8) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Reset password must be at least 8 characters.');
    }

    if (userId === req.authUser!.id && !nextActive) {
      throw new AppError(400, 'SELF_DEACTIVATE_BLOCKED', 'You cannot deactivate your own currently signed-in administrator account.');
    }

    let nextRoleId = Number(existing.role_id);
    let nextRoleCode = existing.role_code;
    if (req.body?.role_code && req.body.role_code !== existing.role_code) {
      const targetRole = await db.queryOne<{ id: number; code: string }>(
        'SELECT id, code FROM roles WHERE code = ?',
        [String(req.body.role_code)]
      );
      if (!targetRole) throw new AppError(400, 'INVALID_ROLE', 'Invalid role selected.');
      nextRoleId = Number(targetRole.id);
      nextRoleCode = targetRole.code;
    }

    // Prevent leaving zero active admins
    if (existing.role_code === 'ADMIN' && (!nextActive || nextRoleCode !== 'ADMIN')) {
      const activeAdmins = await db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM users u JOIN roles r ON r.id = u.role_id
         WHERE r.code = 'ADMIN' AND u.is_active = 1 AND u.id != ?`,
        [userId]
      );
      if (Number(activeAdmins?.cnt || 0) === 0) {
        throw new AppError(409, 'LAST_ADMIN_PROTECTED', 'At least one active Hospital Administrator must remain in the system.');
      }
    }

    const nowDt = getNowIsoDateTime();
    if (newPassword) {
      await db.execute(
        `UPDATE users SET full_name = ?, email = ?, phone = ?, role_id = ?, is_active = ?, password_hash = ?, updated_at = ? WHERE id = ?`,
        [fullName, email, phone, nextRoleId, nextActive ? 1 : 0, hashPassword(newPassword), nowDt, userId]
      );
    } else {
      await db.execute(
        `UPDATE users SET full_name = ?, email = ?, phone = ?, role_id = ?, is_active = ?, updated_at = ? WHERE id = ?`,
        [fullName, email, phone, nextRoleId, nextActive ? 1 : 0, nowDt, userId]
      );
    }

    await logActivity(db, {
      userId: req.authUser!.id,
      actionType: 'USER_UPDATED',
      entityType: 'user',
      entityId: existing.staff_code,
      summary: `Updated staff account ${fullName} (${existing.staff_code}) — Role: ${nextRoleCode}, Active: ${nextActive}`,
      ipAddress: req.ip ?? null,
    });

    const updated = await db.queryOne<StaffRow>(
      `SELECT u.id, u.staff_code, u.full_name, u.username, u.email, u.phone,
              u.role_id, r.code AS role_code, r.name AS role_name,
              u.is_active, u.last_login_at, u.created_at
       FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
      [userId]
    );
    res.json({
      data: {
        ...updated!,
        id: Number(updated!.id),
        role_id: Number(updated!.role_id),
        is_active: Boolean(updated!.is_active),
      },
    });
  })
);

export default router;
