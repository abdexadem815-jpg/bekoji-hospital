import { getDb } from '../db/adapter.ts';
import type { AuthUser, PermissionCode, RoleCode } from '../../shared/types.ts';

interface UserRow {
  id: number;
  staff_code: string;
  full_name: string;
  username: string;
  email: string | null;
  phone: string | null;
  password_hash: string;
  role_id: number;
  role_code: RoleCode;
  role_name: string;
  is_active: number | boolean;
  last_login_at: string | null;
  created_at: string;
}

export async function getUserWithPermissionsById(userId: number): Promise<AuthUser | null> {
  const db = getDb();
  const row = await db.queryOne<UserRow>(
    `SELECT u.id, u.staff_code, u.full_name, u.username, u.email, u.phone,
            u.role_id, r.code AS role_code, r.name AS role_name,
            u.is_active, u.last_login_at, u.created_at
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.id = ?`,
    [userId]
  );

  if (!row) return null;

  const permRows = await db.query<{ code: PermissionCode }>(
    `SELECT p.code
     FROM role_permissions rp
     JOIN permissions p ON p.id = rp.permission_id
     WHERE rp.role_id = ?`,
    [row.role_id]
  );

  const doctorRow = await db.queryOne<{ id: number }>(
    'SELECT id FROM doctors WHERE user_id = ? AND is_active = 1',
    [row.id]
  );

  return {
    id: Number(row.id),
    staff_code: row.staff_code,
    full_name: row.full_name,
    username: row.username,
    email: row.email,
    phone: row.phone,
    role_id: Number(row.role_id),
    role_code: row.role_code,
    role_name: row.role_name,
    doctor_id: doctorRow ? Number(doctorRow.id) : null,
    permissions: permRows.map((p) => p.code),
    is_active: Boolean(row.is_active),
    last_login_at: row.last_login_at,
    created_at: row.created_at,
  };
}

export async function getLoginCandidate(identifier: string): Promise<(UserRow & { password_hash: string }) | null> {
  const db = getDb();
  const normalized = identifier.trim().toLowerCase();
  return db.queryOne<UserRow & { password_hash: string }>(
    `SELECT u.id, u.staff_code, u.full_name, u.username, u.email, u.phone, u.password_hash,
            u.role_id, r.code AS role_code, r.name AS role_name,
            u.is_active, u.last_login_at, u.created_at
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE LOWER(u.username) = ? OR LOWER(u.email) = ?`,
    [normalized, normalized]
  );
}
