import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarPlus, Search, UserPlus, CalendarClock, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, ApiError } from '../services/api.ts';
import { formatFullName, formatPatientAge } from '../../shared/validation.ts';
import { formatTime12h } from '../../shared/appointmentRules.ts';
import type { AppointmentStatus, DashboardSummary } from '../../shared/types.ts';
import { PageHeader } from '../components/layout/PageHeader.tsx';
import { StatTile } from '../components/ui/StatTile.tsx';
import { Card, CardHeader } from '../components/ui/Card.tsx';
import { Button } from '../components/ui/Button.tsx';
import { StatusTag } from '../components/ui/StatusTag.tsx';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/ui/States.tsx';

export function DashboardPage() {
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ data: DashboardSummary }>('/api/dashboard/summary');
      setData(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load dashboard summary.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const handleQuickStatus = async (apptId: number, status: AppointmentStatus) => {
    setUpdatingId(apptId);
    try {
      await apiRequest(`/api/appointments/${apptId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast('success', `Appointment marked as ${status}`);
      await loadSummary();
    } catch (err) {
      showToast('error', 'Update failed', err instanceof ApiError ? err.message : 'Unable to update status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const todayFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date());

  return (
    <div>
      <PageHeader
        title={`Welcome, ${user?.full_name ?? 'Staff'}`}
        subtitle={`${user?.role_name ?? 'Hospital Staff'} · ${todayFormatted}`}
        actions={
          <>
            {hasPermission('patients.create') && (
              <Button onClick={() => navigate('/patients/register')}>
                <UserPlus className="h-4 w-4" />
                Register New Patient
              </Button>
            )}
            {hasPermission('appointments.create') && (
              <Button variant="outline" onClick={() => navigate('/appointments?book=1')}>
                <CalendarPlus className="h-4 w-4" />
                Book Appointment
              </Button>
            )}
            {hasPermission('patients.read') && (
              <Button variant="outline" onClick={() => navigate('/patients')}>
                <Search className="h-4 w-4" />
                Search Patient
              </Button>
            )}
            {hasPermission('appointments.read') && (
              <Button variant="ghost" onClick={() => navigate('/appointments')}>
                <CalendarClock className="h-4 w-4" />
                Today's Schedule
              </Button>
            )}
          </>
        }
      />

      {error && (
        <div className="mb-6">
          <ErrorState message={error} onRetry={() => void loadSummary()} />
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-6">
        <StatTile
          label="Total Registered Patients"
          value={loading ? '—' : data?.stats.totalPatients ?? 0}
          hint="Active records"
          to={hasPermission('patients.read') ? '/patients' : undefined}
          accent="teal"
        />
        <StatTile
          label="Today's Appointments"
          value={loading ? '—' : data?.stats.todayAppointments ?? 0}
          hint="Scheduled for today"
          to={hasPermission('appointments.read') ? '/appointments' : undefined}
        />
        <StatTile
          label="Upcoming Appointments"
          value={loading ? '—' : data?.stats.upcomingAppointments ?? 0}
          hint="Future scheduled"
          to={hasPermission('appointments.read') ? '/appointments' : undefined}
        />
        <StatTile
          label="Completed Today"
          value={loading ? '—' : data?.stats.completedToday ?? 0}
          hint="Consultations finished"
          accent="lime"
        />
        <StatTile
          label="Cancelled / No Show"
          value={loading ? '—' : data?.stats.cancelledToday ?? 0}
          hint="Today's missed/cancelled"
        />
      </div>

      {/* Main 65 / 35 Workspace Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Today's Appointment Schedule */}
        <div className="lg:col-span-8 min-w-0">
          <Card>
            <CardHeader
              title="Today's Appointment Schedule"
              subtitle="Live outpatient queue ordered by appointment time"
              action={
                hasPermission('appointments.read') ? (
                  <Link
                    to="/appointments"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5E59] hover:underline whitespace-nowrap"
                  >
                    View all <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                ) : null
              }
            />

            {loading ? (
              <LoadingSkeleton rows={5} />
            ) : !data || data.todaySchedule.length === 0 ? (
              <EmptyState
                title="No appointments scheduled for today"
                description="Outpatient visits booked for today will appear here in chronological order."
                actionLabel={hasPermission('appointments.create') ? 'Book Appointment' : undefined}
                onAction={
                  hasPermission('appointments.create')
                    ? () => navigate('/appointments?book=1')
                    : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5 text-xs font-semibold text-slate-600">Time</th>
                      <th className="px-4 py-2.5 text-xs font-semibold text-slate-600">Patient</th>
                      <th className="px-4 py-2.5 text-xs font-semibold text-slate-600">Department & Doctor</th>
                      <th className="px-4 py-2.5 text-xs font-semibold text-slate-600">Status</th>
                      <th className="px-4 py-2.5 text-xs font-semibold text-slate-600 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.todaySchedule.map((appt) => (
                      <tr key={appt.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {formatTime12h(appt.appointment_time)}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            to={`/patients/${appt.patient_id}`}
                            className="font-medium text-slate-900 hover:text-[#0F5E59]"
                          >
                            {appt.patient_name}
                          </Link>
                          <p className="text-xs text-slate-500 font-mono-tabular">
                            {appt.patient_code}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-medium text-slate-900">{appt.department_name}</p>
                          <p className="text-xs text-slate-500">{appt.doctor_name}</p>
                        </td>
                        <td className="px-4 py-3">
                          <StatusTag status={appt.status} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {(appt.status === 'Scheduled' || appt.status === 'Confirmed') &&
                            hasPermission('appointments.checkin') && (
                              <Button
                                size="sm"
                                variant="secondary"
                                loading={updatingId === appt.id}
                                onClick={() => void handleQuickStatus(appt.id, 'Checked In')}
                              >
                                Check In
                              </Button>
                            )}
                          {appt.status === 'Checked In' && hasPermission('appointments.complete') && (
                            <Button
                              size="sm"
                              variant="primary"
                              loading={updatingId === appt.id}
                              onClick={() => void handleQuickStatus(appt.id, 'Completed')}
                            >
                              Complete
                            </Button>
                          )}
                          {(appt.status === 'Completed' ||
                            appt.status === 'Cancelled' ||
                            appt.status === 'No Show') && (
                            <Link
                              to="/appointments"
                              className="text-xs font-medium text-slate-500 hover:text-slate-900"
                            >
                              Details
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        {/* Right: Recent Registrations & Desk Activity */}
        <div className="lg:col-span-4 min-w-0 space-y-6">
          <Card>
            <CardHeader
              title="Recent Registrations"
              subtitle="Latest patients added to the registry"
              action={
                hasPermission('patients.read') ? (
                  <Link
                    to="/patients"
                    className="text-xs font-medium text-[#0F5E59] hover:underline whitespace-nowrap"
                  >
                    Directory
                  </Link>
                ) : null
              }
            />
            {loading ? (
              <LoadingSkeleton rows={4} />
            ) : !data || data.recentPatients.length === 0 ? (
              <EmptyState
                title="No patients registered yet"
                description="Newly registered patients will appear here immediately."
              />
            ) : (
              <ul className="divide-y divide-slate-200">
                {data.recentPatients.map((p) => (
                  <li key={p.id}>
                    <Link
                      to={`/patients/${p.id}`}
                      className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {formatFullName(p.first_name, p.father_name, p.grandfather_name)}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          <span className="font-mono-tabular">{p.patient_code}</span> · {p.gender} ·{' '}
                          {formatPatientAge(p.date_of_birth, p.estimated_age_years, p.is_age_estimated)}
                        </p>
                      </div>
                      <span className="text-xs text-slate-400 shrink-0">{p.woreda}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Recent Desk Activity"
              subtitle="Latest registration and scheduling events"
            />
            {loading ? (
              <LoadingSkeleton rows={4} />
            ) : !data || data.recentLogs.length === 0 ? (
              <p className="px-5 py-6 text-xs text-slate-500 text-center">No activity logged yet.</p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {data.recentLogs.slice(0, 5).map((log) => (
                  <li key={log.id} className="px-5 py-3">
                    <p className="text-xs font-medium text-slate-800">{log.summary}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {log.user_name ?? 'System'} ·{' '}
                      <span className="font-mono-tabular">{log.created_at.slice(0, 16)}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
