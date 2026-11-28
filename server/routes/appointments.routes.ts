import { Router } from 'express';
import { getDb } from '../db/adapter.ts';
import { asyncHandler, AppError } from '../middleware/errorHandler.ts';
import { requireAuth } from '../middleware/auth.ts';
import { requirePermission } from '../middleware/rbac.ts';
import { generateAppointmentCode } from '../services/idService.ts';
import { logActivity } from '../services/auditService.ts';
import { getNowIsoDateTime, getSystemSettings, getTodayIsoDate } from '../services/settingsService.ts';
import {
  ACTIVE_APPOINTMENT_STATUSES,
  canTransitionStatus,
  generateTimeSlots,
  hasTimeOverlap,
  isPastAppointment,
} from '../../shared/appointmentRules.ts';
import { collapseWhitespace, formatFullName } from '../../shared/validation.ts';
import type { Appointment, AppointmentStatus, DoctorScheduleDay, PermissionCode } from '../../shared/types.ts';

const router = Router();

interface AppointmentRow extends Appointment {
  first_name?: string;
  father_name?: string;
  grandfather_name?: string | null;
}

function formatApptRow(row: AppointmentRow): Appointment {
  const patientName = row.first_name
    ? formatFullName(row.first_name, row.father_name ?? '', row.grandfather_name)
    : row.patient_name;
  return {
    ...row,
    id: Number(row.id),
    patient_id: Number(row.patient_id),
    department_id: Number(row.department_id),
    doctor_id: Number(row.doctor_id),
    duration_minutes: Number(row.duration_minutes),
    created_by: Number(row.created_by),
    patient_name: patientName,
    appointment_time: String(row.appointment_time).slice(0, 5),
  };
}

function getWeekBounds(dateIso: string): { start: string; end: string } {
  const base = new Date(`${dateIso}T00:00:00`);
  const day = base.getDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(base);
  mon.setDate(base.getDate() + diffToMon);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  const toIso = (d: Date) =>
    [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  return { start: toIso(mon), end: toIso(sun) };
}

router.get(
  '/',
  requireAuth,
  requirePermission('appointments.read'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const user = req.authUser!;

    const view = req.query.view === 'weekly' ? 'weekly' : 'daily';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date ?? ''))
      ? String(req.query.date)
      : getTodayIsoDate();
    const doctorId = req.query.doctorId ? Number(req.query.doctorId) : null;
    const departmentId = req.query.departmentId ? Number(req.query.departmentId) : null;
    const status = String(req.query.status ?? '').trim();
    const q = String(req.query.q ?? '').trim().toLowerCase();

    const where: string[] = [];
    const params: unknown[] = [];

    if (view === 'weekly') {
      const bounds = getWeekBounds(date);
      where.push('a.appointment_date >= ? AND a.appointment_date <= ?');
      params.push(bounds.start, bounds.end);
    } else {
      where.push('a.appointment_date = ?');
      params.push(date);
    }

    if (user.role_code === 'DOCTOR' && user.doctor_id) {
      where.push('a.doctor_id = ?');
      params.push(user.doctor_id);
    } else if (doctorId) {
      where.push('a.doctor_id = ?');
      params.push(doctorId);
    }

    if (departmentId) {
      where.push('a.department_id = ?');
      params.push(departmentId);
    }

    if (status && status !== 'All') {
      where.push('a.status = ?');
      params.push(status);
    }

    if (q) {
      const likeTerm = `%${q}%`;
      where.push(
        `(LOWER(a.appointment_code) LIKE ? OR LOWER(p.patient_code) LIKE ? OR LOWER(p.first_name) LIKE ? OR LOWER(p.father_name) LIKE ? OR LOWER(doc.full_name) LIKE ?)`
      );
      params.push(likeTerm, likeTerm, likeTerm, likeTerm, likeTerm);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await db.query<AppointmentRow>(
      `SELECT a.*,
              p.patient_code, p.first_name, p.father_name, p.grandfather_name,
              p.phone_number AS patient_phone, p.gender AS patient_gender,
              d.name AS department_name,
              doc.full_name AS doctor_name, doc.specialty AS doctor_specialty,
              u.full_name AS created_by_name
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       JOIN departments d ON d.id = a.department_id
       JOIN doctors doc ON doc.id = a.doctor_id
       LEFT JOIN users u ON u.id = a.created_by
       ${whereSql}
       ORDER BY a.appointment_date ASC, a.appointment_time ASC`,
      params
    );

    res.json({
      data: rows.map(formatApptRow),
      meta: {
        view,
        date,
        ...(view === 'weekly' ? getWeekBounds(date) : {}),
      },
    });
  })
);

router.get(
  '/available-slots',
  requireAuth,
  requirePermission('appointments.read'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const doctorId = Number(req.query.doctorId);
    const date = String(req.query.date ?? '').trim();
    const excludeAppointmentId = req.query.excludeAppointmentId ? Number(req.query.excludeAppointmentId) : null;

    if (!doctorId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Valid doctorId and date (YYYY-MM-DD) are required.');
    }

    const doctor = await db.queryOne<{ id: number; is_active: number | boolean; full_name: string }>(
      'SELECT id, is_active, full_name FROM doctors WHERE id = ?',
      [doctorId]
    );
    if (!doctor || !doctor.is_active) {
      throw new AppError(404, 'DOCTOR_UNAVAILABLE', 'Selected doctor is inactive or not found.');
    }

    const dayOfWeek = new Date(`${date}T00:00:00`).getDay();
    const schedule = await db.queryOne<DoctorScheduleDay>(
      'SELECT day_of_week, start_time, end_time, is_available FROM doctor_schedules WHERE doctor_id = ? AND day_of_week = ?',
      [doctorId, dayOfWeek]
    );

    const settings = await getSystemSettings();
    const bookedParams: unknown[] = [doctorId, date];
    let bookedSql = `SELECT id, appointment_time, duration_minutes FROM appointments
                     WHERE doctor_id = ? AND appointment_date = ?
                     AND status IN ('Scheduled', 'Confirmed', 'Checked In')`;
    if (excludeAppointmentId) {
      bookedSql += ' AND id != ?';
      bookedParams.push(excludeAppointmentId);
    }
    const bookedSlots = await db.query<{ id: number; appointment_time: string; duration_minutes: number }>(
      bookedSql,
      bookedParams
    );

    const allowBackdate =
      settings.allow_past_appointments === 'true' &&
      req.authUser!.permissions.includes('appointments.backdate');

    const slots = generateTimeSlots({
      date,
      doctorSchedule: schedule
        ? {
            day_of_week: Number(schedule.day_of_week),
            start_time: String(schedule.start_time).slice(0, 5),
            end_time: String(schedule.end_time).slice(0, 5),
            is_available: Boolean(schedule.is_available),
          }
        : null,
      settings,
      bookedSlots,
      allowBackdate,
    });

    res.json({
      data: {
        doctorId,
        doctorName: doctor.full_name,
        date,
        dayOfWeek,
        hasClinicHours: Boolean(schedule && schedule.is_available),
        clinicHours: schedule && schedule.is_available ? `${String(schedule.start_time).slice(0, 5)}–${String(schedule.end_time).slice(0, 5)}` : null,
        slots,
      },
    });
  })
);

router.post(
  '/',
  requireAuth,
  requirePermission('appointments.create'),
  asyncHandler(async (req, res) => {
    const patientId = Number(req.body?.patient_id);
    const departmentId = Number(req.body?.department_id);
    const doctorId = Number(req.body?.doctor_id);
    const appointmentDate = String(req.body?.appointment_date ?? '').trim();
    const appointmentTime = String(req.body?.appointment_time ?? '').trim().slice(0, 5);
    const reasonForVisit = collapseWhitespace(req.body?.reason_for_visit);

    if (!patientId || !departmentId || !doctorId) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Patient, department, and doctor are required.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate) || !/^\d{2}:\d{2}$/.test(appointmentTime)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Valid appointment date and time are required.');
    }
    if (!reasonForVisit || reasonForVisit.length < 3) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Please enter a brief reason for visit (at least 3 characters).');
    }

    const db = getDb();
    const settings = await getSystemSettings();
    const slotDuration = Math.max(10, Number(settings.default_slot_minutes) || 20);
    const allowBackdate =
      settings.allow_past_appointments === 'true' &&
      req.authUser!.permissions.includes('appointments.backdate');

    if (!allowBackdate && isPastAppointment(appointmentDate, appointmentTime)) {
      throw new AppError(
        400,
        'PAST_APPOINTMENT_DISALLOWED',
        'Appointments cannot be scheduled in the past.'
      );
    }

    const createdId = await db.transaction(async (tx) => {
      const patient = await tx.queryOne<{ id: number; patient_code: string; first_name: string; father_name: string; is_active: number }>(
        'SELECT id, patient_code, first_name, father_name, is_active FROM patients WHERE id = ?',
        [patientId]
      );
      if (!patient || !patient.is_active) {
        throw new AppError(404, 'PATIENT_NOT_FOUND', 'Selected patient was not found or is inactive.');
      }

      const dept = await tx.queryOne<{ id: number; name: string; is_active: number }>(
        'SELECT id, name, is_active FROM departments WHERE id = ?',
        [departmentId]
      );
      if (!dept || !dept.is_active) {
        throw new AppError(400, 'DEPARTMENT_INACTIVE', 'Selected department is inactive or does not exist.');
      }

      const doctor = await tx.queryOne<{ id: number; full_name: string; department_id: number; is_active: number }>(
        'SELECT id, full_name, department_id, is_active FROM doctors WHERE id = ?',
        [doctorId]
      );
      if (!doctor || !doctor.is_active || Number(doctor.department_id) !== departmentId) {
        throw new AppError(400, 'DOCTOR_INVALID', 'Selected doctor is inactive or does not belong to this department.');
      }

      const dayOfWeek = new Date(`${appointmentDate}T00:00:00`).getDay();
      const schedule = await tx.queryOne<DoctorScheduleDay>(
        'SELECT day_of_week, start_time, end_time, is_available FROM doctor_schedules WHERE doctor_id = ? AND day_of_week = ?',
        [doctorId, dayOfWeek]
      );

      const validSlots = generateTimeSlots({
        date: appointmentDate,
        doctorSchedule: schedule
          ? {
              day_of_week: Number(schedule.day_of_week),
              start_time: String(schedule.start_time).slice(0, 5),
              end_time: String(schedule.end_time).slice(0, 5),
              is_available: Boolean(schedule.is_available),
            }
          : null,
        settings,
        bookedSlots: [],
        allowBackdate,
      });

      const matchingSlot = validSlots.find((s) => s.time === appointmentTime);
      if (!matchingSlot || matchingSlot.status === 'lunch') {
        throw new AppError(
          400,
          'OUTSIDE_CLINIC_HOURS',
          `${doctor.full_name} is not available at ${appointmentTime} on ${appointmentDate}.`
        );
      }

      const activeExisting = await tx.query<{ appointment_time: string; duration_minutes: number }>(
        `SELECT appointment_time, duration_minutes FROM appointments
         WHERE doctor_id = ? AND appointment_date = ?
         AND status IN ('Scheduled', 'Confirmed', 'Checked In') FOR UPDATE`,
        [doctorId, appointmentDate]
      );

      const hasConflict = activeExisting.some((existing) =>
        hasTimeOverlap(
          appointmentTime,
          slotDuration,
          String(existing.appointment_time).slice(0, 5),
          Number(existing.duration_minutes) || slotDuration
        )
      );

      if (hasConflict) {
        throw new AppError(
          409,
          'SLOT_CONFLICT',
          `${doctor.full_name} already has an appointment booked at ${appointmentTime}. Please choose another time slot.`
        );
      }

      const apptCode = await generateAppointmentCode(tx, appointmentDate);
      const nowDt = getNowIsoDateTime();
      const insertRes = await tx.execute(
        `INSERT INTO appointments (
          appointment_code, patient_id, department_id, doctor_id,
          appointment_date, appointment_time, duration_minutes, reason_for_visit,
          status, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled', ?, ?, ?)`,
        [
          apptCode,
          patientId,
          departmentId,
          doctorId,
          appointmentDate,
          appointmentTime,
          slotDuration,
          reasonForVisit,
          req.authUser!.id,
          nowDt,
          nowDt,
        ]
      );

      await logActivity(tx, {
        userId: req.authUser!.id,
        actionType: 'APPOINTMENT_CREATED',
        entityType: 'appointment',
        entityId: apptCode,
        summary: `Booked ${apptCode} for ${patient.first_name} ${patient.father_name} with ${doctor.full_name} on ${appointmentDate} at ${appointmentTime}`,
        ipAddress: req.ip ?? null,
      });

      return insertRes.insertId;
    });

    const created = await db.queryOne<AppointmentRow>(
      `SELECT a.*, p.patient_code, p.first_name, p.father_name, p.grandfather_name,
              p.phone_number AS patient_phone, p.gender AS patient_gender,
              d.name AS department_name, doc.full_name AS doctor_name, doc.specialty AS doctor_specialty
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       JOIN departments d ON d.id = a.department_id
       JOIN doctors doc ON doc.id = a.doctor_id
       WHERE a.id = ?`,
      [createdId]
    );

    res.status(201).json({ data: formatApptRow(created!) });
  })
);

router.patch(
  '/:id/reschedule',
  requireAuth,
  requirePermission('appointments.reschedule'),
  asyncHandler(async (req, res) => {
    const apptId = Number(req.params.id);
    const newDate = String(req.body?.appointment_date ?? '').trim();
    const newTime = String(req.body?.appointment_time ?? '').trim().slice(0, 5);
    const newDoctorId = req.body?.doctor_id ? Number(req.body.doctor_id) : null;

    if (!apptId || !/^\d{4}-\d{2}-\d{2}$/.test(newDate) || !/^\d{2}:\d{2}$/.test(newTime)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Valid appointment date and time are required.');
    }

    const db = getDb();
    const settings = await getSystemSettings();
    const allowBackdate =
      settings.allow_past_appointments === 'true' &&
      req.authUser!.permissions.includes('appointments.backdate');

    if (!allowBackdate && isPastAppointment(newDate, newTime)) {
      throw new AppError(400, 'PAST_APPOINTMENT_DISALLOWED', 'Cannot reschedule an appointment into the past.');
    }

    await db.transaction(async (tx) => {
      const existing = await tx.queryOne<Appointment>(
        'SELECT * FROM appointments WHERE id = ? FOR UPDATE',
        [apptId]
      );
      if (!existing) throw new AppError(404, 'NOT_FOUND', 'Appointment not found.');
      if (!['Scheduled', 'Confirmed'].includes(existing.status)) {
        throw new AppError(
          400,
          'INVALID_STATE',
          `Only Scheduled or Confirmed appointments can be rescheduled (current: ${existing.status}).`
        );
      }

      const targetDoctorId = newDoctorId ?? Number(existing.doctor_id);
      const doctor = await tx.queryOne<{ id: number; full_name: string; department_id: number; is_active: number }>(
        'SELECT id, full_name, department_id, is_active FROM doctors WHERE id = ?',
        [targetDoctorId]
      );
      if (!doctor || !doctor.is_active) {
        throw new AppError(400, 'DOCTOR_UNAVAILABLE', 'Selected doctor is inactive.');
      }

      const dayOfWeek = new Date(`${newDate}T00:00:00`).getDay();
      const schedule = await tx.queryOne<DoctorScheduleDay>(
        'SELECT day_of_week, start_time, end_time, is_available FROM doctor_schedules WHERE doctor_id = ? AND day_of_week = ?',
        [targetDoctorId, dayOfWeek]
      );
      if (!schedule || !schedule.is_available) {
        throw new AppError(400, 'OUTSIDE_CLINIC_HOURS', `${doctor.full_name} does not have clinic hours on this day.`);
      }

      const slotDuration = Number(existing.duration_minutes) || 20;
      const activeOther = await tx.query<{ appointment_time: string; duration_minutes: number }>(
        `SELECT appointment_time, duration_minutes FROM appointments
         WHERE doctor_id = ? AND appointment_date = ? AND id != ?
         AND status IN ('Scheduled', 'Confirmed', 'Checked In') FOR UPDATE`,
        [targetDoctorId, newDate, apptId]
      );

      const hasConflict = activeOther.some((item) =>
        hasTimeOverlap(
          newTime,
          slotDuration,
          String(item.appointment_time).slice(0, 5),
          Number(item.duration_minutes) || slotDuration
        )
      );
      if (hasConflict) {
        throw new AppError(
          409,
          'SLOT_CONFLICT',
          `${doctor.full_name} already has an active appointment at ${newTime} on ${newDate}.`
        );
      }

      await tx.execute(
        `UPDATE appointments
         SET doctor_id = ?, department_id = ?, appointment_date = ?, appointment_time = ?,
             status = 'Scheduled', updated_by = ?, updated_at = ?
         WHERE id = ?`,
        [
          targetDoctorId,
          doctor.department_id,
          newDate,
          newTime,
          req.authUser!.id,
          getNowIsoDateTime(),
          apptId,
        ]
      );

      await logActivity(tx, {
        userId: req.authUser!.id,
        actionType: 'APPOINTMENT_RESCHEDULED',
        entityType: 'appointment',
        entityId: existing.appointment_code,
        summary: `Rescheduled ${existing.appointment_code} from ${existing.appointment_date} ${String(existing.appointment_time).slice(0, 5)} to ${newDate} ${newTime}`,
        ipAddress: req.ip ?? null,
      });
    });

    const updated = await db.queryOne<AppointmentRow>(
      `SELECT a.*, p.patient_code, p.first_name, p.father_name, p.grandfather_name,
              p.phone_number AS patient_phone, p.gender AS patient_gender,
              d.name AS department_name, doc.full_name AS doctor_name, doc.specialty AS doctor_specialty
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       JOIN departments d ON d.id = a.department_id
       JOIN doctors doc ON doc.id = a.doctor_id
       WHERE a.id = ?`,
      [apptId]
    );
    res.json({ data: formatApptRow(updated!) });
  })
);

router.patch(
  '/:id/status',
  requireAuth,
  asyncHandler(async (req, res) => {
    const apptId = Number(req.params.id);
    const nextStatus = String(req.body?.status ?? '') as AppointmentStatus;
    const cancellationReason = collapseWhitespace(req.body?.cancellation_reason);

    const statusPermissionMap: Partial<Record<AppointmentStatus, PermissionCode>> = {
      Confirmed: 'appointments.reschedule',
      'Checked In': 'appointments.checkin',
      Completed: 'appointments.complete',
      Cancelled: 'appointments.cancel',
      'No Show': 'appointments.noshow',
    };

    const requiredPerm = statusPermissionMap[nextStatus];
    if (!requiredPerm) {
      throw new AppError(400, 'INVALID_STATUS', 'Unsupported target appointment status.');
    }
    if (!req.authUser!.permissions.includes(requiredPerm)) {
      throw new AppError(403, 'FORBIDDEN', `You do not have permission to mark appointments as ${nextStatus}.`);
    }

    if (nextStatus === 'Cancelled' && cancellationReason.length < 3) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Please provide a brief cancellation reason.');
    }

    const db = getDb();
    const existing = await db.queryOne<Appointment>('SELECT * FROM appointments WHERE id = ?', [apptId]);
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Appointment not found.');

    if (req.authUser!.role_code === 'DOCTOR' && req.authUser!.doctor_id !== Number(existing.doctor_id)) {
      throw new AppError(403, 'FORBIDDEN', 'Doctors may only update their own assigned appointments.');
    }

    if (!canTransitionStatus(existing.status, nextStatus)) {
      throw new AppError(
        400,
        'INVALID_TRANSITION',
        `Cannot change appointment status from "${existing.status}" to "${nextStatus}".`
      );
    }

    const nowDt = getNowIsoDateTime();
    await db.execute(
      `UPDATE appointments SET
        status = ?,
        cancellation_reason = CASE WHEN ? = 'Cancelled' THEN ? ELSE cancellation_reason END,
        checked_in_at = CASE WHEN ? = 'Checked In' THEN ? ELSE checked_in_at END,
        completed_at = CASE WHEN ? = 'Completed' THEN ? ELSE completed_at END,
        updated_by = ?,
        updated_at = ?
       WHERE id = ?`,
      [
        nextStatus,
        nextStatus,
        cancellationReason || null,
        nextStatus,
        nowDt,
        nextStatus,
        nowDt,
        req.authUser!.id,
        nowDt,
        apptId,
      ]
    );

    await logActivity(db, {
      userId: req.authUser!.id,
      actionType: nextStatus === 'Cancelled' ? 'APPOINTMENT_CANCELLED' : 'APPOINTMENT_STATUS_CHANGED',
      entityType: 'appointment',
      entityId: existing.appointment_code,
      summary: `Changed ${existing.appointment_code} from ${existing.status} to ${nextStatus}${cancellationReason ? ` (${cancellationReason})` : ''}`,
      ipAddress: req.ip ?? null,
    });

    const updated = await db.queryOne<AppointmentRow>(
      `SELECT a.*, p.patient_code, p.first_name, p.father_name, p.grandfather_name,
              p.phone_number AS patient_phone, p.gender AS patient_gender,
              d.name AS department_name, doc.full_name AS doctor_name, doc.specialty AS doctor_specialty
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       JOIN departments d ON d.id = a.department_id
       JOIN doctors doc ON doc.id = a.doctor_id
       WHERE a.id = ?`,
      [apptId]
    );
    res.json({ data: formatApptRow(updated!) });
  })
);

export default router;
