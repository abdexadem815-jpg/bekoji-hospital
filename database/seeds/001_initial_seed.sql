-- =============================================================================
-- Bekoji Digital Patient Registration & Appointment System
-- Seed Script: 001_initial_seed.sql
-- Seeds core Roles, Permissions, Role-Permission mappings, System Settings,
-- and initial Reference Departments/Doctors (safe to re-run with INSERT IGNORE).
-- Note: Staff user accounts with password hashes are created by the backend
-- bootstrap/seed command using scrypt/bcrypt so credentials are never plaintext.
-- =============================================================================

USE bekoji_hospital_db;

-- 1. Roles
INSERT IGNORE INTO roles (code, name, description) VALUES
  ('ADMIN', 'Hospital Administrator', 'Full operational, configuration, user access, and audit control'),
  ('RECEPTIONIST', 'Receptionist / Registration Officer', 'Patient registration, demographic updates, duplicate verification, and card printing'),
  ('APPOINTMENT_CLERK', 'Appointment Clerk', 'Outpatient appointment booking, check-in, rescheduling, cancellation, and slip printing'),
  ('DOCTOR', 'Doctor', 'View assigned schedule and scheduled patient details; mark consultation outcomes');

-- 2. Granular Permissions
INSERT IGNORE INTO permissions (code, module, description) VALUES
  ('dashboard.view', 'dashboard', 'View operational dashboard'),
  ('patients.read', 'patients', 'Search and view patient records'),
  ('patients.create', 'patients', 'Register new patients'),
  ('patients.update', 'patients', 'Edit patient demographics'),
  ('patients.print_card', 'patients', 'Print patient registration card'),
  ('appointments.read', 'appointments', 'View appointment schedules'),
  ('appointments.create', 'appointments', 'Book new appointments'),
  ('appointments.reschedule', 'appointments', 'Reschedule active appointments'),
  ('appointments.cancel', 'appointments', 'Cancel appointments'),
  ('appointments.checkin', 'appointments', 'Check in arriving patients'),
  ('appointments.complete', 'appointments', 'Mark appointments completed'),
  ('appointments.noshow', 'appointments', 'Mark appointments as no show'),
  ('appointments.backdate', 'appointments', 'Book or edit appointments in the past'),
  ('appointments.print_slip', 'appointments', 'Print appointment confirmation slip'),
  ('doctors.read', 'doctors', 'View doctor directory and schedules'),
  ('doctors.manage', 'doctors', 'Create, edit, and toggle doctors'),
  ('departments.read', 'departments', 'View hospital departments'),
  ('departments.manage', 'departments', 'Create, edit, and toggle departments'),
  ('reports.view', 'reports', 'View operational reports'),
  ('reports.export', 'reports', 'Export and print reports'),
  ('users.manage', 'users', 'Manage staff accounts and roles'),
  ('audit.view', 'audit', 'View system activity log'),
  ('settings.manage', 'settings', 'Update hospital system settings');

-- 3. Role-Permission Mappings
-- ADMIN gets all permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.code = 'ADMIN';

-- RECEPTIONIST
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
  'dashboard.view', 'patients.read', 'patients.create', 'patients.update',
  'patients.print_card', 'appointments.read', 'doctors.read', 'departments.read', 'reports.view'
) WHERE r.code = 'RECEPTIONIST';

-- APPOINTMENT_CLERK
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
  'dashboard.view', 'patients.read', 'patients.print_card', 'appointments.read',
  'appointments.create', 'appointments.reschedule', 'appointments.cancel',
  'appointments.checkin', 'appointments.noshow', 'appointments.print_slip',
  'doctors.read', 'departments.read', 'reports.view'
) WHERE r.code = 'APPOINTMENT_CLERK';

-- DOCTOR
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
  'dashboard.view', 'patients.read', 'appointments.read', 'appointments.complete',
  'appointments.noshow', 'doctors.read', 'departments.read', 'reports.view'
) WHERE r.code = 'DOCTOR';

-- 4. Default Hospital Settings
INSERT IGNORE INTO system_settings (setting_key, setting_value, description) VALUES
  ('hospital_name', 'Bekoji Primary Hospital', 'Official hospital name printed on cards, slips, and headers'),
  ('hospital_location', 'Bekoji, Arsi Zone, Oromia, Ethiopia', 'Facility location printed on official slips'),
  ('clinic_open_time', '08:00', 'Default outpatient clinic opening time (24h HH:mm)'),
  ('clinic_close_time', '17:00', 'Default outpatient clinic closing time (24h HH:mm)'),
  ('lunch_break_start', '12:30', 'Default midday break start (24h HH:mm)'),
  ('lunch_break_end', '13:30', 'Default midday break end (24h HH:mm)'),
  ('default_slot_minutes', '20', 'Default appointment slot length in minutes'),
  ('allow_past_appointments', 'false', 'Whether administrators may backdate appointments'),
  ('date_format', 'YYYY-MM-DD', 'Preferred Gregorian display date format'),
  ('time_format', '12h', 'Preferred clock display format (12h or 24h)'),
  ('calendar_system', 'gregorian', 'Active calendar system (Ethiopian calendar planned for future extension)');

-- 5. Initial Hospital Departments (Example Starter Catalog)
INSERT IGNORE INTO departments (department_code, name, description, is_active) VALUES
  ('DEP-001', 'General Outpatient (OPD)', 'Primary outpatient triage, general consultations, and follow-up visits', 1),
  ('DEP-002', 'Internal Medicine', 'Adult medical consultations, chronic disease follow-up, and diagnostics', 1),
  ('DEP-003', 'Pediatrics', 'Infant, child, and adolescent outpatient medical care', 1),
  ('DEP-004', 'Maternal & Child Health', 'Antenatal care, postnatal follow-up, and gynecology outpatient clinic', 1),
  ('DEP-005', 'General Surgery Clinic', 'Pre-operative evaluation and post-surgical outpatient follow-up', 1),
  ('DEP-006', 'Dental & Oral Health', 'Routine dental consultations and outpatient oral care', 1);

-- 6. Initial Sequence Anchors
INSERT IGNORE INTO id_sequences (sequence_key, last_number) VALUES
  ('PATIENT_2026', 0),
  ('DEPARTMENT', 6),
  ('DOCTOR', 0),
  ('STAFF', 0);
