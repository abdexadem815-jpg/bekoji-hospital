import { useCallback, useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest, ApiError, getAuthToken } from '../services/api.ts';
import type { Department } from '../../shared/types.ts';
import { PageHeader } from '../components/layout/PageHeader.tsx';
import { Card, CardHeader } from '../components/ui/Card.tsx';
import { StatTile } from '../components/ui/StatTile.tsx';
import { Button } from '../components/ui/Button.tsx';
import { ErrorState, LoadingSkeleton } from '../components/ui/States.tsx';

interface ReportOverview {
  range: { from: string; to: string };
  newRegistrations: number;
  totalAppointments: number;
  statusCounts: Record<string, number>;
  departmentBreakdown: Array<{
    department_id: number;
    department_name: string;
    total: number;
    completed: number;
    cancelled: number;
    no_show: number;
  }>;
  genderBreakdown: Array<{ gender: string; count: number }>;
}

function defaultRange(): { from: string; to: string } {
  const now = new Date();
  const to = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
  const d = new Date(now);
  d.setDate(d.getDate() - 30);
  const from = [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
  return { from, to };
}

export function ReportsPage() {
  const { hasPermission } = useAuth();
  const initial = defaultRange();

  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [departmentId, setDepartmentId] = useState('');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [report, setReport] = useState<ReportOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ data: Department[] }>('/api/departments')
      .then((res) => setDepartments(res.data))
      .catch(() => {});
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ from, to });
      if (departmentId) params.set('departmentId', departmentId);
      const res = await apiRequest<{ data: ReportOverview }>(
        `/api/reports/overview?${params.toString()}`
      );
      setReport(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to generate report.');
    } finally {
      setLoading(false);
    }
  }, [from, to, departmentId]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleExportCsv = async () => {
    const token = getAuthToken();
    const res = await fetch(`/api/reports/export?from=${from}&to=${to}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bekoji-report-${from}-to-${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const completed = report?.statusCounts.Completed ?? 0;
  const total = report?.totalAppointments ?? 0;
  const completionRate = total > 0 ? `${Math.round((completed / total) * 100)}%` : '0%';
  const missed = (report?.statusCounts.Cancelled ?? 0) + (report?.statusCounts['No Show'] ?? 0);

  return (
    <div>
      <PageHeader
        title="Operational Reports"
        subtitle="Registration volume and outpatient appointment outcomes by department"
        actions={
          <>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print Summary
            </Button>
            {hasPermission('reports.export') && (
              <Button onClick={() => void handleExportCsv()}>
                <Download className="h-4 w-4" />
                Export CSV
              </Button>
            )}
          </>
        }
      />

      <Card className="no-print mb-6 p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label htmlFor="rep-from" className="block text-xs font-medium text-slate-600 mb-1">
              From Date
            </label>
            <input
              id="rep-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="rep-to" className="block text-xs font-medium text-slate-600 mb-1">
              To Date
            </label>
            <input
              id="rep-to"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="rep-dept" className="block text-xs font-medium text-slate-600 mb-1">
              Department
            </label>
            <select
              id="rep-dept"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {error && (
        <div className="mb-6">
          <ErrorState message={error} onRetry={() => void loadReport()} />
        </div>
      )}

      {loading ? (
        <Card>
          <LoadingSkeleton rows={6} />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <StatTile label="New Registrations" value={report?.newRegistrations ?? 0} accent="teal" />
            <StatTile label="Total Appointments" value={total} />
            <StatTile label="Completion Rate" value={completionRate} hint={`${completed} completed`} accent="lime" />
            <StatTile label="Cancelled / No Show" value={missed} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8">
              <Card>
                <CardHeader
                  title="Appointments by Department"
                  subtitle={`Period: ${from} to ${to}`}
                />
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5 text-xs font-semibold text-slate-600">Department</th>
                        <th className="px-4 py-2.5 text-xs font-semibold text-slate-600 text-right">Total</th>
                        <th className="px-4 py-2.5 text-xs font-semibold text-slate-600 text-right">Completed</th>
                        <th className="px-4 py-2.5 text-xs font-semibold text-slate-600 text-right">Cancelled</th>
                        <th className="px-4 py-2.5 text-xs font-semibold text-slate-600 text-right">No Show</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {report?.departmentBreakdown.map((row) => (
                        <tr key={row.department_id}>
                          <td className="px-4 py-3 font-medium text-slate-900">{row.department_name}</td>
                          <td className="px-4 py-3 text-right font-mono-tabular">{row.total}</td>
                          <td className="px-4 py-3 text-right font-mono-tabular text-emerald-700">{row.completed}</td>
                          <td className="px-4 py-3 text-right font-mono-tabular text-rose-700">{row.cancelled}</td>
                          <td className="px-4 py-3 text-right font-mono-tabular text-slate-600">{row.no_show}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>

            <div className="lg:col-span-4 space-y-6">
              <Card>
                <CardHeader title="Registrations by Gender" />
                <div className="p-5 space-y-2.5 text-sm">
                  {report?.genderBreakdown.length ? (
                    report.genderBreakdown.map((g) => (
                      <div key={g.gender} className="flex justify-between">
                        <span className="text-slate-600">{g.gender}</span>
                        <span className="font-mono-tabular font-semibold text-slate-900">{g.count}</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-500">No registrations in selected period.</p>
                  )}
                </div>
              </Card>

              <Card>
                <CardHeader title="Outcome Breakdown" />
                <div className="p-5 space-y-2 text-sm">
                  {Object.entries(report?.statusCounts ?? {}).map(([status, cnt]) => (
                    <div key={status} className="flex justify-between">
                      <span className="text-slate-600">{status}</span>
                      <span className="font-mono-tabular font-semibold text-slate-900">{cnt}</span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
