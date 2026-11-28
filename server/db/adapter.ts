import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';
import { env, isMysqlConfigured } from '../config/env.ts';

export interface ExecuteResult {
  insertId: number;
  affectedRows: number;
}

export interface DbExecutor {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<ExecuteResult>;
}

export interface DbAdapter extends DbExecutor {
  dialect: 'mysql' | 'sqlite';
  transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T>;
  ping(): Promise<void>;
  close(): Promise<void>;
}

function normalizeSqliteParams(params: unknown[]): SQLInputValue[] {
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p as SQLInputValue;
  });
}

class MysqlAdapter implements DbAdapter {
  public readonly dialect = 'mysql' as const;
  private pool: Pool;

  constructor() {
    this.pool = mysql.createPool({
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      database: env.db.name,
      waitForConnections: true,
      connectionLimit: 10,
      namedPlaceholders: false,
      charset: 'utf8mb4',
      dateStrings: true,
    });
  }

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const [rows] = await this.pool.execute<RowDataPacket[]>(sql, params as (string | number | boolean | null)[]);
    return rows as T[];
  }

  async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows[0] ?? null;
  }

  async execute(sql: string, params: unknown[] = []): Promise<ExecuteResult> {
    const [res] = await this.pool.execute<ResultSetHeader>(sql, params as (string | number | boolean | null)[]);
    return {
      insertId: Number(res.insertId || 0),
      affectedRows: Number(res.affectedRows || 0),
    };
  }

  async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    const conn: PoolConnection = await this.pool.getConnection();
    await conn.beginTransaction();
    const txExec: DbExecutor = {
      query: async <R = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<R[]> => {
        const [rows] = await conn.execute<RowDataPacket[]>(sql, params as (string | number | boolean | null)[]);
        return rows as R[];
      },
      queryOne: async <R = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<R | null> => {
        const [rows] = await conn.execute<RowDataPacket[]>(sql, params as (string | number | boolean | null)[]);
        return (rows as R[])[0] ?? null;
      },
      execute: async (sql: string, params: unknown[] = []): Promise<ExecuteResult> => {
        const [res] = await conn.execute<ResultSetHeader>(sql, params as (string | number | boolean | null)[]);
        return {
          insertId: Number(res.insertId || 0),
          affectedRows: Number(res.affectedRows || 0),
        };
      },
    };
    try {
      const result = await fn(txExec);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async ping(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

class SqliteAdapter implements DbAdapter {
  public readonly dialect = 'sqlite' as const;
  private db: DatabaseSync;
  private txChain: Promise<void> = Promise.resolve();

  constructor(filePath: string) {
    const resolved = path.resolve(filePath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    this.db = new DatabaseSync(resolved);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.initSchemaAndSeed();
  }

  private cleanSqlForSqlite(sql: string): string {
    // Strip MySQL row lock suffix when running under SQLite (SQLite uses BEGIN IMMEDIATE transaction locking)
    return sql.replace(/\s+FOR\s+UPDATE\b/gi, '');
  }

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const stmt = this.db.prepare(this.cleanSqlForSqlite(sql));
    return stmt.all(...normalizeSqliteParams(params)) as T[];
  }

  async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
    const stmt = this.db.prepare(this.cleanSqlForSqlite(sql));
    const row = stmt.get(...normalizeSqliteParams(params)) as T | undefined;
    return row ?? null;
  }

  async execute(sql: string, params: unknown[] = []): Promise<ExecuteResult> {
    const stmt = this.db.prepare(this.cleanSqlForSqlite(sql));
    const res = stmt.run(...normalizeSqliteParams(params));
    return {
      insertId: Number(res.lastInsertRowid || 0),
      affectedRows: Number(res.changes || 0),
    };
  }

  async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    let release!: () => void;
    const prev = this.txChain;
    this.txChain = new Promise<void>((r) => {
      release = r;
    });
    await prev;

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = await fn(this);
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    } finally {
      release();
    }
  }

  async ping(): Promise<void> {
    this.db.prepare('SELECT 1').get();
  }

  async close(): Promise<void> {
    this.db.close();
  }

  private initSchemaAndSeed(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS roles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        description TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS permissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code TEXT NOT NULL UNIQUE,
        module TEXT NOT NULL,
        description TEXT
      );

      CREATE TABLE IF NOT EXISTS role_permissions (
        role_id INTEGER NOT NULL,
        permission_id INTEGER NOT NULL,
        PRIMARY KEY (role_id, permission_id),
        FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
        FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        staff_code TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        username TEXT NOT NULL UNIQUE,
        email TEXT UNIQUE,
        phone TEXT,
        password_hash TEXT NOT NULL,
        role_id INTEGER NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        must_change_password INTEGER NOT NULL DEFAULT 0,
        last_login_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT
      );

      CREATE TABLE IF NOT EXISTS departments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        department_code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL UNIQUE,
        description TEXT,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS doctors (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        doctor_code TEXT NOT NULL UNIQUE,
        user_id INTEGER UNIQUE,
        department_id INTEGER NOT NULL,
        full_name TEXT NOT NULL,
        specialty TEXT NOT NULL,
        phone TEXT,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
        FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT
      );

      CREATE TABLE IF NOT EXISTS doctor_schedules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        doctor_id INTEGER NOT NULL,
        day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        is_available INTEGER NOT NULL DEFAULT 1,
        UNIQUE (doctor_id, day_of_week),
        FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS id_sequences (
        sequence_key TEXT PRIMARY KEY,
        last_number INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS patients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patient_code TEXT NOT NULL UNIQUE,
        first_name TEXT NOT NULL,
        father_name TEXT NOT NULL,
        grandfather_name TEXT,
        gender TEXT NOT NULL CHECK (gender IN ('Male', 'Female')),
        date_of_birth TEXT,
        estimated_age_years INTEGER CHECK (estimated_age_years IS NULL OR (estimated_age_years >= 0 AND estimated_age_years <= 130)),
        is_age_estimated INTEGER NOT NULL DEFAULT 0,
        phone_number TEXT,
        region TEXT NOT NULL,
        zone_or_city TEXT NOT NULL,
        woreda TEXT NOT NULL,
        kebele_or_address TEXT,
        emergency_contact_name TEXT,
        emergency_contact_phone TEXT,
        is_active INTEGER NOT NULL DEFAULT 1,
        registered_by INTEGER NOT NULL,
        registered_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (registered_by) REFERENCES users(id) ON DELETE RESTRICT,
        CHECK (date_of_birth IS NOT NULL OR estimated_age_years IS NOT NULL)
      );

      CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients(phone_number);
      CREATE INDEX IF NOT EXISTS idx_patients_name ON patients(first_name, father_name, grandfather_name);
      CREATE INDEX IF NOT EXISTS idx_patients_reg_date ON patients(registered_at);

      CREATE TABLE IF NOT EXISTS appointments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        appointment_code TEXT NOT NULL UNIQUE,
        patient_id INTEGER NOT NULL,
        department_id INTEGER NOT NULL,
        doctor_id INTEGER NOT NULL,
        appointment_date TEXT NOT NULL,
        appointment_time TEXT NOT NULL,
        duration_minutes INTEGER NOT NULL DEFAULT 20,
        reason_for_visit TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'Confirmed', 'Checked In', 'Completed', 'Cancelled', 'No Show')),
        cancellation_reason TEXT,
        checked_in_at TEXT,
        completed_at TEXT,
        created_by INTEGER NOT NULL,
        updated_by INTEGER,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE RESTRICT,
        FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT,
        FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE RESTRICT,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
        FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS uq_appointments_active_slot
        ON appointments(doctor_id, appointment_date, appointment_time)
        WHERE status IN ('Scheduled', 'Confirmed', 'Checked In');

      CREATE INDEX IF NOT EXISTS idx_appointments_doctor_date ON appointments(doctor_id, appointment_date, appointment_time);
      CREATE INDEX IF NOT EXISTS idx_appointments_patient_date ON appointments(patient_id, appointment_date);
      CREATE INDEX IF NOT EXISTS idx_appointments_status_date ON appointments(status, appointment_date);

      CREATE TABLE IF NOT EXISTS activity_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        action_type TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT,
        summary TEXT NOT NULL,
        metadata_json TEXT,
        ip_address TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      );

      CREATE INDEX IF NOT EXISTS idx_logs_created_at ON activity_logs(created_at);

      CREATE TABLE IF NOT EXISTS system_settings (
        setting_key TEXT PRIMARY KEY,
        setting_value TEXT NOT NULL,
        description TEXT,
        updated_by INTEGER,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
      );
    `);

    this.seedBaselineData();
  }

  private seedBaselineData(): void {
    const roles: Array<[string, string, string]> = [
      ['ADMIN', 'Hospital Administrator', 'Full operational, configuration, user access, and audit control'],
      ['RECEPTIONIST', 'Receptionist / Registration Officer', 'Patient registration, demographic updates, duplicate verification, and card printing'],
      ['APPOINTMENT_CLERK', 'Appointment Clerk', 'Outpatient appointment booking, check-in, rescheduling, cancellation, and slip printing'],
      ['DOCTOR', 'Doctor', 'View assigned schedule and scheduled patient details; mark consultation outcomes'],
    ];
    const insertRole = this.db.prepare('INSERT OR IGNORE INTO roles (code, name, description) VALUES (?, ?, ?)');
    for (const r of roles) insertRole.run(...r);

    const permissions: Array<[string, string, string]> = [
      ['dashboard.view', 'dashboard', 'View operational dashboard'],
      ['patients.read', 'patients', 'Search and view patient records'],
      ['patients.create', 'patients', 'Register new patients'],
      ['patients.update', 'patients', 'Edit patient demographics'],
      ['patients.print_card', 'patients', 'Print patient registration card'],
      ['appointments.read', 'appointments', 'View appointment schedules'],
      ['appointments.create', 'appointments', 'Book new appointments'],
      ['appointments.reschedule', 'appointments', 'Reschedule active appointments'],
      ['appointments.cancel', 'appointments', 'Cancel appointments'],
      ['appointments.checkin', 'appointments', 'Check in arriving patients'],
      ['appointments.complete', 'appointments', 'Mark appointments completed'],
      ['appointments.noshow', 'appointments', 'Mark appointments as no show'],
      ['appointments.backdate', 'appointments', 'Book or edit appointments in the past'],
      ['appointments.print_slip', 'appointments', 'Print appointment confirmation slip'],
      ['doctors.read', 'doctors', 'View doctor directory and schedules'],
      ['doctors.manage', 'doctors', 'Create, edit, and toggle doctors'],
      ['departments.read', 'departments', 'View hospital departments'],
      ['departments.manage', 'departments', 'Create, edit, and toggle departments'],
      ['reports.view', 'reports', 'View operational reports'],
      ['reports.export', 'reports', 'Export and print reports'],
      ['users.manage', 'users', 'Manage staff accounts and roles'],
      ['audit.view', 'audit', 'View system activity log'],
      ['settings.manage', 'settings', 'Update hospital system settings'],
    ];
    const insertPerm = this.db.prepare('INSERT OR IGNORE INTO permissions (code, module, description) VALUES (?, ?, ?)');
    for (const p of permissions) insertPerm.run(...p);

    const rolePermMap: Record<string, string[]> = {
      ADMIN: permissions.map((p) => p[0]),
      RECEPTIONIST: [
        'dashboard.view',
        'patients.read',
        'patients.create',
        'patients.update',
        'patients.print_card',
        'appointments.read',
        'doctors.read',
        'departments.read',
        'reports.view',
      ],
      APPOINTMENT_CLERK: [
        'dashboard.view',
        'patients.read',
        'patients.print_card',
        'appointments.read',
        'appointments.create',
        'appointments.reschedule',
        'appointments.cancel',
        'appointments.checkin',
        'appointments.noshow',
        'appointments.print_slip',
        'doctors.read',
        'departments.read',
        'reports.view',
      ],
      DOCTOR: [
        'dashboard.view',
        'patients.read',
        'appointments.read',
        'appointments.complete',
        'appointments.noshow',
        'doctors.read',
        'departments.read',
        'reports.view',
      ],
    };

    const getRole = this.db.prepare('SELECT id FROM roles WHERE code = ?');
    const getPerm = this.db.prepare('SELECT id FROM permissions WHERE code = ?');
    const insertRP = this.db.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)');
    for (const [roleCode, permCodes] of Object.entries(rolePermMap)) {
      const roleRow = getRole.get(roleCode) as { id: number } | undefined;
      if (!roleRow) continue;
      for (const permCode of permCodes) {
        const permRow = getPerm.get(permCode) as { id: number } | undefined;
        if (permRow) insertRP.run(roleRow.id, permRow.id);
      }
    }

    const settings: Array<[string, string, string]> = [
      ['hospital_name', 'Bekoji Primary Hospital', 'Official hospital name printed on cards, slips, and headers'],
      ['hospital_location', 'Bekoji, Arsi Zone, Oromia, Ethiopia', 'Facility location printed on official slips'],
      ['clinic_open_time', '08:00', 'Default outpatient clinic opening time (24h HH:mm)'],
      ['clinic_close_time', '17:00', 'Default outpatient clinic closing time (24h HH:mm)'],
      ['lunch_break_start', '12:30', 'Default midday break start (24h HH:mm)'],
      ['lunch_break_end', '13:30', 'Default midday break end (24h HH:mm)'],
      ['default_slot_minutes', '20', 'Default appointment slot length in minutes'],
      ['allow_past_appointments', 'false', 'Whether administrators may backdate appointments'],
      ['date_format', 'YYYY-MM-DD', 'Preferred Gregorian display date format'],
      ['time_format', '12h', 'Preferred clock display format (12h or 24h)'],
      ['calendar_system', 'gregorian', 'Active calendar system'],
    ];
    const insertSetting = this.db.prepare(
      'INSERT OR IGNORE INTO system_settings (setting_key, setting_value, description) VALUES (?, ?, ?)'
    );
    for (const s of settings) insertSetting.run(...s);

    // Seed baseline hospital departments & sample clinicians only if departments table is empty
    const deptCount = (this.db.prepare('SELECT COUNT(*) AS cnt FROM departments').get() as { cnt: number }).cnt;
    if (deptCount === 0) {
      const depts: Array<[string, string, string]> = [
        ['DEP-001', 'General Outpatient (OPD)', 'Primary outpatient triage, general consultations, and follow-up visits'],
        ['DEP-002', 'Internal Medicine', 'Adult medical consultations, chronic disease follow-up, and diagnostics'],
        ['DEP-003', 'Pediatrics', 'Infant, child, and adolescent outpatient medical care'],
        ['DEP-004', 'Maternal & Child Health', 'Antenatal care, postnatal follow-up, and gynecology outpatient clinic'],
        ['DEP-005', 'General Surgery Clinic', 'Pre-operative evaluation and post-surgical outpatient follow-up'],
        ['DEP-006', 'Dental & Oral Health', 'Routine dental consultations and outpatient oral care'],
      ];
      const insertDept = this.db.prepare(
        'INSERT INTO departments (department_code, name, description, is_active) VALUES (?, ?, ?, 1)'
      );
      for (const d of depts) insertDept.run(...d);

      this.db.prepare('INSERT OR IGNORE INTO id_sequences (sequence_key, last_number) VALUES (?, ?)').run('DEPARTMENT', 6);
    }

    const docCount = (this.db.prepare('SELECT COUNT(*) AS cnt FROM doctors').get() as { cnt: number }).cnt;
    if (docCount === 0 || (deptCount > 0 && docCount < 6)) {
      const getDeptId = (code: string) =>
        (this.db.prepare('SELECT id FROM departments WHERE department_code = ?').get(code) as { id: number } | undefined)?.id;

      const sampleDoctors: Array<[string, string, string, string, string]> = [
        ['DOC-001', 'DEP-001', 'Dr. Dawit Tadesse', 'General Practitioner', '+251911450101'],
        ['DOC-002', 'DEP-002', 'Dr. Meron Bekele', 'Internist', '+251911450102'],
        ['DOC-003', 'DEP-003', 'Dr. Samuel Hailu', 'Pediatrician', '+251911450103'],
        ['DOC-004', 'DEP-004', 'Dr. Tigist Alemu', 'OB/GYN Specialist', '+251911450104'],
        ['DOC-005', 'DEP-005', 'Dr. Birhanu Girma', 'General Surgeon', '+251911450105'],
        ['DOC-006', 'DEP-006', 'Dr. Hanna Tesfaye', 'Dental Surgeon', '+251911450106'],
      ];
      const insertDoc = this.db.prepare(
        'INSERT OR IGNORE INTO doctors (doctor_code, department_id, full_name, specialty, phone, is_active) VALUES (?, ?, ?, ?, ?, 1)'
      );
      const getDocByCode = this.db.prepare('SELECT id FROM doctors WHERE doctor_code = ?');
      const insertSched = this.db.prepare(
        'INSERT OR IGNORE INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time, is_available) VALUES (?, ?, ?, ?, 1)'
      );
      for (const [docCode, deptCode, fullName, specialty, phone] of sampleDoctors) {
        const dId = getDeptId(deptCode);
        if (!dId) continue;
        const res = insertDoc.run(docCode, dId, fullName, specialty, phone);
        const docId =
          res.changes > 0
            ? Number(res.lastInsertRowid)
            : (getDocByCode.get(docCode) as { id: number } | undefined)?.id;
        if (!docId) continue;
        // Monday (1) through Saturday (6) morning/afternoon clinic hours
        for (let day = 1; day <= 6; day++) {
          insertSched.run(docId, day, '08:00', day === 6 ? '12:30' : '17:00');
        }
      }
      this.db.prepare(
        `INSERT INTO id_sequences (sequence_key, last_number) VALUES ('DOCTOR', 6)
         ON CONFLICT(sequence_key) DO UPDATE SET last_number = MAX(last_number, 6)`
      ).run();
    }
  }
}

let adapterInstance: DbAdapter | null = null;

export function getDb(): DbAdapter {
  if (!adapterInstance) {
    if (isMysqlConfigured()) {
      adapterInstance = new MysqlAdapter();
    } else {
      adapterInstance = new SqliteAdapter(env.db.sqlitePath);
    }
  }
  return adapterInstance;
}
