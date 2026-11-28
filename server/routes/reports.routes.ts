import { Router } from 'express';
import { getDb } from '../db/adapter.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';
import { requireAuth } from '../middleware/auth.ts';
import { requirePermission } from '../middleware/rbac.ts';
import { getTodayIsoDate } from '../services/settingsService.ts';

const router = Router();

function getRangeBounds(reqQuery: Record<string, unknown>): { from: string; to: string } {
  const today = getTodayIsoDate();
  const d = new Date(`${today}T00:00:00`);
  d.setDate(d.getDate() - 30);
  const defaultFrom = [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');

  const from = /^\d{4}-\d{2}-\d{2}$/.test(String(reqQuery.from ?? '')) ? String(reqQuery.from) : defaultFrom;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(String(reqQuery.to ?? '')) ? String(reqQuery.to) : today;
  return { from, to };
}

router.get(
  '/overview',
  requireAuth,
  requirePermission('reports.view'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { from, to } = getRangeBounds(req.query);
    const departmentId = req.query.departmentId ? Number(req.query.departmentId) : null;
    const user = req.authUser!;

    const regRow = await db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM patients
       WHERE is_active = 1 AND DATE(registered_at) >= ? AND DATE(registered_at) <= ?`,
      [from, to]
    );

    const apptWhere: string[] = ['a.appointment_date >= ?', 'a.appointment_date <= ?'];
    const apptParams: unknown[] = [from, to];
    if (user.role_code === 'DOCTOR' && user.doctor_id) {
      apptWhere.push('a.doctor_id = ?');
      apptParams.push(user.doctor_id);
    } else if (departmentId) {
      apptWhere.push('a.department_id = ?');
      apptParams.push(departmentId);
    }

    const statusRows = await db.query<{ status: string; cnt: number }>(
      `SELECT a.status, COUNT(*) AS cnt
       FROM appointments a
       WHERE ${apptWhere.join(' AND ')}
       GROUP BY a.status`,
      apptParams
    );

    const statusCounts: Record<string, number> = {
      Scheduled: 0,
      Confirmed: 0,
      'Checked In': 0,
      Completed: 0,
      Cancelled: 0,
      'No Show': 0,
    };
    let totalAppointments = 0;
    for (const r of statusRows) {
      const cnt = Number(r.cnt || 0);
      statusCounts[r.status] = cnt;
      totalAppointments += cnt;
    }

    const deptBreakdown = await db.query<{
      department_id: number;
      department_name: string;
      total: number;
      completed: number;
      cancelled: number;
      no_show: number;
    }>(
      `SELECT d.id AS department_id, d.name AS department_name,
              COUNT(a.id) AS total,
              SUM(CASE WHEN a.status = 'Completed' THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN a.status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelled,
              SUM(CASE WHEN a.status = 'No Show' THEN 1 ELSE 0 END) AS no_show
       FROM departments d
       LEFT JOIN appointments a ON a.department_id = d.id
         AND a.appointment_date >= ? AND a.appointment_date <= ?
         ${user.role_code === 'DOCTOR' && user.doctor_id ? 'AND a.doctor_id = ?' : ''}
       ${departmentId ? 'WHERE d.id = ?' : ''}
       GROUP BY d.id, d.name
       ORDER BY total DESC, d.name ASC`,
      [
        from,
        to,
        ...(user.role_code === 'DOCTOR' && user.doctor_id ? [user.doctor_id] : []),
        ...(departmentId ? [departmentId] : []),
      ]
    );

    const genderBreakdown = await db.query<{ gender: string; cnt: number }>(
      `SELECT gender, COUNT(*) AS cnt FROM patients
       WHERE is_active = 1 AND DATE(registered_at) >= ? AND DATE(registered_at) <= ?
       GROUP BY gender`,
      [from, to]
    );

    res.json({
      data: {
        range: { from, to },
        newRegistrations: Number(regRow?.cnt || 0),
        totalAppointments,
        statusCounts,
        departmentBreakdown: deptBreakdown.map((d) => ({
          department_id: Number(d.department_id),
          department_name: d.department_name,
          total: Number(d.total || 0),
          completed: Number(d.completed || 0),
          cancelled: Number(d.cancelled || 0),
          no_show: Number(d.no_show || 0),
        })),
        genderBreakdown: genderBreakdown.map((g) => ({
          gender: g.gender,
          count: Number(g.cnt || 0),
        })),
      },
    });
  })
);

router.get(
  '/export',
  requireAuth,
  requirePermission('reports.export'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { from, to } = getRangeBounds(req.query);

    const rows = await db.query<{
      department_name: string;
      total: number;
      completed: number;
      cancelled: number;
      no_show: number;
    }>(
      `SELECT d.name AS department_name,
              COUNT(a.id) AS total,
              SUM(CASE WHEN a.status = 'Completed' THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN a.status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelled,
              SUM(CASE WHEN a.status = 'No Show' THEN 1 ELSE 0 END) AS no_show
       FROM departments d
       LEFT JOIN appointments a ON a.department_id = d.id
         AND a.appointment_date >= ? AND a.appointment_date <= ?
       GROUP BY d.id, d.name
       ORDER BY d.name ASC`,
      [from, to]
    );

    const lines = [
      'Department,Total Appointments,Completed,Cancelled,No Show',
      ...rows.map(
        (r) =>
          `"${String(r.department_name).replace(/"/g, '""')}",${Number(r.total || 0)},${Number(r.completed || 0)},${Number(r.cancelled || 0)},${Number(r.no_show || 0)}`
      ),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="bekoji-report-${from}-to-${to}.csv"`);
    res.send(lines.join('\n'));
  })
);

export default router;
