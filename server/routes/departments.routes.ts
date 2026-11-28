import { Router } from 'express';
import { getDb } from '../db/adapter.ts';
import { asyncHandler, AppError } from '../middleware/errorHandler.ts';
import { requireAuth } from '../middleware/auth.ts';
import { requirePermission } from '../middleware/rbac.ts';
import { generateDepartmentCode } from '../services/idService.ts';
import { logActivity } from '../services/auditService.ts';
import { getNowIsoDateTime, getTodayIsoDate } from '../services/settingsService.ts';
import { collapseWhitespace } from '../../shared/validation.ts';
import type { Department } from '../../shared/types.ts';

const router = Router();

router.get(
  '/',
  requireAuth,
  requirePermission('departments.read'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const activeOnly = req.query.activeOnly === 'true';

    const whereSql = activeOnly ? 'WHERE d.is_active = 1' : '';
    const rows = await db.query<Department>(
      `SELECT d.*,
              (SELECT COUNT(*) FROM doctors doc WHERE doc.department_id = d.id) AS doctor_count,
              (SELECT COUNT(*) FROM doctors doc WHERE doc.department_id = d.id AND doc.is_active = 1) AS active_doctor_count
       FROM departments d
       ${whereSql}
       ORDER BY d.name ASC`
    );

    res.json({
      data: rows.map((r) => ({
        ...r,
        id: Number(r.id),
        is_active: Boolean(r.is_active),
        doctor_count: Number(r.doctor_count || 0),
        active_doctor_count: Number(r.active_doctor_count || 0),
      })),
    });
  })
);

router.post(
  '/',
  requireAuth,
  requirePermission('departments.manage'),
  asyncHandler(async (req, res) => {
    const name = collapseWhitespace(req.body?.name);
    const description = collapseWhitespace(req.body?.description) || null;
    const isActive = req.body?.is_active !== false;

    if (!name || name.length < 2 || name.length > 100) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Department name must be between 2 and 100 characters.');
    }

    const db = getDb();
    const duplicate = await db.queryOne<{ id: number }>(
      'SELECT id FROM departments WHERE LOWER(name) = ?',
      [name.toLowerCase()]
    );
    if (duplicate) {
      throw new AppError(409, 'DUPLICATE_DEPARTMENT', 'A department with this name already exists.');
    }

    const createdId = await db.transaction(async (tx) => {
      const code = await generateDepartmentCode(tx);
      const nowDt = getNowIsoDateTime();
      const insertRes = await tx.execute(
        `INSERT INTO departments (department_code, name, description, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [code, name, description, isActive ? 1 : 0, nowDt, nowDt]
      );

      await logActivity(tx, {
        userId: req.authUser!.id,
        actionType: 'DEPARTMENT_CREATED',
        entityType: 'department',
        entityId: code,
        summary: `Created department ${name} (${code})`,
        ipAddress: req.ip ?? null,
      });

      return insertRes.insertId;
    });

    const created = await db.queryOne<Department>('SELECT * FROM departments WHERE id = ?', [createdId]);
    res.status(201).json({
      data: {
        ...created!,
        id: Number(created!.id),
        is_active: Boolean(created!.is_active),
        doctor_count: 0,
        active_doctor_count: 0,
      },
    });
  })
);

router.patch(
  '/:id',
  requireAuth,
  requirePermission('departments.manage'),
  asyncHandler(async (req, res) => {
    const deptId = Number(req.params.id);
    if (!deptId) throw new AppError(400, 'INVALID_ID', 'Invalid department identifier.');

    const db = getDb();
    const existing = await db.queryOne<Department>('SELECT * FROM departments WHERE id = ?', [deptId]);
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Department not found.');

    const name = req.body?.name !== undefined ? collapseWhitespace(req.body.name) : existing.name;
    const description =
      req.body?.description !== undefined
        ? collapseWhitespace(req.body.description) || null
        : existing.description;
    const nextActive =
      req.body?.is_active !== undefined ? Boolean(req.body.is_active) : Boolean(existing.is_active);

    if (!name || name.length < 2) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Department name must be at least 2 characters.');
    }

    const duplicate = await db.queryOne<{ id: number }>(
      'SELECT id FROM departments WHERE LOWER(name) = ? AND id != ?',
      [name.toLowerCase(), deptId]
    );
    if (duplicate) {
      throw new AppError(409, 'DUPLICATE_DEPARTMENT', 'Another department already uses this name.');
    }

    if (Boolean(existing.is_active) && !nextActive) {
      const today = getTodayIsoDate();
      const upcoming = await db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM appointments
         WHERE department_id = ? AND appointment_date >= ?
         AND status IN ('Scheduled', 'Confirmed', 'Checked In')`,
        [deptId, today]
      );
      if (Number(upcoming?.cnt || 0) > 0) {
        throw new AppError(
          409,
          'ACTIVE_APPOINTMENTS_EXIST',
          `Cannot deactivate "${existing.name}" while ${upcoming?.cnt} upcoming active appointment(s) exist. Please reschedule or cancel them first.`
        );
      }
    }

    await db.execute(
      'UPDATE departments SET name = ?, description = ?, is_active = ?, updated_at = ? WHERE id = ?',
      [name, description, nextActive ? 1 : 0, getNowIsoDateTime(), deptId]
    );

    await logActivity(db, {
      userId: req.authUser!.id,
      actionType: Boolean(existing.is_active) !== nextActive ? 'DEPARTMENT_STATUS_CHANGED' : 'DEPARTMENT_UPDATED',
      entityType: 'department',
      entityId: existing.department_code,
      summary: `Updated department ${name} (${existing.department_code}) — Status: ${nextActive ? 'Active' : 'Inactive'}`,
      ipAddress: req.ip ?? null,
    });

    const updated = await db.queryOne<Department>(
      `SELECT d.*,
              (SELECT COUNT(*) FROM doctors doc WHERE doc.department_id = d.id) AS doctor_count,
              (SELECT COUNT(*) FROM doctors doc WHERE doc.department_id = d.id AND doc.is_active = 1) AS active_doctor_count
       FROM departments d WHERE d.id = ?`,
      [deptId]
    );

    res.json({
      data: {
        ...updated!,
        id: Number(updated!.id),
        is_active: Boolean(updated!.is_active),
        doctor_count: Number(updated!.doctor_count || 0),
        active_doctor_count: Number(updated!.active_doctor_count || 0),
      },
    });
  })
);

export default router;
