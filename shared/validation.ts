import type { DuplicateCandidate, Patient, PatientInput } from './types.ts';

export const ETHIOPIAN_REGIONS = [
  'Oromia',
  'Addis Ababa',
  'Amhara',
  'Tigray',
  'Sidama',
  'South Ethiopia',
  'Central Ethiopia',
  'South West Ethiopia Peoples',
  'Somali',
  'Afar',
  'Benishangul-Gumuz',
  'Gambela',
  'Harari',
  'Dire Dawa',
] as const;

export function collapseWhitespace(value: string | null | undefined): string {
  return (value ?? '').trim().replace(/\s+/g, ' ');
}

export function formatFullName(
  firstName: string,
  fatherName: string,
  grandfatherName?: string | null
): string {
  return [collapseWhitespace(firstName), collapseWhitespace(fatherName), collapseWhitespace(grandfatherName)]
    .filter(Boolean)
    .join(' ');
}

/**
 * Normalizes Ethiopian mobile phone numbers to +2519XXXXXXXX or +2517XXXXXXXX.
 * Returns null if empty/optional and not provided; returns 'INVALID' if malformed.
 */
export function normalizeEthiopianPhone(raw: string | null | undefined): string | null | 'INVALID' {
  const cleaned = (raw ?? '').replace(/[\s\-()]/g, '').trim();
  if (!cleaned) return null;

  if (/^0[97]\d{8}$/.test(cleaned)) {
    return `+251${cleaned.slice(1)}`;
  }
  if (/^\+251[97]\d{8}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^251[97]\d{8}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return 'INVALID';
}

export function isValidEthiopianName(value: string): boolean {
  const normalized = collapseWhitespace(value);
  if (normalized.length < 2 || normalized.length > 60) return false;
  // Supports Latin letters, Ethiopic script (U+1200-U+137F), spaces, hyphens, apostrophes
  return /^[\p{L}\u1200-\u137F\s'-]+$/u.test(normalized);
}

export function calculateAgeYears(
  dateOfBirth: string | null | undefined,
  estimatedAgeYears: number | null | undefined,
  referenceDate: Date = new Date()
): number | null {
  if (dateOfBirth) {
    const dob = new Date(`${dateOfBirth.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(dob.getTime())) return null;
    let age = referenceDate.getFullYear() - dob.getFullYear();
    const m = referenceDate.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && referenceDate.getDate() < dob.getDate())) {
      age -= 1;
    }
    return Math.max(0, age);
  }
  if (typeof estimatedAgeYears === 'number' && !Number.isNaN(estimatedAgeYears)) {
    return estimatedAgeYears;
  }
  return null;
}

export function formatPatientAge(
  dateOfBirth: string | null | undefined,
  estimatedAgeYears: number | null | undefined,
  isAgeEstimated: boolean
): string {
  const age = calculateAgeYears(dateOfBirth, estimatedAgeYears);
  if (age === null) return 'Unknown';
  return isAgeEstimated ? `~${age} yrs (est.)` : `${age} yrs`;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
  sanitized?: PatientInput;
}

export function validatePatientInput(input: Partial<PatientInput>, todayIso?: string): ValidationResult {
  const errors: Record<string, string> = {};

  const firstName = collapseWhitespace(input.first_name);
  const fatherName = collapseWhitespace(input.father_name);
  const grandfatherName = collapseWhitespace(input.grandfather_name);
  const region = collapseWhitespace(input.region);
  const zoneOrCity = collapseWhitespace(input.zone_or_city);
  const woreda = collapseWhitespace(input.woreda);
  const kebeleOrAddress = collapseWhitespace(input.kebele_or_address);
  const emergencyName = collapseWhitespace(input.emergency_contact_name);

  if (!firstName) {
    errors.first_name = "First name is required.";
  } else if (!isValidEthiopianName(firstName)) {
    errors.first_name = 'Enter a valid first name (2–60 letters, English or Amharic).';
  }

  if (!fatherName) {
    errors.father_name = "Father's name is required.";
  } else if (!isValidEthiopianName(fatherName)) {
    errors.father_name = "Enter a valid father's name (2–60 letters, English or Amharic).";
  }

  if (grandfatherName && !isValidEthiopianName(grandfatherName)) {
    errors.grandfather_name = "Enter a valid grandfather's name (2–60 letters).";
  }

  if (input.gender !== 'Male' && input.gender !== 'Female') {
    errors.gender = 'Please select gender (Male or Female).';
  }

  const isEstimated = Boolean(input.is_age_estimated);
  const todayStr = todayIso ?? new Date().toISOString().slice(0, 10);

  if (isEstimated) {
    const ageNum = Number(input.estimated_age_years);
    if (
      input.estimated_age_years === null ||
      input.estimated_age_years === undefined ||
      Number.isNaN(ageNum) ||
      !Number.isInteger(ageNum) ||
      ageNum < 0 ||
      ageNum > 130
    ) {
      errors.estimated_age_years = 'Enter an estimated age between 0 and 130 years.';
    }
  } else {
    const dob = (input.date_of_birth ?? '').trim();
    if (!dob) {
      errors.date_of_birth = 'Date of birth is required (or switch to Estimated Age).';
    } else if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      errors.date_of_birth = 'Use YYYY-MM-DD date format.';
    } else if (dob > todayStr) {
      errors.date_of_birth = 'Date of birth cannot be in the future.';
    } else {
      const calcAge = calculateAgeYears(dob, null);
      if (calcAge === null || calcAge > 130) {
        errors.date_of_birth = 'Date of birth exceeds realistic human age (130 years).';
      }
    }
  }

  const normalizedPhone = normalizeEthiopianPhone(input.phone_number);
  if (normalizedPhone === 'INVALID') {
    errors.phone_number = 'Enter a valid Ethiopian phone number (e.g. 0911223344 or +251911223344).';
  }

  const normalizedEmergencyPhone = normalizeEthiopianPhone(input.emergency_contact_phone);
  if (normalizedEmergencyPhone === 'INVALID') {
    errors.emergency_contact_phone = 'Enter a valid Ethiopian emergency phone number.';
  }

  if (!region) errors.region = 'Region is required.';
  if (!zoneOrCity) errors.zone_or_city = 'Zone or City is required.';
  if (!woreda) errors.woreda = 'Woreda is required.';

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    sanitized: {
      first_name: firstName,
      father_name: fatherName,
      grandfather_name: grandfatherName || null,
      gender: input.gender!,
      date_of_birth: isEstimated ? null : (input.date_of_birth ?? '').trim(),
      estimated_age_years: isEstimated ? Number(input.estimated_age_years) : null,
      is_age_estimated: isEstimated,
      phone_number: normalizedPhone,
      region,
      zone_or_city: zoneOrCity,
      woreda,
      kebele_or_address: kebeleOrAddress || null,
      emergency_contact_name: emergencyName || null,
      emergency_contact_phone: normalizedEmergencyPhone,
      confirmDuplicateOverride: Boolean(input.confirmDuplicateOverride),
    },
  };
}

/**
 * Evaluates whether an existing patient record is a likely duplicate of a candidate registration.
 */
export function evaluateDuplicateMatch(
  existing: Patient,
  candidate: Partial<PatientInput>
): DuplicateCandidate | null {
  const reasons: string[] = [];

  const candPhone = normalizeEthiopianPhone(candidate.phone_number);
  const candFirst = collapseWhitespace(candidate.first_name).toLowerCase();
  const candFather = collapseWhitespace(candidate.father_name).toLowerCase();
  const candGrand = collapseWhitespace(candidate.grandfather_name).toLowerCase();
  const candWoreda = collapseWhitespace(candidate.woreda).toLowerCase();

  const existFirst = existing.first_name.trim().toLowerCase();
  const existFather = existing.father_name.trim().toLowerCase();
  const existGrand = (existing.grandfather_name ?? '').trim().toLowerCase();

  const nameMatches = Boolean(candFirst && candFather && candFirst === existFirst && candFather === existFather);
  const phoneMatches = Boolean(
    candPhone && candPhone !== 'INVALID' && existing.phone_number && candPhone === existing.phone_number
  );

  if (phoneMatches && (nameMatches || !candFirst || existing.gender === candidate.gender)) {
    reasons.push('Matching phone number');
  }

  if (nameMatches) {
    if (candGrand && existGrand && candGrand === existGrand) {
      reasons.push('Same full name (including grandfather)');
    } else if (
      candidate.date_of_birth &&
      existing.date_of_birth &&
      candidate.date_of_birth === existing.date_of_birth.slice(0, 10)
    ) {
      reasons.push('Same name & date of birth');
    } else if (candidate.gender && candidate.gender === existing.gender) {
      const candAge = calculateAgeYears(candidate.date_of_birth, candidate.estimated_age_years);
      const existAge = calculateAgeYears(existing.date_of_birth, existing.estimated_age_years);
      if (candAge !== null && existAge !== null && Math.abs(candAge - existAge) <= 2) {
        reasons.push('Same name, gender & similar age');
      } else if (candWoreda && candWoreda === existing.woreda.trim().toLowerCase()) {
        reasons.push('Same name & woreda');
      }
    }
  }

  if (reasons.length === 0) return null;

  return {
    id: existing.id,
    patient_code: existing.patient_code,
    full_name: formatFullName(existing.first_name, existing.father_name, existing.grandfather_name),
    gender: existing.gender,
    age_display: formatPatientAge(
      existing.date_of_birth,
      existing.estimated_age_years,
      existing.is_age_estimated
    ),
    phone_number: existing.phone_number,
    woreda: existing.woreda,
    zone_or_city: existing.zone_or_city,
    match_reason: reasons.join(' · '),
  };
}
