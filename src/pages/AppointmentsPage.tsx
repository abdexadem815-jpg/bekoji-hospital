import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Printer,
  Search,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, ApiError } from '../services/api.ts';
import { formatFullName } from '../../shared/validation.ts';
import { formatTime12h } from '../../shared/appointmentRules.ts';
import type {
  Appointment,
  AppointmentStatus,
  Department,
  Doctor,
  Patient,
  TimeSlotOption,
} from '../../shared/types.ts';
import { PageHeader } from '../components/layout/PageHeader.tsx';
import { Card } from '../components/ui/Card.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Modal } from '../components/ui/Modal.tsx';
import { Input, Select, Textarea } from '../components/ui/FormField.tsx';
import { StatusTag } from '../components/ui/StatusTag.tsx';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/ui/States.tsx';
import { AppointmentSlipPrint } from '../components/print/AppointmentSlipPrint.tsx';

function getTodayIso(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

function addDays(dateIso: string, days: number): string {
  const d = new Date(`${dateIso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

function getWeekDates(dateIso: string): string[] {
  const base = new Date(`${dateIso}T00:00:00`);
  const day = base.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(base);
  mon.setDate(base.getDate() + diffToMon);
  return Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(mon);
    d.setDate(mon.getDate() + i);
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0'),
    ].join('-');
  });
}

export function AppointmentsPage() {
  const { hasPermission, hospitalName, hospitalLocation } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [view, setView] = useState<'daily' | 'weekly'>('daily');
  const [date, setDate] = useState(getTodayIso());
  const [departmentId, setDepartmentId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [q, setQ] = useState('');

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Booking Modal States
  const [bookOpen, setBookOpen] = useState(false);
  const [patientQuery, setPatientQuery] = useState('');
  const [patientOptions, setPatientOptions] = useState<Patient[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [bookDeptId, setBookDeptId] = useState('');
  const [bookDoctorId, setBookDoctorId] = useState('');
  const [bookDate, setBookDate] = useState(getTodayIso());
  const [bookTime, setBookTime] = useState('');
  const [bookReason, setBookReason] = useState('');
  const [slotOptions, setSlotOptions] = useState<TimeSlotOption[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsClinicNote, setSlotsClinicNote] = useState<string | null>(null);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);

  // Reschedule Modal States
  const [rescheduleAppt, setRescheduleAppt] = useState<Appointment | null>(null);
  const [reschedDoctorId, setReschedDoctorId] = useState('');
  const [reschedDate, setReschedDate] = useState('');
  const [reschedTime, setReschedTime] = useState('');
  const [reschedSlots, setReschedSlots] = useState<TimeSlotOption[]>([]);
  const [reschedSlotsLoading, setReschedSlotsLoading] = useState(false);
  const [reschedSubmitting, setReschedSubmitting] = useState(false);

  // Cancel Modal States
  const [cancelAppt, setCancelAppt] = useState<Appointment | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  // Print Slip
  const [printAppt, setPrintAppt] = useState<Appointment | null>(null);

  const loadMetadata = useCallback(async () => {
    try {
      const [deptRes, docRes] = await Promise.all([
        apiRequest<{ data: Department[] }>('/api/departments?activeOnly=true'),
        apiRequest<{ data: Doctor[] }>('/api/doctors?activeOnly=true'),
      ]);
      setDepartments(deptRes.data);
      setDoctors(docRes.data);
    } catch {
      // Handled by main error if needed
    }
  }, []);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ view, date });
      if (departmentId) params.set('departmentId', departmentId);
      if (doctorId) params.set('doctorId', doctorId);
      if (statusFilter !== 'All') params.set('status', statusFilter);
      if (q.trim()) params.set('q', q.trim());

      const res = await apiRequest<{ data: Appointment[] }>(`/api/appointments?${params.toString()}`);
      setAppointments(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load appointments.');
    } finally {
      setLoading(false);
    }
  }, [view, date, departmentId, doctorId, statusFilter, q]);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAppointments();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadAppointments]);

  // Open booking modal automatically from URL query (?book=1&patientId=...)
  useEffect(() => {
    if (searchParams.get('book') === '1' && hasPermission('appointments.create')) {
      setBookOpen(true);
      const pid = searchParams.get('patientId');
      if (pid) {
        apiRequest<{ data: { patient: Patient } }>(`/api/patients/${pid}`)
          .then((res) => setSelectedPatient(res.data.patient))
          .catch(() => {});
      }
      const next = new URLSearchParams(searchParams);
      next.delete('book');
      next.delete('patientId');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, hasPermission]);

  // Search patients inside Booking Modal
  useEffect(() => {
    if (!bookOpen || patientQuery.trim().length < 2) {
      setPatientOptions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiRequest<{ data: Patient[] }>(
          `/api/patients?q=${encodeURIComponent(patientQuery.trim())}&limit=8`
        );
        setPatientOptions(res.data);
      } catch {
        setPatientOptions([]);
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [bookOpen, patientQuery]);

  // Fetch available slots for Booking Modal
  useEffect(() => {
    if (!bookOpen || !bookDoctorId || !bookDate) {
      setSlotOptions([]);
      setSlotsClinicNote(null);
      return;
    }
    setSlotsLoading(true);
    apiRequest<{
      data: { hasClinicHours: boolean; clinicHours: string | null; slots: TimeSlotOption[] };
    }>(`/api/appointments/available-slots?doctorId=${bookDoctorId}&date=${bookDate}`)
      .then((res) => {
        setSlotOptions(res.data.slots);
        setSlotsClinicNote(
          res.data.hasClinicHours
            ? `Clinic hours: ${res.data.clinicHours}`
            : 'Doctor is not scheduled to work on this day.'
        );
        setBookTime('');
      })
      .catch((err) => {
        setSlotOptions([]);
        setSlotsClinicNote(err instanceof ApiError ? err.message : 'Unable to fetch slots.');
      })
      .finally(() => setSlotsLoading(false));
  }, [bookOpen, bookDoctorId, bookDate]);

  // Fetch available slots for Reschedule Modal
  useEffect(() => {
    if (!rescheduleAppt || !reschedDoctorId || !reschedDate) {
      setReschedSlots([]);
      return;
    }
    setReschedSlotsLoading(true);
    apiRequest<{ data: { slots: TimeSlotOption[] } }>(
      `/api/appointments/available-slots?doctorId=${reschedDoctorId}&date=${reschedDate}&excludeAppointmentId=${rescheduleAppt.id}`
    )
      .then((res) => {
        setReschedSlots(res.data.slots);
        setReschedTime('');
      })
      .catch(() => setReschedSlots([]))
      .finally(() => setReschedSlotsLoading(false));
  }, [rescheduleAppt, reschedDoctorId, reschedDate]);

  const filteredDoctorsForBook = bookDeptId
    ? doctors.filter((d) => d.department_id === Number(bookDeptId))
    : doctors;

  const handleBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) {
      showToast('warning', 'Select a patient first');
      return;
    }
    if (!bookDeptId || !bookDoctorId || !bookDate || !bookTime) {
      showToast('warning', 'Select department, doctor, date, and an available time slot');
      return;
    }

    setBookingSubmitting(true);
    try {
      const res = await apiRequest<{ data: Appointment }>('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: selectedPatient.id,
          department_id: Number(bookDeptId),
          doctor_id: Number(bookDoctorId),
          appointment_date: bookDate,
          appointment_time: bookTime,
          reason_for_visit: bookReason,
        }),
      });
      showToast('success', 'Appointment booked', `ID ${res.data.appointment_code}`);
      setBookOpen(false);
      setBookReason('');
      setBookTime('');
      setSelectedPatient(null);
      setPatientQuery('');
      setDate(res.data.appointment_date);
      setPrintAppt(res.data);
      await loadAppointments();
    } catch (err) {
      showToast('error', 'Booking failed', err instanceof ApiError ? err.message : 'Unable to book.');
    } finally {
      setBookingSubmitting(false);
    }
  };

  const handleStatusChange = async (appt: Appointment, nextStatus: AppointmentStatus) => {
    try {
      await apiRequest(`/api/appointments/${appt.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast('success', `Marked as ${nextStatus}`);
      await loadAppointments();
    } catch (err) {
      showToast('error', 'Action failed', err instanceof ApiError ? err.message : 'Unable to update status.');
    }
  };

  const handleCancelConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelAppt) return;
    setCancelSubmitting(true);
    try {
      await apiRequest(`/api/appointments/${cancelAppt.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Cancelled', cancellation_reason: cancelReason }),
      });
      showToast('success', 'Appointment cancelled');
      setCancelAppt(null);
      setCancelReason('');
      await loadAppointments();
    } catch (err) {
      showToast('error', 'Cancellation failed', err instanceof ApiError ? err.message : 'Unable to cancel.');
    } finally {
      setCancelSubmitting(false);
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleAppt || !reschedTime) {
      showToast('warning', 'Please select an available time slot');
      return;
    }
    setReschedSubmitting(true);
    try {
      await apiRequest(`/api/appointments/${rescheduleAppt.id}/reschedule`, {
        method: 'PATCH',
        body: JSON.stringify({
          doctor_id: Number(reschedDoctorId),
          appointment_date: reschedDate,
          appointment_time: reschedTime,
        }),
      });
      showToast('success', 'Appointment rescheduled');
      setRescheduleAppt(null);
      await loadAppointments();
    } catch (err) {
      showToast('error', 'Reschedule failed', err instanceof ApiError ? err.message : 'Unable to reschedule.');
    } finally {
      setReschedSubmitting(false);
    }
  };

  const weekDates = getWeekDates(date);

  return (
    <div>
      <PageHeader
        title="Appointments"
        subtitle="Manage daily and weekly outpatient clinic schedules, check-ins, and slot availability"
        actions={
          hasPermission('appointments.create') ? (
            <Button onClick={() => setBookOpen(true)}>
              <CalendarPlus className="h-4 w-4" />
              Book Appointment
            </Button>
          ) : null
        }
      />

      {/* Toolbar */}
      <Card className="mb-5 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Segmented Daily / Weekly Toggle */}
          <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setView('daily')}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                view === 'daily' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daily Schedule
            </button>
            <button
              type="button"
              onClick={() => setView('weekly')}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                view === 'weekly' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Weekly Schedule
            </button>
          </div>

          {/* Date Navigation */}
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDate(addDays(date, view === 'weekly' ? -7 : -1))}
              aria-label="Previous date"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-label="Select schedule date"
              className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-mono-tabular text-slate-900 focus:border-[#0F5E59] focus:outline-none"
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDate(addDays(date, view === 'weekly' ? 7 : 1))}
              aria-label="Next date"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDate(getTodayIso())}>
              Today
            </Button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search Appt ID, Patient, Doctor…"
              aria-label="Search appointments"
              className="h-9 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-xs text-slate-900 focus:border-[#0F5E59] focus:outline-none"
            />
          </div>

          <select
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setDoctorId('');
            }}
            aria-label="Filter by department"
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#0F5E59] focus:outline-none"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={doctorId}
            onChange={(e) => setDoctorId(e.target.value)}
            aria-label="Filter by doctor"
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#0F5E59] focus:outline-none"
          >
            <option value="">All Doctors</option>
            {doctors
              .filter((doc) => !departmentId || doc.department_id === Number(departmentId))
              .map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.full_name}
                </option>
              ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#0F5E59] focus:outline-none"
          >
            <option value="All">All Statuses</option>
            <option value="Scheduled">Scheduled</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Checked In">Checked In</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
            <option value="No Show">No Show</option>
          </select>
        </div>
      </Card>

      {/* Schedule Content */}
      {loading ? (
        <Card>
          <LoadingSkeleton rows={6} />
        </Card>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadAppointments()} />
      ) : view === 'daily' ? (
        appointments.length === 0 ? (
          <Card>
            <EmptyState
              title={`No appointments on ${date}`}
              description="No appointments matched your selected filters for this day."
              actionLabel={hasPermission('appointments.create') ? 'Book Appointment' : undefined}
              onAction={hasPermission('appointments.create') ? () => setBookOpen(true) : undefined}
            />
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 text-xs font-semibold text-slate-600">Time & ID</th>
                    <th className="px-4 py-3 text-xs font-semibold text-slate-600">Patient</th>
                    <th className="px-4 py-3 text-xs font-semibold text-slate-600">Department & Doctor</th>
                    <th className="px-4 py-3 text-xs font-semibold text-slate-600">Reason for Visit</th>
                    <th className="px-4 py-3 text-xs font-semibold text-slate-600">Status</th>
                    <th className="px-4 py-3 text-xs font-semibold text-slate-600 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {appointments.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-mono-tabular text-xs font-bold text-slate-900">
                          {formatTime12h(a.appointment_time)}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-slate-500">{a.appointment_code}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          to={`/patients/${a.patient_id}`}
                          className="font-medium text-slate-900 hover:text-[#0F5E59]"
                        >
                          {a.patient_name}
                        </Link>
                        <p className="text-xs text-slate-500 font-mono-tabular">
                          {a.patient_code}
                          {a.patient_phone ? ` · ${a.patient_phone}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs font-medium text-slate-900">{a.department_name}</p>
                        <p className="text-xs text-slate-500">{a.doctor_name}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 max-w-xs">
                        {a.reason_for_visit}
                        {a.cancellation_reason && (
                          <p className="mt-0.5 text-[11px] text-rose-700">
                            Cancel reason: {a.cancellation_reason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusTag status={a.status} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {a.status === 'Scheduled' && hasPermission('appointments.reschedule') && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void handleStatusChange(a, 'Confirmed')}
                            >
                              Confirm
                            </Button>
                          )}
                          {(a.status === 'Scheduled' || a.status === 'Confirmed') &&
                            hasPermission('appointments.checkin') && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => void handleStatusChange(a, 'Checked In')}
                              >
                                Check In
                              </Button>
                            )}
                          {a.status === 'Checked In' && hasPermission('appointments.complete') && (
                            <Button
                              size="sm"
                              onClick={() => void handleStatusChange(a, 'Completed')}
                            >
                              Complete
                            </Button>
                          )}
                          {(a.status === 'Scheduled' || a.status === 'Confirmed') &&
                            hasPermission('appointments.noshow') && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => void handleStatusChange(a, 'No Show')}
                              >
                                No Show
                              </Button>
                            )}
                          {(a.status === 'Scheduled' || a.status === 'Confirmed') &&
                            hasPermission('appointments.reschedule') && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setRescheduleAppt(a);
                                  setReschedDoctorId(String(a.doctor_id));
                                  setReschedDate(a.appointment_date);
                                  setReschedTime('');
                                }}
                              >
                                Reschedule
                              </Button>
                            )}
                          {['Scheduled', 'Confirmed', 'Checked In'].includes(a.status) &&
                            hasPermission('appointments.cancel') && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                                onClick={() => {
                                  setCancelAppt(a);
                                  setCancelReason('');
                                }}
                              >
                                Cancel
                              </Button>
                            )}
                          {hasPermission('appointments.print_slip') && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setPrintAppt(a)}
                              aria-label={`Print slip for ${a.appointment_code}`}
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : (
        /* Weekly View */
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDates.map((dayIso) => {
            const dayItems = appointments.filter((a) => a.appointment_date === dayIso);
            const dayLabel = new Intl.DateTimeFormat('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            }).format(new Date(`${dayIso}T00:00:00`));
            const isToday = dayIso === getTodayIso();

            return (
              <Card
                key={dayIso}
                className={`flex flex-col min-h-[220px] ${
                  isToday ? 'border-[#0F5E59]' : ''
                }`}
              >
                <div
                  className={`border-b px-3 py-2 flex items-center justify-between ${
                    isToday ? 'bg-[#E6F2F1] border-[#99D5D0]' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setDate(dayIso);
                      setView('daily');
                    }}
                    className="text-xs font-semibold text-slate-900 hover:text-[#0F5E59] cursor-pointer text-left"
                  >
                    {dayLabel}
                  </button>
                  <span className="font-mono-tabular text-[11px] font-medium text-slate-600">
                    {dayItems.length}
                  </span>
                </div>
                <div className="p-2 space-y-1.5 flex-1">
                  {dayItems.length === 0 ? (
                    <p className="py-6 text-center text-[11px] text-slate-400">No visits</p>
                  ) : (
                    dayItems.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setDate(dayIso);
                          setView('daily');
                        }}
                        className="w-full rounded border border-slate-200 bg-white p-2 text-left hover:border-[#0F5E59] transition-colors cursor-pointer"
                      >
                        <p className="font-mono-tabular text-[11px] font-semibold text-[#0F5E59]">
                          {formatTime12h(a.appointment_time)}
                        </p>
                        <p className="truncate text-xs font-medium text-slate-900">{a.patient_name}</p>
                        <p className="truncate text-[11px] text-slate-500">{a.doctor_name}</p>
                      </button>
                    ))
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Book Appointment Modal */}
      <Modal
        open={bookOpen}
        onClose={() => setBookOpen(false)}
        title="Book Outpatient Appointment"
        subtitle="Select patient, department, doctor, and an available time slot"
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleBookSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <div className="md:col-span-6 space-y-4">
            {/* Patient Lookup */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Patient <span className="text-rose-600">*</span>
              </label>
              {selectedPatient ? (
                <div className="flex items-center justify-between gap-2 rounded-md border border-[#99D5D0] bg-[#E6F2F1] px-3 py-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {formatFullName(
                        selectedPatient.first_name,
                        selectedPatient.father_name,
                        selectedPatient.grandfather_name
                      )}
                    </p>
                    <p className="text-xs text-slate-600 font-mono-tabular">
                      {selectedPatient.patient_code}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setSelectedPatient(null);
                      setPatientQuery('');
                    }}
                  >
                    Change
                  </Button>
                </div>
              ) : (
                <div className="relative">
                  <input
                    type="search"
                    value={patientQuery}
                    onChange={(e) => setPatientQuery(e.target.value)}
                    placeholder="Type patient name, ID, or phone…"
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0F5E59] focus:outline-none"
                  />
                  {patientOptions.length > 0 && (
                    <ul className="mt-1 max-h-44 overflow-y-auto rounded-md border border-slate-200 bg-white divide-y divide-slate-100">
                      {patientOptions.map((p) => (
                        <li key={p.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPatient(p);
                              setPatientOptions([]);
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-slate-50 cursor-pointer"
                          >
                            <p className="text-xs font-semibold text-slate-900">
                              {formatFullName(p.first_name, p.father_name, p.grandfather_name)}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono-tabular">
                              {p.patient_code} · {p.phone_number ?? 'No phone'}
                            </p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <Select
              label="Department"
              required
              value={bookDeptId}
              onChange={(e) => {
                setBookDeptId(e.target.value);
                setBookDoctorId('');
                setBookTime('');
              }}
            >
              <option value="">Select department…</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>

            <Select
              label="Doctor"
              required
              disabled={!bookDeptId}
              value={bookDoctorId}
              onChange={(e) => setBookDoctorId(e.target.value)}
            >
              <option value="">
                {!bookDeptId
                  ? 'Select department first'
                  : filteredDoctorsForBook.length === 0
                    ? 'No active doctors in this department'
                    : 'Select available doctor…'}
              </option>
              {filteredDoctorsForBook.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.full_name} ({doc.specialty})
                </option>
              ))}
            </Select>

            <Input
              label="Appointment Date"
              type="date"
              required
              min={getTodayIso()}
              value={bookDate}
              onChange={(e) => setBookDate(e.target.value)}
            />

            <Textarea
              label="Reason for Visit"
              required
              rows={2}
              value={bookReason}
              onChange={(e) => setBookReason(e.target.value)}
              placeholder="e.g. Follow-up blood pressure check"
            />
          </div>

          {/* Right: Real-Time Time Slot Grid */}
          <div className="md:col-span-6 flex flex-col">
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Available Time Slots <span className="text-rose-600">*</span>
            </label>
            {slotsClinicNote && (
              <p className="mb-2 text-xs text-slate-600">{slotsClinicNote}</p>
            )}

            <div className="flex-1 rounded-md border border-slate-200 bg-slate-50 p-3 min-h-[240px]">
              {!bookDoctorId ? (
                <p className="py-12 text-center text-xs text-slate-500">
                  Select a department, doctor, and date to load real-time slot availability.
                </p>
              ) : slotsLoading ? (
                <p className="py-12 text-center text-xs text-slate-500">Checking doctor schedule…</p>
              ) : slotOptions.length === 0 ? (
                <p className="py-12 text-center text-xs text-amber-800">
                  No clinic hours configured for this doctor on the selected weekday.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {slotOptions.map((slot) => {
                    const isAvailable = slot.status === 'available';
                    const isSelected = bookTime === slot.time;
                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => setBookTime(slot.time)}
                        className={`rounded-md border px-2 py-2 text-center transition-colors ${
                          isSelected
                            ? 'border-[#65A30D] bg-[#F7FEE7] ring-2 ring-[#65A30D]/40 text-slate-900 cursor-pointer'
                            : isAvailable
                              ? 'border-slate-300 bg-white text-slate-900 hover:border-[#0F5E59] cursor-pointer'
                              : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        <p className="font-mono-tabular text-xs font-semibold">
                          {formatTime12h(slot.time)}
                        </p>
                        <p className="text-[10px] mt-0.5">{slot.label}</p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setBookOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={bookingSubmitting}>
                Confirm Booking
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        open={Boolean(rescheduleAppt)}
        onClose={() => setRescheduleAppt(null)}
        title="Reschedule Appointment"
        subtitle={
          rescheduleAppt
            ? `${rescheduleAppt.appointment_code} · ${rescheduleAppt.patient_name}`
            : ''
        }
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleRescheduleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Doctor"
              value={reschedDoctorId}
              onChange={(e) => setReschedDoctorId(e.target.value)}
            >
              {doctors
                .filter((d) => !rescheduleAppt || d.department_id === rescheduleAppt.department_id)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name}
                  </option>
                ))}
            </Select>
            <Input
              label="New Date"
              type="date"
              min={getTodayIso()}
              value={reschedDate}
              onChange={(e) => setReschedDate(e.target.value)}
            />
          </div>

          <div>
            <p className="text-sm font-medium text-slate-700 mb-2">Select New Time Slot</p>
            {reschedSlotsLoading ? (
              <p className="text-xs text-slate-500">Loading available slots…</p>
            ) : reschedSlots.length === 0 ? (
              <p className="text-xs text-amber-800">Doctor has no clinic hours on this weekday.</p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto">
                {reschedSlots.map((slot) => (
                  <button
                    key={slot.time}
                    type="button"
                    disabled={slot.status !== 'available'}
                    onClick={() => setReschedTime(slot.time)}
                    className={`rounded-md border px-2 py-1.5 text-center text-xs ${
                      reschedTime === slot.time
                        ? 'border-[#65A30D] bg-[#F7FEE7] font-semibold'
                        : slot.status === 'available'
                          ? 'border-slate-300 bg-white hover:border-[#0F5E59] cursor-pointer'
                          : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <span className="font-mono-tabular">{formatTime12h(slot.time)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button variant="outline" onClick={() => setRescheduleAppt(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={reschedSubmitting}>
              Save New Time
            </Button>
          </div>
        </form>
      </Modal>

      {/* Cancel Confirmation Modal */}
      <Modal
        open={Boolean(cancelAppt)}
        onClose={() => setCancelAppt(null)}
        title="Cancel Appointment"
        subtitle={cancelAppt ? `${cancelAppt.appointment_code} · ${cancelAppt.patient_name}` : ''}
      >
        <form onSubmit={handleCancelConfirm} className="space-y-4">
          <Textarea
            label="Reason for Cancellation"
            required
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="e.g. Patient requested postponement"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCancelAppt(null)}>
              Keep Appointment
            </Button>
            <Button type="submit" variant="danger" loading={cancelSubmitting}>
              Confirm Cancellation
            </Button>
          </div>
        </form>
      </Modal>

      <AppointmentSlipPrint
        open={Boolean(printAppt)}
        onClose={() => setPrintAppt(null)}
        appointment={printAppt}
        hospitalName={hospitalName}
        hospitalLocation={hospitalLocation}
      />
    </div>
  );
}
