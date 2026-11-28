import { Router } from 'express';
import { getDb } from '../db/adapter.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';
import { requireAuth } from '../middleware/auth.ts';
import { requirePermission } from '../middleware/rbac.ts';
import { getTodayIsoDate } from '../services/settingsService.ts';
import type { ActivityLog, Appointment, Patient } from '../../shared/types.ts';

const router = Router();

router.get(
  '/summary',
  requireAuth,
  requirePermission('dashboard.view'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const today = getTodayIsoDate();
    const user = req.authUser!;
    const isDoctorScoped = user.role_code === 'DOCTOR' && user.doctor_id !== null;
    const doctorFilterSql = isDoctorScoped ? ' AND a.doctor_id = ?' : '';
    const doctorParams = isDoctorScoped ? [user.doctor_id] : [];

    const totalPatientsRow = isDoctorScoped
      ? await db.queryOne<{ cnt: number }>(
          'SELECT COUNT(DISTINCT patient_id) AS cnt FROM appointments WHERE doctor_id = ?',
          [user.doctor_id]
        )
      : await db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM patients WHERE is_active = 1');

    const todayApptsRow = await db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM appointments a WHERE a.appointment_date = ?${doctorFilterSql}`,
      [today, ...doctorParams]
    );

    const upcomingRow = await db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM appointments a
       WHERE a.appointment_date > ? AND a.status IN ('Scheduled', 'Confirmed')${doctorFilterSql}`,
      [today, ...doctorParams]
    );

    const completedTodayRow = await db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM appointments a
       WHERE a.appointment_date = ? AND a.status = 'Completed'${doctorFilterSql}`,
      [today, ...doctorParams]
    );

    const cancelledTodayRow = await db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM appointments a
       WHERE a.appointment_date = ? AND a.status IN ('Cancelled', 'No Show')${doctorFilterSql}`,
      [today, ...doctorParams]
    );

    const todaySchedule = await db.query<Appointment>(
      `SELECT a.*,
              p.patient_code,
              p.first_name, p.father_name, p.grandfather_name,
              p.phone_number AS patient_phone, p.gender AS patient_gender,
              d.name AS department_name,
              doc.full_name AS doctor_name, doc.specialty AS doctor_specialty
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       JOIN departments d ON d.id = a.department_id
       JOIN doctors doc ON doc.id = a.doctor_id
       WHERE a.appointment_date = ?${doctorFilterSql}
       ORDER BY a.appointment_time ASC
       LIMIT 12`,
      [today, ...doctorParams]
    );

    const formattedSchedule = todaySchedule.map((row: Appointment & { first_name?: string; father_name?: string; grandfather_name?: string | null }) => ({
      ...row,
      patient_name: [row.first_name, row.father_name, row.grandfather_name].filter(Boolean).join(' '),
    }));

    const recentPatients = isDoctorScoped
      ? await db.query<Patient>(
          `SELECT DISTINCT p.*, u.full_name AS registered_by_name
           FROM patients p
           JOIN appointments a ON a.patient_id = p.id
           LEFT JOIN users u ON u.id = p.registered_by
           WHERE a.doctor_id = ?
           ORDER BY p.registered_at DESC
           LIMIT 6`,
          [user.doctor_id]
        )
      : await db.query<Patient>(
          `SELECT p.*, u.full_name AS registered_by_name
           FROM patients p
           LEFT JOIN users u ON u.id = p.registered_by
           WHERE p.is_active = 1
           ORDER BY p.registered_at DESC
           LIMIT 6`
        );

    const recentLogs = await db.query<ActivityLog>(
      `SELECT l.*, u.full_name AS user_name
       FROM activity_logs l
       LEFT JOIN users u ON u.id = l.user_id
       ORDER BY l.created_at DESC
       LIMIT 8`
    );

    res.json({
      data: {
        stats: {
          totalPatients: Number(totalPatientsRow?.cnt || 0),
          todayAppointments: Number(todayApptsRow?.cnt || 0),
          upcomingAppointments: Number(upcomingRow?.cnt || 0),
          completedToday: Number(completedTodayRow?.cnt || 0),
          cancelledToday: Number(cancelledTodayRow?.cnt || 0),
        },
        todaySchedule: formattedSchedule,
        recentPatients: recentPatients.map((p) => ({
          ...p,
          is_age_estimated: Boolean(p.is_age_estimated),
          is_active: Boolean(p.is_active),
        })),
        recentLogs: recentLogs.map((l) => ({
          ...l,
          metadata_json:
            typeof l.metadata_json === 'string' && l.metadata_json
              ? JSON.parse(l.metadata_json)
              : l.metadata_json,
        })),
      },
    });
  })
);

export default router;
