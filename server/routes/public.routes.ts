import { Router } from 'express';
import { getDb } from '../db/adapter.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';
import { getSystemSettings } from '../services/settingsService.ts';

const router = Router();

router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const db = getDb();
    const settings = await getSystemSettings();

    const departments = await db.query<{
      id: number;
      department_code: string;
      name: string;
      description: string | null;
      active_doctors: number;
    }>(
      `SELECT d.id, d.department_code, d.name, d.description,
              SUM(CASE WHEN doc.is_active = 1 THEN 1 ELSE 0 END) AS active_doctors
       FROM departments d
       LEFT JOIN doctors doc ON doc.department_id = d.id
       WHERE d.is_active = 1
       GROUP BY d.id, d.department_code, d.name, d.description
       ORDER BY d.id ASC`
    );

    const docCountRow = await db.queryOne<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM doctors WHERE is_active = 1'
    );

    res.json({
      data: {
        hospitalName: settings.hospital_name,
        hospitalLocation: settings.hospital_location,
        clinicOpenTime: settings.clinic_open_time,
        clinicCloseTime: settings.clinic_close_time,
        lunchBreakStart: settings.lunch_break_start,
        lunchBreakEnd: settings.lunch_break_end,
        activeDoctorsCount: Number(docCountRow?.cnt || 0),
        departments: departments.map((d) => ({
          id: Number(d.id),
          department_code: d.department_code,
          name: d.name,
          description: d.description,
          active_doctors: Number(d.active_doctors || 0),
        })),
      },
    });
  })
);

export default router;
