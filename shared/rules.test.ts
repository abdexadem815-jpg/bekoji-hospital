import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeEthiopianPhone,
  validatePatientInput,
  evaluateDuplicateMatch,
  formatFullName,
} from './validation.ts';
import {
  canTransitionStatus,
  generateTimeSlots,
  hasTimeOverlap,
  isPastAppointment,
} from './appointmentRules.ts';
import type { Patient } from './types.ts';

test('normalizes valid Ethiopian phone formats and rejects invalid ones', () => {
  assert.equal(normalizeEthiopianPhone('0911223344'), '+251911223344');
  assert.equal(normalizeEthiopianPhone('0712 345 678'), '+251712345678');
  assert.equal(normalizeEthiopianPhone('+251911223344'), '+251911223344');
  assert.equal(normalizeEthiopianPhone('251911223344'), '+251911223344');
  assert.equal(normalizeEthiopianPhone(''), null);
  assert.equal(normalizeEthiopianPhone('0811223344'), 'INVALID');
  assert.equal(normalizeEthiopianPhone('09112233'), 'INVALID');
});

test('validates Ethiopian patient input including Amharic names and estimated age', () => {
  const validResult = validatePatientInput({
    first_name: 'አበበ',
    father_name: 'ከበደ',
    gender: 'Male',
    is_age_estimated: true,
    estimated_age_years: 42,
    phone_number: '0911223344',
    region: 'Oromia',
    zone_or_city: 'Arsi',
    woreda: 'Limuna Bilbilo',
  });
  assert.equal(validResult.valid, true);
  assert.equal(validResult.sanitized?.phone_number, '+251911223344');

  const futureDobResult = validatePatientInput(
    {
      first_name: 'Tigist',
      father_name: 'Tadesse',
      gender: 'Female',
      is_age_estimated: false,
      date_of_birth: '2030-01-01',
      region: 'Oromia',
      zone_or_city: 'Arsi',
      woreda: 'Bekoji',
    },
    '2026-11-27'
  );
  assert.equal(futureDobResult.valid, false);
  assert.ok(futureDobResult.errors.date_of_birth);
});

test('detects duplicate patient records by phone or name+demographics', () => {
  const existing: Patient = {
    id: 1,
    patient_code: 'BPH-2026-000001',
    first_name: 'Abebe',
    father_name: 'Kebede',
    grandfather_name: 'Girma',
    gender: 'Male',
    date_of_birth: '1990-05-12',
    estimated_age_years: null,
    is_age_estimated: false,
    phone_number: '+251911223344',
    region: 'Oromia',
    zone_or_city: 'Arsi',
    woreda: 'Limuna Bilbilo',
    kebele_or_address: null,
    emergency_contact_name: null,
    emergency_contact_phone: null,
    is_active: true,
    registered_by: 1,
    registered_at: '2026-11-20T08:00:00Z',
    updated_at: '2026-11-20T08:00:00Z',
  };

  const phoneDup = evaluateDuplicateMatch(existing, {
    first_name: 'Abebe',
    father_name: 'Kebede',
    gender: 'Male',
    phone_number: '0911223344',
  });
  assert.ok(phoneDup);
  assert.equal(phoneDup?.patient_code, 'BPH-2026-000001');

  const distinctPerson = evaluateDuplicateMatch(existing, {
    first_name: 'Dawit',
    father_name: 'Bekele',
    gender: 'Male',
    phone_number: '0922334455',
    woreda: 'Limuna Bilbilo',
  });
  assert.equal(distinctPerson, null);
  assert.equal(formatFullName('Abebe', 'Kebede', null), 'Abebe Kebede');
});

test('enforces appointment state transitions and conflict overlaps', () => {
  assert.equal(canTransitionStatus('Scheduled', 'Checked In'), true);
  assert.equal(canTransitionStatus('Checked In', 'Completed'), true);
  assert.equal(canTransitionStatus('Completed', 'Cancelled'), false);
  assert.equal(canTransitionStatus('Cancelled', 'Scheduled'), false);

  assert.equal(hasTimeOverlap('09:00', 20, '09:10', 20), true);
  assert.equal(hasTimeOverlap('09:00', 20, '09:20', 20), false);
});

test('generates available slots respecting lunch break, existing bookings, and past times', () => {
  const now = new Date(2026, 10, 27, 9, 15); // Nov 27, 2026 09:15
  assert.equal(isPastAppointment('2026-11-26', '10:00', now), true);
  assert.equal(isPastAppointment('2026-11-27', '09:00', now), true);
  assert.equal(isPastAppointment('2026-11-27', '09:20', now), false);

  const slots = generateTimeSlots({
    date: '2026-11-27',
    doctorSchedule: {
      day_of_week: 5,
      start_time: '08:00',
      end_time: '14:00',
      is_available: true,
    },
    settings: {
      clinic_open_time: '08:00',
      clinic_close_time: '17:00',
      lunch_break_start: '12:30',
      lunch_break_end: '13:30',
      default_slot_minutes: '20',
      allow_past_appointments: 'false',
    },
    bookedSlots: [{ appointment_time: '09:40', duration_minutes: 20 }],
    now,
  });

  const slot0900 = slots.find((s) => s.time === '09:00');
  const slot0940 = slots.find((s) => s.time === '09:40');
  const slot1000 = slots.find((s) => s.time === '10:00');
  const slot1240 = slots.find((s) => s.time === '12:40');

  assert.equal(slot0900?.status, 'passed');
  assert.equal(slot0940?.status, 'booked');
  assert.equal(slot1000?.status, 'available');
  assert.equal(slot1240?.status, 'lunch');
});
