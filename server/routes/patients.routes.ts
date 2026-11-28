import { Router } from 'express';
import { getDb } from '../db/adapter.ts';
import { asyncHandler, AppError } from '../middleware/errorHandler.ts';
import { requireAuth } from '../middleware/auth.ts';
import { requirePermission } from '../middleware/rbac.ts';
import { generatePatientCode } from '../services/idService.ts';
import { logActivity } from '../services/auditService.ts';
import { getNowIsoDateTime, getTodayIsoDate } from '../services/settingsService.ts';
import {
  evaluateDuplicateMatch,
  formatFullName,
  normalizeEthiopianPhone,
  validatePatientInput,
} from '../../shared/validation.ts';
import type { Appointment, DuplicateCandidate, Patient, PatientInput } from '../../shared/types.ts';

const router = Router();

function normalizePatientRow(row: Patient): Patient {
  return {
    ...row,
    id: Number(row.id),
    registered_by: Number(row.registered_by),
    estimated_age_years:
      row.estimated_age_years !== null && row.estimated_age_years !== undefined
        ? Number(row.estimated_age_years)
        : null,
    is_age_estimated: Boolean(row.is_age_estimated),
    is_active: Boolean(row.is_active),
  };
}

async function findDuplicateCandidates(candidate: Partial<PatientInput>, excludeId?: number): Promise<DuplicateCandidate[]> {
  const db = getDb();
  const normalizedPhone = normalizeEthiopianPhone(candidate.phone_number);
  const first = (candidate.first_name ?? '').trim().toLowerCase();
  const father = (candidate.father_name ?? '').trim().toLowerCase();

  const clauses: string[] = [];
  const params: unknown[] = [];

  if (normalizedPhone && normalizedPhone !== 'INVALID') {
    clauses.push('phone_number = ?');
    params.push(normalizedPhone);
  }
  if (first && father) {
    clauses.push('(LOWER(first_name) = ? AND LOWER(father_name) = ?)');
    params.push(first, father);
  } else if (first) {
    clauses.push('LOWER(first_name) = ?');
    params.push(first);
  }

  if (clauses.length === 0) return [];

  let sql = `SELECT * FROM patients WHERE is_active = 1 AND (${clauses.join(' OR ')})`;
  if (excludeId) {
    sql += ' AND id != ?';
    params.push(excludeId);
  }
  sql += ' LIMIT 25';

  const rows = await db.query<Patient>(sql, params);
  const matches: DuplicateCandidate[] = [];
  for (const row of rows) {
    const match = evaluateDuplicateMatch(normalizePatientRow(row), candidate);
    if (match) matches.push(match);
  }
  return matches.slice(0, 5);
}

router.get(
  '/',
  requireAuth,
  requirePermission('patients.read'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const user = req.authUser!;

    const q = String(req.query.q ?? '').trim().toLowerCase();
    const gender = String(req.query.gender ?? '').trim();
    const from = String(req.query.from ?? '').trim();
    const to = String(req.query.to ?? '').trim();
    const sort = String(req.query.sort ?? 'registered_at_desc');
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const offset = (page - 1) * limit;

    const where: string[] = ['p.is_active = 1'];
    const params: unknown[] = [];

    if (user.role_code === 'DOCTOR' && user.doctor_id) {
      where.push('EXISTS (SELECT 1 FROM appointments a WHERE a.patient_id = p.id AND a.doctor_id = ?)');
      params.push(user.doctor_id);
    }

    if (q) {
      const normalizedQueryPhone = normalizeEthiopianPhone(q);
      const likeTerm = `%${q}%`;
      if (normalizedQueryPhone && normalizedQueryPhone !== 'INVALID') {
        where.push(
          `(LOWER(p.patient_code) LIKE ? OR LOWER(p.first_name) LIKE ? OR LOWER(p.father_name) LIKE ? OR LOWER(COALESCE(p.grandfather_name, '')) LIKE ? OR LOWER(COALESCE(p.phone_number, '')) LIKE ? OR p.phone_number = ?)`
        );
        params.push(likeTerm, likeTerm, likeTerm, likeTerm, likeTerm, normalizedQueryPhone);
      } else {
        where.push(
          `(LOWER(p.patient_code) LIKE ? OR LOWER(p.first_name) LIKE ? OR LOWER(p.father_name) LIKE ? OR LOWER(COALESCE(p.grandfather_name, '')) LIKE ? OR LOWER(COALESCE(p.phone_number, '')) LIKE ? OR LOWER(p.woreda) LIKE ?)`
        );
        params.push(likeTerm, likeTerm, likeTerm, likeTerm, likeTerm, likeTerm);
      }
    }

    if (gender === 'Male' || gender === 'Female') {
      where.push('p.gender = ?');
      params.push(gender);
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
      where.push('DATE(p.registered_at) >= ?');
      params.push(from);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      where.push('DATE(p.registered_at) <= ?');
      params.push(to);
    }

    const orderMap: Record<string, string> = {
      registered_at_desc: 'p.registered_at DESC, p.id DESC',
      registered_at_asc: 'p.registered_at ASC, p.id ASC',
      name_asc: 'p.first_name ASC, p.father_name ASC',
      code_asc: 'p.patient_code ASC',
    };
    const orderBy = orderMap[sort] ?? orderMap.registered_at_desc;
    const whereSql = where.join(' AND ');

    const countRow = await db.queryOne<{ total: number }>(
      `SELECT COUNT(*) AS total FROM patients p WHERE ${whereSql}`,
      params
    );

    const rows = await db.query<Patient>(
      `SELECT p.*, u.full_name AS registered_by_name
       FROM patients p
       LEFT JOIN users u ON u.id = p.registered_by
       WHERE ${whereSql}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const total = Number(countRow?.total || 0);
    res.json({
      data: rows.map(normalizePatientRow),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  })
);

router.post(
  '/check-duplicates',
  requireAuth,
  requirePermission('patients.create'),
  asyncHandler(async (req, res) => {
    const candidates = await findDuplicateCandidates(req.body ?? {});
    res.json({ data: { candidates } });
  })
);

router.post(
  '/',
  requireAuth,
  requirePermission('patients.create'),
  asyncHandler(async (req, res) => {
    const validation = validatePatientInput(req.body ?? {}, getTodayIsoDate());
    if (!validation.valid || !validation.sanitized) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Please fix the highlighted patient registration fields.', {
        fields: validation.errors,
      });
    }

    const input = validation.sanitized;
    const candidates = await findDuplicateCandidates(input);
    if (candidates.length > 0 && !input.confirmDuplicateOverride) {
      throw new AppError(
        409,
        'DUPLICATE_SUSPECTED',
        'A patient with matching details already exists. Review matching records before registering.',
        { candidates }
      );
    }

    const db = getDb();
    const user = req.authUser!;

    const createdId = await db.transaction(async (tx) => {
      const patientCode = await generatePatientCode(tx);
      const nowDt = getNowIsoDateTime();
      const resInsert = await tx.execute(
        `INSERT INTO patients (
          patient_code, first_name, father_name, grandfather_name, gender,
          date_of_birth, estimated_age_years, is_age_estimated, phone_number,
          region, zone_or_city, woreda, kebele_or_address,
          emergency_contact_name, emergency_contact_phone, is_active, registered_by, registered_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
        [
          patientCode,
          input.first_name,
          input.father_name,
          input.grandfather_name ?? null,
          input.gender,
          input.date_of_birth ?? null,
          input.estimated_age_years ?? null,
          input.is_age_estimated ? 1 : 0,
          input.phone_number ?? null,
          input.region,
          input.zone_or_city,
          input.woreda,
          input.kebele_or_address ?? null,
          input.emergency_contact_name ?? null,
          input.emergency_contact_phone ?? null,
          user.id,
          nowDt,
          nowDt,
        ]
      );

      const fullName = formatFullName(input.first_name, input.father_name, input.grandfather_name);
      await logActivity(tx, {
        userId: user.id,
        actionType:
          candidates.length > 0 && input.confirmDuplicateOverride
            ? 'PATIENT_DUPLICATE_OVERRIDE'
            : 'PATIENT_CREATED',
        entityType: 'patient',
        entityId: patientCode,
        summary: `Registered patient ${fullName} (${patientCode})`,
        metadata:
          candidates.length > 0
            ? { overriddenCandidateCodes: candidates.map((c) => c.patient_code) }
            : null,
        ipAddress: req.ip ?? null,
      });

      return resInsert.insertId;
    });

    const created = await db.queryOne<Patient>(
      `SELECT p.*, u.full_name AS registered_by_name
       FROM patients p
       LEFT JOIN users u ON u.id = p.registered_by
       WHERE p.id = ?`,
      [createdId]
    );

    res.status(201).json({ data: normalizePatientRow(created!) });
  })
);

router.get(
  '/:id',
  requireAuth,
  requirePermission('patients.read'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const patientId = Number(req.params.id);
    if (!patientId) throw new AppError(400, 'INVALID_ID', 'Invalid patient identifier.');

    const patient = await db.queryOne<Patient>(
      `SELECT p.*, u.full_name AS registered_by_name
       FROM patients p
       LEFT JOIN users u ON u.id = p.registered_by
       WHERE p.id = ?`,
      [patientId]
    );
    if (!patient) throw new AppError(404, 'NOT_FOUND', 'Patient record not found.');

    const user = req.authUser!;
    if (user.role_code === 'DOCTOR' && user.doctor_id) {
      const assigned = await db.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM appointments WHERE patient_id = ? AND doctor_id = ?',
        [patientId, user.doctor_id]
      );
      if (Number(assigned?.cnt || 0) === 0) {
        throw new AppError(403, 'FORBIDDEN', 'You may only view patients scheduled with you.');
      }
    }

    const appointments = await db.query<Appointment>(
      `SELECT a.*, d.name AS department_name, doc.full_name AS doctor_name, doc.specialty AS doctor_specialty
       FROM appointments a
       JOIN departments d ON d.id = a.department_id
       JOIN doctors doc ON doc.id = a.doctor_id
       WHERE a.patient_id = ?
       ORDER BY a.appointment_date DESC, a.appointment_time DESC`,
      [patientId]
    );

    res.json({
      data: {
        patient: normalizePatientRow(patient),
        appointments,
      },
    });
  })
);

router.patch(
  '/:id',
  requireAuth,
  requirePermission('patients.update'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const patientId = Number(req.params.id);
    if (!patientId) throw new AppError(400, 'INVALID_ID', 'Invalid patient identifier.');

    const existing = await db.queryOne<Patient>('SELECT * FROM patients WHERE id = ?', [patientId]);
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Patient record not found.');

    const validation = validatePatientInput(req.body ?? {}, getTodayIsoDate());
    if (!validation.valid || !validation.sanitized) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Please fix the highlighted patient fields.', {
        fields: validation.errors,
      });
    }

    const input = validation.sanitized;
    const nowDt = getNowIsoDateTime();
    await db.execute(
      `UPDATE patients SET
        first_name = ?, father_name = ?, grandfather_name = ?, gender = ?,
        date_of_birth = ?, estimated_age_years = ?, is_age_estimated = ?,
        phone_number = ?, region = ?, zone_or_city = ?, woreda = ?, kebele_or_address = ?,
        emergency_contact_name = ?, emergency_contact_phone = ?, updated_at = ?
       WHERE id = ?`,
      [
        input.first_name,
        input.father_name,
        input.grandfather_name ?? null,
        input.gender,
        input.date_of_birth ?? null,
        input.estimated_age_years ?? null,
        input.is_age_estimated ? 1 : 0,
        input.phone_number ?? null,
        input.region,
        input.zone_or_city,
        input.woreda,
        input.kebele_or_address ?? null,
        input.emergency_contact_name ?? null,
        input.emergency_contact_phone ?? null,
        nowDt,
        patientId,
      ]
    );

    await logActivity(db, {
      userId: req.authUser!.id,
      actionType: 'PATIENT_UPDATED',
      entityType: 'patient',
      entityId: existing.patient_code,
      summary: `Updated patient record ${formatFullName(input.first_name, input.father_name, input.grandfather_name)} (${existing.patient_code})`,
      ipAddress: req.ip ?? null,
    });

    const updated = await db.queryOne<Patient>(
      `SELECT p.*, u.full_name AS registered_by_name
       FROM patients p
       LEFT JOIN users u ON u.id = p.registered_by
       WHERE p.id = ?`,
      [patientId]
    );
    res.json({ data: normalizePatientRow(updated!) });
  })
);

router.post(
  '/:id/print-card',
  requireAuth,
  requirePermission('patients.print_card'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const patientId = Number(req.params.id);
    const patient = await db.queryOne<Patient>('SELECT * FROM patients WHERE id = ?', [patientId]);
    if (!patient) throw new AppError(404, 'NOT_FOUND', 'Patient not found.');

    await logActivity(db, {
      userId: req.authUser!.id,
      actionType: 'PATIENT_CARD_PRINTED',
      entityType: 'patient',
      entityId: patient.patient_code,
      summary: `Printed registration card for ${formatFullName(patient.first_name, patient.father_name, patient.grandfather_name)} (${patient.patient_code})`,
      ipAddress: req.ip ?? null,
    });

    res.json({ data: { logged: true } });
  })
);

export default router;
