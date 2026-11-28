import { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiRequest, ApiError } from '../services/api.ts';
import type { ActivityLog } from '../../shared/types.ts';
import { PageHeader } from '../components/layout/PageHeader.tsx';
import { Card } from '../components/ui/Card.tsx';
import { DataTable, type Column } from '../components/ui/DataTable.tsx';

interface LogResponse {
  data: ActivityLog[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export function ActivityLogPage() {
  const [q, setQ] = useState('');
  const [entityType, setEntityType] = useState('All');
  const [page, setPage] = useState(1);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 30, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '30' });
      if (q.trim()) params.set('q', q.trim());
      if (entityType !== 'All') params.set('entityType', entityType);
      const res = await apiRequest<LogResponse>(`/api/activity-logs?${params.toString()}`);
      setLogs(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load activity log.');
    } finally {
      setLoading(false);
    }
  }, [q, entityType, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLogs();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadLogs]);

  const columns: Column<ActivityLog>[] = [
    {
      key: 'time',
      header: 'Timestamp',
      render: (l) => (
        <span className="font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
          {l.created_at.slice(0, 19).replace('T', ' ')}
        </span>
      ),
    },
    {
      key: 'user',
      header: 'Staff Member',
      render: (l) => (
        <div>
          <p className="text-xs font-medium text-slate-900">{l.user_name ?? 'System'}</p>
          {l.user_role && <p className="text-[11px] text-slate-500">{l.user_role}</p>}
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (l) => (
        <span className="font-mono-tabular text-xs text-[#0F5E59] font-medium">
          {l.action_type}
        </span>
      ),
    },
    {
      key: 'target',
      header: 'Record',
      render: (l) => (
        <span className="font-mono-tabular text-xs text-slate-700">
          {l.entity_type} {l.entity_id ? `· ${l.entity_id}` : ''}
        </span>
      ),
    },
    {
      key: 'summary',
      header: 'Summary',
      render: (l) => <span className="text-xs text-slate-800">{l.summary}</span>,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Activity Log"
        subtitle="Immutable audit trail of patient registrations, appointment updates, and security events"
      />

      <Card className="mb-5 p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search summary, staff name, or record ID…"
              className="h-10 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-sm"
            />
          </div>

          <select
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by entity type"
            className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="All">All Record Types</option>
            <option value="patient">Patients</option>
            <option value="appointment">Appointments</option>
            <option value="doctor">Doctors</option>
            <option value="department">Departments</option>
            <option value="user">Staff Users</option>
            <option value="settings">Settings</option>
          </select>
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={logs}
        rowKey={(l) => l.id}
        loading={loading}
        error={error}
        onRetry={() => void loadLogs()}
        pagination={{
          page: meta.page,
          totalPages: meta.totalPages,
          total: meta.total,
          limit: meta.limit,
          onPageChange: (next) => setPage(next),
        }}
      />
    </div>
  );
}
