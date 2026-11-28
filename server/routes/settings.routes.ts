import { Router } from 'express';
import { getDb } from '../db/adapter.ts';
import { asyncHandler, AppError } from '../middleware/errorHandler.ts';
import { requireAuth } from '../middleware/auth.ts';
import { requirePermission } from '../middleware/rbac.ts';
import { getNowIsoDateTime, getSystemSettings } from '../services/settingsService.ts';
import { logActivity } from '../services/auditService.ts';
import { collapseWhitespace } from '../../shared/validation.ts';

const router = Router();

router.get(
  '/',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const settings = await getSystemSettings();
    res.json({ data: settings });
  })
);

router.patch(
  '/',
  requireAuth,
  requirePermission('settings.manage'),
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const allowedKeys = [
      'hospital_name',
      'hospital_location',
      'clinic_open_time',
      'clinic_close_time',
      'lunch_break_start',
      'lunch_break_end',
      'default_slot_minutes',
      'allow_past_appointments',
      'date_format',
      'time_format',
    ];

    if (body.clinic_open_time && body.clinic_close_time && body.clinic_close_time <= body.clinic_open_time) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Clinic closing time must be after opening time.');
    }
    if (body.default_slot_minutes && !['15', '20', '30'].includes(String(body.default_slot_minutes))) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Default slot minutes must be 15, 20, or 30.');
    }

    const db = getDb();
    const nowDt = getNowIsoDateTime();
    await db.transaction(async (tx) => {
      for (const key of allowedKeys) {
        if (body[key] === undefined) continue;
        const val = collapseWhitespace(String(body[key]));
        if (!val) continue;

        const exists = await tx.queryOne<{ setting_key: string }>(
          'SELECT setting_key FROM system_settings WHERE setting_key = ?',
          [key]
        );
        if (exists) {
          await tx.execute(
            'UPDATE system_settings SET setting_value = ?, updated_by = ?, updated_at = ? WHERE setting_key = ?',
            [val, req.authUser!.id, nowDt, key]
          );
        } else {
          await tx.execute(
            'INSERT INTO system_settings (setting_key, setting_value, updated_by, updated_at) VALUES (?, ?, ?, ?)',
            [key, val, req.authUser!.id, nowDt]
          );
        }
      }

      await logActivity(tx, {
        userId: req.authUser!.id,
        actionType: 'SETTINGS_UPDATED',
        entityType: 'settings',
        entityId: 'system',
        summary: `${req.authUser!.full_name} updated hospital system settings`,
        ipAddress: req.ip ?? null,
      });
    });

    const updated = await getSystemSettings();
    res.json({ data: updated });
  })
);

export default router;
