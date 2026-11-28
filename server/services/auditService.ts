import type { DbExecutor } from '../db/adapter.ts';

export interface AuditEntryInput {
  userId: number | null;
  actionType: string;
  entityType: string;
  entityId?: string | number | null;
  summary: string;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

export async function logActivity(db: DbExecutor, entry: AuditEntryInput): Promise<void> {
  try {
    await db.execute(
      `INSERT INTO activity_logs (user_id, action_type, entity_type, entity_id, summary, metadata_json, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.userId,
        entry.actionType,
        entry.entityType,
        entry.entityId !== undefined && entry.entityId !== null ? String(entry.entityId) : null,
        entry.summary.slice(0, 255),
        entry.metadata ? JSON.stringify(entry.metadata) : null,
        entry.ipAddress ?? null,
      ]
    );
  } catch (err) {
    console.error('Audit log error:', err);
  }
}
