import type { AppointmentStatus, DoctorScheduleDay, SystemSettings, TimeSlotOption } from './types.ts';

export const ALLOWED_STATUS_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  Scheduled: ['Confirmed', 'Checked In', 'Cancelled', 'No Show'],
  Confirmed: ['Checked In', 'Cancelled', 'No Show'],
  'Checked In': ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
  'No Show': [],
};

export function canTransitionStatus(from: AppointmentStatus, to: AppointmentStatus): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export function timeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime12h(hhmm: string): string {
  const mins = timeToMinutes(hhmm);
  if (mins < 0) return hhmm;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function hasTimeOverlap(
  startA: string,
  durationA: number,
  startB: string,
  durationB: number
): boolean {
  const a0 = timeToMinutes(startA);
  const a1 = a0 + durationA;
  const b0 = timeToMinutes(startB);
  const b1 = b0 + durationB;
  if (a0 < 0 || b0 < 0) return false;
  return a0 < b1 && a1 > b0;
}

export function isPastAppointment(
  appointmentDate: string,
  appointmentTime: string,
  now: Date = new Date()
): boolean {
  const todayIso = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');

  if (appointmentDate < todayIso) return true;
  if (appointmentDate > todayIso) return false;

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  return timeToMinutes(appointmentTime) < currentMinutes;
}

export interface SlotGenerationParams {
  date: string;
  doctorSchedule: DoctorScheduleDay | null | undefined;
  settings: Pick<
    SystemSettings,
    | 'clinic_open_time'
    | 'clinic_close_time'
    | 'lunch_break_start'
    | 'lunch_break_end'
    | 'default_slot_minutes'
    | 'allow_past_appointments'
  >;
  bookedSlots: Array<{ appointment_time: string; duration_minutes: number }>;
  allowBackdate?: boolean;
  now?: Date;
}

export function generateTimeSlots(params: SlotGenerationParams): TimeSlotOption[] {
  const { date, doctorSchedule, settings, bookedSlots, allowBackdate = false, now = new Date() } = params;
  if (!doctorSchedule || !doctorSchedule.is_available) {
    return [];
  }

  const slotMinutes = Math.max(10, Number(settings.default_slot_minutes) || 20);
  const openMin = Math.max(timeToMinutes(settings.clinic_open_time), timeToMinutes(doctorSchedule.start_time));
  const closeMin = Math.min(timeToMinutes(settings.clinic_close_time), timeToMinutes(doctorSchedule.end_time));
  const lunchStart = timeToMinutes(settings.lunch_break_start);
  const lunchEnd = timeToMinutes(settings.lunch_break_end);

  if (openMin < 0 || closeMin <= openMin) return [];

  const options: TimeSlotOption[] = [];
  for (let cursor = openMin; cursor + slotMinutes <= closeMin; cursor += slotMinutes) {
    const startStr = minutesToTime(cursor);
    const endStr = minutesToTime(cursor + slotMinutes);

    const overlapsLunch =
      lunchStart >= 0 && lunchEnd > lunchStart && cursor < lunchEnd && cursor + slotMinutes > lunchStart;

    if (overlapsLunch) {
      options.push({
        time: startStr,
        endTime: endStr,
        status: 'lunch',
        label: 'Lunch Break',
      });
      continue;
    }

    const isBooked = bookedSlots.some((b) =>
      hasTimeOverlap(startStr, slotMinutes, b.appointment_time.slice(0, 5), b.duration_minutes || slotMinutes)
    );

    if (isBooked) {
      options.push({
        time: startStr,
        endTime: endStr,
        status: 'booked',
        label: 'Booked',
      });
      continue;
    }

    if (!allowBackdate && isPastAppointment(date, startStr, now)) {
      options.push({
        time: startStr,
        endTime: endStr,
        status: 'passed',
        label: 'Passed',
      });
      continue;
    }

    options.push({
      time: startStr,
      endTime: endStr,
      status: 'available',
      label: 'Available',
    });
  }

  return options;
}

export const ACTIVE_APPOINTMENT_STATUSES: AppointmentStatus[] = [
  'Scheduled',
  'Confirmed',
  'Checked In',
];
