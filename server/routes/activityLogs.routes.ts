import { Router } from 'express';
import { getDb } from '../db/adapter.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';
import { requireAuth } from '../middleware/auth.ts';
import { requirePermission } from '../middleware/rbac.ts';
import type { ActivityLog } from '../../shared/types.ts';

const router = Router();

router.get(
  '/',
  requireAuth,
  requirePermission('audit.view'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const actionType = String(req.query.actionType ?? '').trim();
    const entityType = String(req.query.entityType ?? '').trim();
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 30)));
    const offset = (page - 1) * limit;

    const where: string[] = [];
    const params: unknown[] = [];

    if (actionType && actionType !== 'All') {
      where.push('l.action_type = ?');
      params.push(actionType);
    }
    if (entityType && entityType !== 'All') {
      where.push('l.entity_type = ?');
      params.push(entityType);
    }
    if (q) {
      const likeTerm = `%${q}%`;
      where.push('(LOWER(l.summary) LIKE ? OR LOWER(COALESCE(l.entity_id, "")) LIKE ? OR LOWER(COALESCE(u.full_name, "")) LIKE ?)');
      params.push(likeTerm, likeTerm, likeTerm);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRow = await db.queryOne<{ total: number }>(
      `SELECT COUNT(*) AS total FROM activity_logs l LEFT JOIN users u ON u.id = l.user_id ${whereSql}`,
      params
    );

    const rows = await db.query<ActivityLog>(
      `SELECT l.*, u.full_name AS user_name, r.name AS user_role
       FROM activity_logs l
       LEFT JOIN users u ON u.id = l.user_id
       LEFT JOIN roles r ON r.id = u.role_id
       ${whereSql}
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const total = Number(countRow?.total || 0);
    res.json({
      data: rows.map((l) => ({
        ...l,
        id: Number(l.id),
        metadata_json:
          typeof l.metadata_json === 'string' && l.metadata_json
            ? JSON.parse(l.metadata_json)
            : l.metadata_json,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  })
);

export default router;
