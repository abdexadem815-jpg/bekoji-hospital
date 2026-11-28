import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CalendarPlus, Edit3, Printer } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, ApiError } from '../services/api.ts';
import {
  ETHIOPIAN_REGIONS,
  formatFullName,
  formatPatientAge,
  validatePatientInput,
} from '../../shared/validation.ts';
import { formatTime12h } from '../../shared/appointmentRules.ts';
import type { Appointment, Gender, Patient } from '../../shared/types.ts';
import { PageHeader } from '../components/layout/PageHeader.tsx';
import { Card, CardHeader } from '../components/ui/Card.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Modal } from '../components/ui/Modal.tsx';
import { Input, Select } from '../components/ui/FormField.tsx';
import { StatusTag } from '../components/ui/StatusTag.tsx';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/ui/States.tsx';
import { PatientCardPrint } from '../components/print/PatientCardPrint.tsx';

export function PatientDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hasPermission, hospitalName, hospitalLocation } = useAuth();
  const { showToast } = useToast();

  const [patient, setPatient] = useState<Patient | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [printOpen, setPrintOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Edit form states
  const [firstName, setFirstName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [grandfatherName, setGrandfatherName] = useState('');
  const [gender, setGender] = useState<Gender>('Male');
  const [isAgeEstimated, setIsAgeEstimated] = useState(false);
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [estimatedAge, setEstimatedAge] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [region, setRegion] = useState('Oromia');
  const [zoneOrCity, setZoneOrCity] = useState('');
  const [woreda, setWoreda] = useState('');
  const [kebeleOrAddress, setKebeleOrAddress] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ data: { patient: Patient; appointments: Appointment[] } }>(
        `/api/patients/${id}`
      );
      setPatient(res.data.patient);
      setAppointments(res.data.appointments);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load patient record.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const openEditModal = () => {
    if (!patient) return;
    setFirstName(patient.first_name);
    setFatherName(patient.father_name);
    setGrandfatherName(patient.grandfather_name ?? '');
    setGender(patient.gender);
    setIsAgeEstimated(patient.is_age_estimated);
    setDateOfBirth(patient.date_of_birth ? patient.date_of_birth.slice(0, 10) : '');
    setEstimatedAge(
      patient.estimated_age_years !== null && patient.estimated_age_years !== undefined
        ? String(patient.estimated_age_years)
        : ''
    );
    setPhoneNumber(patient.phone_number ?? '');
    setRegion(patient.region);
    setZoneOrCity(patient.zone_or_city);
    setWoreda(patient.woreda);
    setKebeleOrAddress(patient.kebele_or_address ?? '');
    setEmergencyName(patient.emergency_contact_name ?? '');
    setEmergencyPhone(patient.emergency_contact_phone ?? '');
    setFieldErrors({});
    setEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return;

    const payload = {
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
    };

    const validation = validatePatientInput(payload);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }

    setSaving(true);
    try {
      const res = await apiRequest<{ data: Patient }>(`/api/patients/${patient.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setPatient(res.data);
      setEditOpen(false);
      showToast('success', 'Patient record updated');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.details?.fields) setFieldErrors(err.details.fields as Record<string, string>);
        showToast('error', 'Update failed', err.message);
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <LoadingSkeleton rows={6} />
      </Card>
    );
  }

  if (error || !patient) {
    return <ErrorState message={error ?? 'Patient not found.'} onRetry={() => void loadDetail()} />;
  }

  const fullName = formatFullName(patient.first_name, patient.father_name, patient.grandfather_name);
  const ageText = formatPatientAge(patient.date_of_birth, patient.estimated_age_years, patient.is_age_estimated);

  return (
    <div>
      <PageHeader
        title={fullName}
        subtitle={`Patient ID: ${patient.patient_code} · ${patient.gender} · ${ageText}`}
        actions={
          <>
            {hasPermission('patients.print_card') && (
              <Button variant="outline" onClick={() => setPrintOpen(true)}>
                <Printer className="h-4 w-4" />
                Print Card
              </Button>
            )}
            {hasPermission('patients.update') && (
              <Button variant="outline" onClick={openEditModal}>
                <Edit3 className="h-4 w-4" />
                Edit Details
              </Button>
            )}
            {hasPermission('appointments.create') && (
              <Button onClick={() => navigate(`/appointments?book=1&patientId=${patient.id}`)}>
                <CalendarPlus className="h-4 w-4" />
                Book Appointment
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Demographics & Registration History */}
        <div className="lg:col-span-5 space-y-6">
          <Card>
            <CardHeader title="Patient Demographics" subtitle="Verified registration details" />
            <dl className="divide-y divide-slate-200 px-5 text-sm">
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-slate-500">Patient ID</dt>
                <dd className="font-mono-tabular font-semibold text-[#0F5E59]">{patient.patient_code}</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-slate-500">Gender & Age</dt>
                <dd className="font-medium text-slate-900">
                  {patient.gender} · {ageText}
                </dd>
              </div>
              {patient.date_of_birth && (
                <div className="py-3 flex justify-between gap-4">
                  <dt className="text-slate-500">Date of Birth</dt>
                  <dd className="font-mono-tabular text-slate-900">{patient.date_of_birth.slice(0, 10)}</dd>
                </div>
              )}
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-slate-500">Phone Number</dt>
                <dd className="font-mono-tabular text-slate-900">{patient.phone_number ?? 'Not provided'}</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-slate-500">Address</dt>
                <dd className="text-right text-slate-900">
                  {[patient.kebele_or_address, patient.woreda, patient.zone_or_city, patient.region]
                    .filter(Boolean)
                    .join(', ')}
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-slate-500">Emergency Contact</dt>
                <dd className="text-right text-slate-900">
                  {patient.emergency_contact_name
                    ? `${patient.emergency_contact_name}${patient.emergency_contact_phone ? ` (${patient.emergency_contact_phone})` : ''}`
                    : 'Not provided'}
                </dd>
              </div>
            </dl>
          </Card>

          <Card>
            <CardHeader title="Registration History" />
            <dl className="divide-y divide-slate-200 px-5 text-sm">
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-slate-500">Registered Date</dt>
                <dd className="font-mono-tabular text-slate-900">{patient.registered_at.slice(0, 16)}</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-slate-500">Registered By</dt>
                <dd className="text-slate-900">{patient.registered_by_name ?? 'Hospital Staff'}</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-slate-500">Last Updated</dt>
                <dd className="font-mono-tabular text-slate-900">{patient.updated_at.slice(0, 16)}</dd>
              </div>
            </dl>
          </Card>
        </div>

        {/* Appointment History */}
        <div className="lg:col-span-7">
          <Card>
            <CardHeader
              title="Appointment History"
              subtitle={`${appointments.length} recorded visit(s)`}
            />
            {appointments.length === 0 ? (
              <EmptyState
                title="No appointments recorded"
                description="This patient does not have any scheduled or past appointments yet."
                actionLabel={hasPermission('appointments.create') ? 'Book First Appointment' : undefined}
                onAction={
                  hasPermission('appointments.create')
                    ? () => navigate(`/appointments?book=1&patientId=${patient.id}`)
                    : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5 text-xs font-semibold text-slate-600">Date & Time</th>
                      <th className="px-4 py-2.5 text-xs font-semibold text-slate-600">Department & Doctor</th>
                      <th className="px-4 py-2.5 text-xs font-semibold text-slate-600">Reason</th>
                      <th className="px-4 py-2.5 text-xs font-semibold text-slate-600">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {appointments.map((a) => (
                      <tr key={a.id}>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="font-mono-tabular text-xs font-semibold text-slate-900">
                            {a.appointment_date}
                          </p>
                          <p className="font-mono-tabular text-xs text-slate-500">
                            {formatTime12h(a.appointment_time)} · {a.appointment_code}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-medium text-slate-900">{a.department_name}</p>
                          <p className="text-xs text-slate-500">{a.doctor_name}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">{a.reason_for_visit}</td>
                        <td className="px-4 py-3">
                          <StatusTag status={a.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Edit Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Patient Information"
        subtitle={`Patient ID: ${patient.patient_code}`}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="First Name"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              error={fieldErrors.first_name}
            />
            <Input
              label="Father's Name"
              required
              value={fatherName}
              onChange={(e) => setFatherName(e.target.value)}
              error={fieldErrors.father_name}
            />
            <Input
              label="Grandfather's Name"
              value={grandfatherName}
              onChange={(e) => setGrandfatherName(e.target.value)}
              error={fieldErrors.grandfather_name}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Gender"
              required
              value={gender}
              onChange={(e) => setGender(e.target.value as Gender)}
            >
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </Select>
            <Select
              label="Age Type"
              value={isAgeEstimated ? 'est' : 'dob'}
              onChange={(e) => setIsAgeEstimated(e.target.value === 'est')}
            >
              <option value="dob">Exact Date of Birth</option>
              <option value="est">Estimated Age</option>
            </Select>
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
                label="Estimated Age"
                type="number"
                required
                value={estimatedAge}
                onChange={(e) => setEstimatedAge(e.target.value)}
                error={fieldErrors.estimated_age_years}
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Phone Number"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              error={fieldErrors.phone_number}
            />
            <Input
              label="Emergency Contact"
              value={emergencyName}
              onChange={(e) => setEmergencyName(e.target.value)}
            />
            <Input
              label="Emergency Phone"
              value={emergencyPhone}
              onChange={(e) => setEmergencyPhone(e.target.value)}
              error={fieldErrors.emergency_contact_phone}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select label="Region" required value={region} onChange={(e) => setRegion(e.target.value)}>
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
            />
            <Input
              label="Woreda"
              required
              value={woreda}
              onChange={(e) => setWoreda(e.target.value)}
              error={fieldErrors.woreda}
            />
            <Input
              label="Kebele / Address"
              value={kebeleOrAddress}
              onChange={(e) => setKebeleOrAddress(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      <PatientCardPrint
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        patient={patient}
        hospitalName={hospitalName}
        hospitalLocation={hospitalLocation}
      />
    </div>
  );
}
