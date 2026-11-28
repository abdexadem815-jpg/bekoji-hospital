export type RoleCode = 'ADMIN' | 'RECEPTIONIST' | 'APPOINTMENT_CLERK' | 'DOCTOR';

export type PermissionCode =
  | 'dashboard.view'
  | 'patients.read'
  | 'patients.create'
  | 'patients.update'
  | 'patients.print_card'
  | 'appointments.read'
  | 'appointments.create'
  | 'appointments.reschedule'
  | 'appointments.cancel'
  | 'appointments.checkin'
  | 'appointments.complete'
  | 'appointments.noshow'
  | 'appointments.backdate'
  | 'appointments.print_slip'
  | 'doctors.read'
  | 'doctors.manage'
  | 'departments.read'
  | 'departments.manage'
  | 'reports.view'
  | 'reports.export'
  | 'users.manage'
  | 'audit.view'
  | 'settings.manage';

export type Gender = 'Male' | 'Female';

export type AppointmentStatus =
  | 'Scheduled'
  | 'Confirmed'
  | 'Checked In'
  | 'Completed'
  | 'Cancelled'
  | 'No Show';

export interface AuthUser {
  id: number;
  staff_code: string;
  full_name: string;
  username: string;
  email: string | null;
  phone: string | null;
  role_id: number;
  role_code: RoleCode;
  role_name: string;
  doctor_id: number | null;
  permissions: PermissionCode[];
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface Department {
  id: number;
  department_code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  doctor_count?: number;
  active_doctor_count?: number;
  created_at: string;
  updated_at: string;
}

export interface DoctorScheduleDay {
  day_of_week: number; // 0=Sunday .. 6=Saturday
  start_time: string; // HH:mm
  end_time: string; // HH:mm
  is_available: boolean;
}

export interface Doctor {
  id: number;
  doctor_code: string;
  user_id: number | null;
  department_id: number;
  department_name?: string;
  full_name: string;
  specialty: string;
  phone: string | null;
  is_active: boolean;
  schedules: DoctorScheduleDay[];
  created_at: string;
  updated_at: string;
}

export interface Patient {
  id: number;
  patient_code: string;
  first_name: string;
  father_name: string;
  grandfather_name: string | null;
  gender: Gender;
  date_of_birth: string | null;
  estimated_age_years: number | null;
  is_age_estimated: boolean;
  phone_number: string | null;
  region: string;
  zone_or_city: string;
  woreda: string;
  kebele_or_address: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  is_active: boolean;
  registered_by: number;
  registered_by_name?: string;
  registered_at: string;
  updated_at: string;
}

export interface PatientInput {
  first_name: string;
  father_name: string;
  grandfather_name?: string | null;
  gender: Gender;
  date_of_birth?: string | null;
  estimated_age_years?: number | null;
  is_age_estimated: boolean;
  phone_number?: string | null;
  region: string;
  zone_or_city: string;
  woreda: string;
  kebele_or_address?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  confirmDuplicateOverride?: boolean;
}

export interface DuplicateCandidate {
  id: number;
  patient_code: string;
  full_name: string;
  gender: Gender;
  age_display: string;
  phone_number: string | null;
  woreda: string;
  zone_or_city: string;
  match_reason: string;
}

export interface Appointment {
  id: number;
  appointment_code: string;
  patient_id: number;
  patient_code?: string;
  patient_name?: string;
  patient_phone?: string | null;
  patient_gender?: Gender;
  department_id: number;
  department_name?: string;
  doctor_id: number;
  doctor_name?: string;
  doctor_specialty?: string;
  appointment_date: string; // YYYY-MM-DD
  appointment_time: string; // HH:mm
  duration_minutes: number;
  reason_for_visit: string;
  status: AppointmentStatus;
  cancellation_reason: string | null;
  checked_in_at: string | null;
  completed_at: string | null;
  created_by: number;
  created_by_name?: string;
  created_at: string;
  updated_at: string;
}

export interface TimeSlotOption {
  time: string; // HH:mm
  endTime: string; // HH:mm
  status: 'available' | 'booked' | 'lunch' | 'passed';
  label: string;
}

export interface ActivityLog {
  id: number;
  user_id: number | null;
  user_name?: string | null;
  user_role?: string | null;
  action_type: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  metadata_json: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
}

export interface SystemSettings {
  hospital_name: string;
  hospital_location: string;
  clinic_open_time: string;
  clinic_close_time: string;
  lunch_break_start: string;
  lunch_break_end: string;
  default_slot_minutes: string;
  allow_past_appointments: string;
  date_format: string;
  time_format: string;
  calendar_system: string;
}

export interface DashboardSummary {
  stats: {
    totalPatients: number;
    todayAppointments: number;
    upcomingAppointments: number;
    completedToday: number;
    cancelledToday: number;
  };
  todaySchedule: Appointment[];
  recentPatients: Patient[];
  recentLogs: ActivityLog[];
}

export interface RoleRecord {
  id: number;
  code: RoleCode;
  name: string;
  description: string | null;
}
