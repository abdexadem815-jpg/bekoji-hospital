import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, UserCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, ApiError } from '../services/api.ts';
import {
  ETHIOPIAN_REGIONS,
  formatFullName,
  validatePatientInput,
} from '../../shared/validation.ts';
import type { DuplicateCandidate, Gender, Patient } from '../../shared/types.ts';
import { PageHeader } from '../components/layout/PageHeader.tsx';
import { Card, CardHeader } from '../components/ui/Card.tsx';
import { Input, Select } from '../components/ui/FormField.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Modal } from '../components/ui/Modal.tsx';
import { PatientCardPrint } from '../components/print/PatientCardPrint.tsx';

export function PatientRegistrationPage() {
  const { hospitalName, hospitalLocation, hasPermission } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [firstName, setFirstName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [grandfatherName, setGrandfatherName] = useState('');
  const [gender, setGender] = useState<Gender>('Male');
  const [isAgeEstimated, setIsAgeEstimated] = useState(false);
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [estimatedAge, setEstimatedAge] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [region, setRegion] = useState('Oromia');
  const [zoneOrCity, setZoneOrCity] = useState('Arsi');
  const [woreda, setWoreda] = useState('Limuna Bilbilo');
  const [kebeleOrAddress, setKebeleOrAddress] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [liveMatches, setLiveMatches] = useState<DuplicateCandidate[]>([]);
  const [duplicateModalCandidates, setDuplicateModalCandidates] = useState<DuplicateCandidate[] | null>(
    null
  );
  const [registeredPatient, setRegisteredPatient] = useState<Patient | null>(null);
  const [printOpen, setPrintOpen] = useState(false);

  // Live pre-registration duplicate lookup as staff types phone or name
  useEffect(() => {
    const canCheck =
      phoneNumber.replace(/\D/g, '').length >= 9 ||
      (firstName.trim().length >= 2 && fatherName.trim().length >= 2);
    if (!canCheck) {
      setLiveMatches([]);
      return;
    }

    const timer = window.setTimeout(async () => {
      try {
        const res = await apiRequest<{ data: { candidates: DuplicateCandidate[] } }>(
          '/api/patients/check-duplicates',
          {
            method: 'POST',
            body: JSON.stringify({
              first_name: firstName,
              father_name: fatherName,
              grandfather_name: grandfatherName || null,
              gender,
              date_of_birth: isAgeEstimated ? null : dateOfBirth || null,
              estimated_age_years: isAgeEstimated && estimatedAge ? Number(estimatedAge) : null,
              phone_number: phoneNumber || null,
              woreda,
            }),
          }
        );
        setLiveMatches(res.data.candidates);
      } catch {
        setLiveMatches([]);
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [
    firstName,
    fatherName,
    grandfatherName,
    gender,
    dateOfBirth,
    estimatedAge,
    isAgeEstimated,
    phoneNumber,
    woreda,
  ]);

  const buildPayload = (confirmDuplicateOverride = false) => ({
    first_name: firstName,
    father_name: fatherName,
    grandfather_name: grandfatherName || null,
    gender,
    is_age_estimated: isAgeEstimated,
    date_of_birth: isAgeEstimated ? null : dateOfBirth || null,
    estimated_age_years: isAgeEstimated && estimatedAge !== '' ? Number(estimatedAge) : null,
    phone_number: phoneNumber || null,
    region,
    zone_or_city: zoneOrCity,
    woreda,
    kebele_or_address: kebeleOrAddress || null,
    emergency_contact_name: emergencyName || null,
    emergency_contact_phone: emergencyPhone || null,
    confirmDuplicateOverride,
  });

  const resetForm = () => {
    setFirstName('');
    setFatherName('');
    setGrandfatherName('');
    setGender('Male');
    setIsAgeEstimated(false);
    setDateOfBirth('');
    setEstimatedAge('');
    setPhoneNumber('');
    setEmergencyName('');
    setEmergencyPhone('');
    setRegion('Oromia');
    setZoneOrCity('Arsi');
    setWoreda('Limuna Bilbilo');
    setKebeleOrAddress('');
    setFieldErrors({});
    setLiveMatches([]);
  };

  const submitRegistration = async (confirmDuplicateOverride = false) => {
    const payload = buildPayload(confirmDuplicateOverride);
    const validation = validatePatientInput(payload);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      showToast('warning', 'Please review the highlighted fields');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await apiRequest<{ data: Patient }>('/api/patients', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setDuplicateModalCandidates(null);
      setRegisteredPatient(res.data);
      setPrintOpen(true);
      showToast('success', 'Patient registered', `Assigned ID ${res.data.patient_code}`);
      resetForm();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'DUPLICATE_SUSPECTED' && Array.isArray(err.details?.candidates)) {
          setDuplicateModalCandidates(err.details.candidates as DuplicateCandidate[]);
          return;
        }
        if (err.details?.fields) {
          setFieldErrors(err.details.fields as Record<string, string>);
        }
        showToast('error', 'Registration failed', err.message);
      } else {
        showToast('error', 'Registration failed', 'Unable to save patient record.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (liveMatches.length > 0) {
      const validation = validatePatientInput(buildPayload(false));
      if (!validation.valid) {
        setFieldErrors(validation.errors);
        showToast('warning', 'Please review the highlighted fields');
        return;
      }
      setFieldErrors({});
      setDuplicateModalCandidates(liveMatches);
      return;
    }
    void submitRegistration(false);
  };

  const fullNamePreview = formatFullName(firstName, fatherName, grandfatherName);

  return (
    <div>
      <PageHeader
        title="Patient Registration"
        subtitle="Register a new outpatient record with Ethiopian naming, address details, and duplicate prevention"
        actions={
          <Button variant="outline" onClick={() => navigate('/patients')}>
            Back to Directory
          </Button>
        }
      />

      {registeredPatient && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-emerald-200 bg-emerald-50 px-5 py-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-emerald-950">
                Patient Registered:{' '}
                {formatFullName(
                  registeredPatient.first_name,
                  registeredPatient.father_name,
                  registeredPatient.grandfather_name
                )}
              </p>
              <p className="text-xs text-emerald-800">
                Assigned Patient ID:{' '}
                <span className="font-mono-tabular font-semibold">{registeredPatient.patient_code}</span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setPrintOpen(true)}>
              Print Card
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/patients/${registeredPatient.id}`)}>
              View Profile
            </Button>
            {hasPermission('appointments.create') && (
              <Button
                size="sm"
                onClick={() => navigate(`/appointments?book=1&patientId=${registeredPatient.id}`)}
              >
                Book Appointment
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Multi-section Registration Form */}
        <div className="lg:col-span-8">
          <Card>
            <form onSubmit={handleSubmit} noValidate>
              {/* Section 1: Identity */}
              <div className="p-5 sm:p-6 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">1. Patient Identity</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Supports English and Amharic / Ethiopic script. A unique Patient ID will be generated automatically.
                </p>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Input
                    label="First Name"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    error={fieldErrors.first_name}
                    placeholder="e.g. Abebe or አበበ"
                  />
                  <Input
                    label="Father's Name"
                    required
                    value={fatherName}
                    onChange={(e) => setFatherName(e.target.value)}
                    error={fieldErrors.father_name}
                    placeholder="e.g. Kebede or ከበደ"
                  />
                  <Input
                    label="Grandfather's Name"
                    value={grandfatherName}
                    onChange={(e) => setGrandfatherName(e.target.value)}
                    error={fieldErrors.grandfather_name}
                    placeholder="Optional"
                  />
                </div>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                  <Select
                    label="Gender"
                    required
                    value={gender}
                    onChange={(e) => setGender(e.target.value as Gender)}
                    error={fieldErrors.gender}
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </Select>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-slate-700">Age Entry Mode</span>
                    <div className="flex rounded-md border border-slate-300 bg-slate-50 p-0.5 h-10">
                      <button
                        type="button"
                        onClick={() => setIsAgeEstimated(false)}
                        className={`flex-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                          !isAgeEstimated
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Exact DOB
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsAgeEstimated(true)}
                        className={`flex-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                          isAgeEstimated
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Estimated Age
                      </button>
                    </div>
                  </div>

                  {!isAgeEstimated ? (
                    <Input
                      label="Date of Birth"
                      type="date"
                      required
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      error={fieldErrors.date_of_birth}
                    />
                  ) : (
                    <Input
                      label="Estimated Age (Years)"
                      type="number"
                      min={0}
                      max={130}
                      required
                      value={estimatedAge}
                      onChange={(e) => setEstimatedAge(e.target.value)}
                      error={fieldErrors.estimated_age_years}
                      placeholder="e.g. 45"
                    />
                  )}
                </div>
              </div>

              {/* Section 2: Contact & Emergency */}
              <div className="p-5 sm:p-6 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">2. Contact & Emergency Information</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Leave optional fields blank if unavailable. Ethiopian numbers normalize to +251 format automatically.
                </p>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Input
                    label="Phone Number"
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    error={fieldErrors.phone_number}
                    placeholder="0911223344"
                    hint="Format: 09..., 07..., or +251..."
                  />
                  <Input
                    label="Emergency Contact Name"
                    value={emergencyName}
                    onChange={(e) => setEmergencyName(e.target.value)}
                    placeholder="Optional relative/guardian"
                  />
                  <Input
                    label="Emergency Contact Phone"
                    type="tel"
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value)}
                    error={fieldErrors.emergency_contact_phone}
                    placeholder="0911223345"
                  />
                </div>
              </div>

              {/* Section 3: Ethiopian Address */}
              <div className="p-5 sm:p-6 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">3. Residential Address</h2>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select
                    label="Region"
                    required
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    error={fieldErrors.region}
                  >
                    {ETHIOPIAN_REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </Select>
                  <Input
                    label="Zone or City"
                    required
                    value={zoneOrCity}
                    onChange={(e) => setZoneOrCity(e.target.value)}
                    error={fieldErrors.zone_or_city}
                    placeholder="e.g. Arsi"
                  />
                  <Input
                    label="Woreda"
                    required
                    value={woreda}
                    onChange={(e) => setWoreda(e.target.value)}
                    error={fieldErrors.woreda}
                    placeholder="e.g. Limuna Bilbilo"
                  />
                  <Input
                    label="Kebele / House / Landmark"
                    value={kebeleOrAddress}
                    onChange={(e) => setKebeleOrAddress(e.target.value)}
                    placeholder="Optional (e.g. Bekoji 01 Kebele)"
                  />
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 px-5 sm:px-6 py-4 rounded-b-lg">
                <Button type="button" variant="ghost" onClick={resetForm}>
                  Clear Form
                </Button>
                <Button type="submit" loading={submitting}>
                  <UserPlus className="h-4 w-4" />
                  Register Patient
                </Button>
              </div>
            </form>
          </Card>
        </div>

        {/* Right: Sticky Pre-Check & Live Summary */}
        <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
          <Card>
            <CardHeader
              title="Duplicate Prevention Check"
              subtitle="Matches existing patients as you type"
            />
            <div className="p-4">
              {liveMatches.length === 0 ? (
                <div className="flex items-start gap-2.5 text-xs text-slate-600">
                  <UserCheck className="h-4 w-4 text-[#0F5E59] shrink-0 mt-0.5" />
                  <p>
                    Enter phone number or first + father's name to check for existing records before creating a duplicate file.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>{liveMatches.length} potential match(es) found</span>
                  </div>
                  <ul className="divide-y divide-slate-200 border border-amber-200 rounded-md bg-amber-50/40">
                    {liveMatches.map((m) => (
                      <li key={m.id} className="p-3">
                        <p className="text-xs font-semibold text-slate-900">{m.full_name}</p>
                        <p className="mt-0.5 text-[11px] text-slate-600">
                          <span className="font-mono-tabular">{m.patient_code}</span> · {m.gender} · {m.age_display}
                        </p>
                        <p className="mt-0.5 text-[11px] text-amber-800">{m.match_reason}</p>
                        <button
                          type="button"
                          onClick={() => navigate(`/patients/${m.id}`)}
                          className="mt-1.5 text-xs font-medium text-[#0F5E59] hover:underline cursor-pointer"
                        >
                          Open Existing Record →
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Record Preview" subtitle="Summary before saving" />
            <div className="p-4 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Full Name:</span>
                <span className="font-medium text-slate-900 text-right">
                  {fullNamePreview || '—'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Gender:</span>
                <span className="font-medium text-slate-900">{gender}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Phone:</span>
                <span className="font-mono-tabular font-medium text-slate-900">
                  {phoneNumber || '—'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Location:</span>
                <span className="font-medium text-slate-900 text-right">
                  {[woreda, zoneOrCity, region].filter(Boolean).join(', ')}
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Duplicate Confirmation Modal */}
      <Modal
        open={Boolean(duplicateModalCandidates)}
        onClose={() => setDuplicateModalCandidates(null)}
        title="Possible Duplicate Patient Found"
        subtitle="Review existing records below before creating a new Patient ID."
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setDuplicateModalCandidates(null)}>
              Go Back & Edit
            </Button>
            <Button
              variant="secondary"
              loading={submitting}
              onClick={() => void submitRegistration(true)}
            >
              Confirm Distinct Person & Register
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-slate-600">
            The system detected one or more patients with matching phone numbers or demographics. If the patient is returning, open their existing profile instead of creating a duplicate card.
          </p>
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
            {duplicateModalCandidates?.map((cand) => (
              <div key={cand.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{cand.full_name}</p>
                  <p className="text-xs text-slate-600">
                    <span className="font-mono-tabular font-medium">{cand.patient_code}</span> · {cand.gender} ·{' '}
                    {cand.age_display} · {cand.phone_number ?? 'No phone'}
                  </p>
                  <p className="mt-0.5 text-xs text-amber-800">
                    Match: {cand.match_reason} ({cand.woreda}, {cand.zone_or_city})
                  </p>
                </div>
                <Button size="sm" onClick={() => navigate(`/patients/${cand.id}`)}>
                  Use Existing Patient
                </Button>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      <PatientCardPrint
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        patient={registeredPatient}
        hospitalName={hospitalName}
        hospitalLocation={hospitalLocation}
      />
    </div>
  );
}
