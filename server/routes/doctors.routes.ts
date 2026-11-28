import { Router } from 'express';
import { getDb } from '../db/adapter.ts';
import { asyncHandler, AppError } from '../middleware/errorHandler.ts';
import { requireAuth } from '../middleware/auth.ts';
import { requirePermission } from '../middleware/rbac.ts';
import { generateDoctorCode } from '../services/idService.ts';
import { logActivity } from '../services/auditService.ts';
import { getNowIsoDateTime, getTodayIsoDate } from '../services/settingsService.ts';
import { collapseWhitespace, normalizeEthiopianPhone } from '../../shared/validation.ts';
import type { Doctor, DoctorScheduleDay } from '../../shared/types.ts';

const router = Router();

function validateSchedules(raw: unknown): DoctorScheduleDay[] {
  if (!Array.isArray(raw)) {
    return [1, 2, 3, 4, 5].map((day) => ({
      day_of_week: day,
      start_time: '08:00',
      end_time: '17:00',
      is_available: true,
    }));
  }

  const seen = new Set<number>();
  const cleaned: DoctorScheduleDay[] = [];

  for (const item of raw) {
    const day = Number((item as DoctorScheduleDay).day_of_week);
    if (!Number.isInteger(day) || day < 0 || day > 6 || seen.has(day)) continue;
    seen.add(day);

    const isAvailable = Boolean((item as DoctorScheduleDay).is_available);
    const startTime = String((item as DoctorScheduleDay).start_time ?? '08:00').slice(0, 5);
    const endTime = String((item as DoctorScheduleDay).end_time ?? '17:00').slice(0, 5);

    if (isAvailable && (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime) || endTime <= startTime)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Each available day must have a valid start and end time (end after start).');
    }

    cleaned.push({
      day_of_week: day,
      start_time: startTime,
      end_time: endTime,
      is_available: isAvailable,
    });
  }

  return cleaned;
}

async function attachSchedules(doctors: Array<Omit<Doctor, 'schedules'>>): Promise<Doctor[]> {
  if (doctors.length === 0) return [];
  const db = getDb();
  const ids = doctors.map((d) => Number(d.id));
  const placeholders = ids.map(() => '?').join(',');
  const schedules = await db.query<DoctorScheduleDay & { doctor_id: number }>(
    `SELECT doctor_id, day_of_week, start_time, end_time, is_available
     FROM doctor_schedules
     WHERE doctor_id IN (${placeholders})
     ORDER BY day_of_week ASC`,
    ids
  );

  const map = new Map<number, DoctorScheduleDay[]>();
  for (const s of schedules) {
    const docId = Number(s.doctor_id);
    const list = map.get(docId) ?? [];
    list.push({
      day_of_week: Number(s.day_of_week),
      start_time: String(s.start_time).slice(0, 5),
      end_time: String(s.end_time).slice(0, 5),
      is_available: Boolean(s.is_available),
    });
    map.set(docId, list);
  }

  return doctors.map((d) => ({
    ...d,
    id: Number(d.id),
    department_id: Number(d.department_id),
    user_id: d.user_id !== null && d.user_id !== undefined ? Number(d.user_id) : null,
    is_active: Boolean(d.is_active),
    schedules: map.get(Number(d.id)) ?? [],
  }));
}

router.get(
  '/',
  requireAuth,
  requirePermission('doctors.read'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const departmentId = req.query.departmentId ? Number(req.query.departmentId) : null;
    const activeOnly = req.query.activeOnly === 'true';
    const q = String(req.query.q ?? '').trim().toLowerCase();

    const where: string[] = [];
    const params: unknown[] = [];

    if (departmentId) {
      where.push('doc.department_id = ?');
      params.push(departmentId);
    }
    if (activeOnly) {
      where.push('doc.is_active = 1 AND dept.is_active = 1');
    }
    if (q) {
      const likeTerm = `%${q}%`;
      where.push('(LOWER(doc.full_name) LIKE ? OR LOWER(doc.doctor_code) LIKE ? OR LOWER(doc.specialty) LIKE ?)');
      params.push(likeTerm, likeTerm, likeTerm);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await db.query<Omit<Doctor, 'schedules'>>(
      `SELECT doc.*, dept.name AS department_name
       FROM doctors doc
       JOIN departments dept ON dept.id = doc.department_id
       ${whereSql}
       ORDER BY doc.full_name ASC`,
      params
    );

    const hydrated = await attachSchedules(rows);
    res.json({ data: hydrated });
  })
);

router.post(
  '/',
  requireAuth,
  requirePermission('doctors.manage'),
  asyncHandler(async (req, res) => {
    const fullName = collapseWhitespace(req.body?.full_name);
    const specialty = collapseWhitespace(req.body?.specialty);
    const departmentId = Number(req.body?.department_id);
    const userId = req.body?.user_id ? Number(req.body.user_id) : null;
    const isActive = req.body?.is_active !== false;
    const phone = normalizeEthiopianPhone(req.body?.phone);

    if (!fullName || fullName.length < 2) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Doctor full name is required.');
    }
    if (!specialty || specialty.length < 2) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Specialty is required.');
    }
    if (!departmentId) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Please select a department.');
    }
    if (phone === 'INVALID') {
      throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid Ethiopian phone number or leave blank.');
    }

    const schedules = validateSchedules(req.body?.schedules);
    const db = getDb();

    const dept = await db.queryOne<{ id: number; name: string }>('SELECT id, name FROM departments WHERE id = ?', [
      departmentId,
    ]);
    if (!dept) throw new AppError(404, 'DEPARTMENT_NOT_FOUND', 'Selected department does not exist.');

    const createdId = await db.transaction(async (tx) => {
      const code = await generateDoctorCode(tx);
      const nowDt = getNowIsoDateTime();
      const insertRes = await tx.execute(
        `INSERT INTO doctors (doctor_code, user_id, department_id, full_name, specialty, phone, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [code, userId, departmentId, fullName, specialty, phone, isActive ? 1 : 0, nowDt, nowDt]
      );

      for (const s of schedules) {
        await tx.execute(
          `INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time, is_available)
           VALUES (?, ?, ?, ?, ?)`,
          [insertRes.insertId, s.day_of_week, s.start_time, s.end_time, s.is_available ? 1 : 0]
        );
      }

      await logActivity(tx, {
        userId: req.authUser!.id,
        actionType: 'DOCTOR_CREATED',
        entityType: 'doctor',
        entityId: code,
        summary: `Added ${fullName} (${specialty}) to ${dept.name}`,
        ipAddress: req.ip ?? null,
      });

      return insertRes.insertId;
    });

    const row = await db.queryOne<Omit<Doctor, 'schedules'>>(
      `SELECT doc.*, dept.name AS department_name
       FROM doctors doc JOIN departments dept ON dept.id = doc.department_id
       WHERE doc.id = ?`,
      [createdId]
    );
    const [hydrated] = await attachSchedules([row!]);
    res.status(201).json({ data: hydrated });
  })
);

router.patch(
  '/:id',
  requireAuth,
  requirePermission('doctors.manage'),
  asyncHandler(async (req, res) => {
    const doctorId = Number(req.params.id);
    if (!doctorId) throw new AppError(400, 'INVALID_ID', 'Invalid doctor identifier.');

    const db = getDb();
    const existing = await db.queryOne<Doctor>('SELECT * FROM doctors WHERE id = ?', [doctorId]);
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Doctor not found.');

    const fullName = req.body?.full_name !== undefined ? collapseWhitespace(req.body.full_name) : existing.full_name;
    const specialty = req.body?.specialty !== undefined ? collapseWhitespace(req.body.specialty) : existing.specialty;
    const departmentId = req.body?.department_id !== undefined ? Number(req.body.department_id) : Number(existing.department_id);
    const userId =
      req.body?.user_id !== undefined ? (req.body.user_id ? Number(req.body.user_id) : null) : existing.user_id;
    const nextActive = req.body?.is_active !== undefined ? Boolean(req.body.is_active) : Boolean(existing.is_active);
    const phone =
      req.body?.phone !== undefined ? normalizeEthiopianPhone(req.body.phone) : existing.phone;

    if (!fullName || fullName.length < 2) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Doctor full name is required.');
    }
    if (!specialty || specialty.length < 2) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Specialty is required.');
    }
    if (phone === 'INVALID') {
      throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid Ethiopian phone number or leave blank.');
    }

    if (Boolean(existing.is_active) && !nextActive) {
      const today = getTodayIsoDate();
      const upcoming = await db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM appointments
         WHERE doctor_id = ? AND appointment_date >= ?
         AND status IN ('Scheduled', 'Confirmed', 'Checked In')`,
        [doctorId, today]
      );
      if (Number(upcoming?.cnt || 0) > 0) {
        throw new AppError(
          409,
          'ACTIVE_APPOINTMENTS_EXIST',
          `Cannot deactivate ${existing.full_name} while ${upcoming?.cnt} upcoming active appointment(s) are scheduled.`
        );
      }
    }

    const schedules = req.body?.schedules !== undefined ? validateSchedules(req.body.schedules) : null;

    await db.transaction(async (tx) => {
      await tx.execute(
        `UPDATE doctors
         SET full_name = ?, specialty = ?, department_id = ?, user_id = ?, phone = ?, is_active = ?, updated_at = ?
         WHERE id = ?`,
        [fullName, specialty, departmentId, userId, phone, nextActive ? 1 : 0, getNowIsoDateTime(), doctorId]
      );

      if (schedules) {
        await tx.execute('DELETE FROM doctor_schedules WHERE doctor_id = ?', [doctorId]);
        for (const s of schedules) {
          await tx.execute(
            `INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time, is_available)
             VALUES (?, ?, ?, ?, ?)`,
            [doctorId, s.day_of_week, s.start_time, s.end_time, s.is_available ? 1 : 0]
          );
        }
      }

      await logActivity(tx, {
        userId: req.authUser!.id,
        actionType: Boolean(existing.is_active) !== nextActive ? 'DOCTOR_STATUS_CHANGED' : 'DOCTOR_UPDATED',
        entityType: 'doctor',
        entityId: existing.doctor_code,
        summary: `Updated ${fullName} (${existing.doctor_code}) — Status: ${nextActive ? 'Active' : 'Inactive'}`,
        ipAddress: req.ip ?? null,
      });
    });

    const row = await db.queryOne<Omit<Doctor, 'schedules'>>(
      `SELECT doc.*, dept.name AS department_name
       FROM doctors doc JOIN departments dept ON dept.id = doc.department_id
       WHERE doc.id = ?`,
      [doctorId]
    );
    const [hydrated] = await attachSchedules([row!]);
    res.json({ data: hydrated });
  })
);

export default router;
