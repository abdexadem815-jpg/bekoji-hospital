import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest, ApiError } from '../services/api.ts';
import { formatFullName, formatPatientAge } from '../../shared/validation.ts';
import type { Patient } from '../../shared/types.ts';
import { PageHeader } from '../components/layout/PageHeader.tsx';
import { Card } from '../components/ui/Card.tsx';
import { Button } from '../components/ui/Button.tsx';
import { DataTable, type Column } from '../components/ui/DataTable.tsx';

interface PatientListResponse {
  data: Patient[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export function PatientsPage() {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();

  const [q, setQ] = useState('');
  const [gender, setGender] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sort, setSort] = useState('registered_at_desc');
  const [page, setPage] = useState(1);

  const [patients, setPatients] = useState<Patient[]>([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPatients = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        sort,
      });
      if (q.trim()) params.set('q', q.trim());
      if (gender) params.set('gender', gender);
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);

      const res = await apiRequest<PatientListResponse>(`/api/patients?${params.toString()}`);
      setPatients(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load patient directory.');
    } finally {
      setLoading(false);
    }
  }, [q, gender, fromDate, toDate, sort, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchPatients();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [fetchPatients]);

  const clearFilters = () => {
    setQ('');
    setGender('');
    setFromDate('');
    setToDate('');
    setSort('registered_at_desc');
    setPage(1);
  };

  const columns: Column<Patient>[] = [
    {
      key: 'code',
      header: 'Patient ID',
      render: (p) => (
        <span className="font-mono-tabular text-xs font-semibold text-[#0F5E59] whitespace-nowrap">
          {p.patient_code}
        </span>
      ),
    },
    {
      key: 'name',
      header: 'Full Name',
      render: (p) => (
        <div>
          <p className="font-medium text-slate-900">
            {formatFullName(p.first_name, p.father_name, p.grandfather_name)}
          </p>
          <p className="text-xs text-slate-500">
            {p.gender} · {formatPatientAge(p.date_of_birth, p.estimated_age_years, p.is_age_estimated)}
          </p>
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Phone Number',
      render: (p) => (
        <span className="font-mono-tabular text-xs text-slate-700 whitespace-nowrap">
          {p.phone_number ?? 'Not provided'}
        </span>
      ),
    },
    {
      key: 'address',
      header: 'Address',
      render: (p) => (
        <span className="text-xs text-slate-700">
          {p.woreda}, {p.zone_or_city}
        </span>
      ),
    },
    {
      key: 'registered',
      header: 'Registered',
      render: (p) => (
        <span className="font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
          {p.registered_at.slice(0, 10)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (p) => (
        <div
          className="inline-flex items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <Button size="sm" variant="outline" onClick={() => navigate(`/patients/${p.id}`)}>
            View
          </Button>
          {hasPermission('appointments.create') && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate(`/appointments?book=1&patientId=${p.id}`)}
            >
              Book
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Patients Directory"
        subtitle="Search registered patients by ID, name, phone number, or woreda"
        actions={
          hasPermission('patients.create') ? (
            <Button onClick={() => navigate('/patients/register')}>
              <UserPlus className="h-4 w-4" />
              Register New Patient
            </Button>
          ) : null
        }
      />

      <Card className="mb-5 p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div className="sm:col-span-2">
            <label htmlFor="patient-search" className="block text-xs font-medium text-slate-600 mb-1">
              Search Patient
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="patient-search"
                type="search"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="ID, Name, Phone, or Woreda…"
                className="h-10 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-[#0F5E59] focus:outline-none focus:ring-2 focus:ring-[#0F5E59]/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="gender-filter" className="block text-xs font-medium text-slate-600 mb-1">
              Gender
            </label>
            <select
              id="gender-filter"
              value={gender}
              onChange={(e) => {
                setGender(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0F5E59] focus:outline-none"
            >
              <option value="">All Genders</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>
          </div>

          <div>
            <label htmlFor="reg-from" className="block text-xs font-medium text-slate-600 mb-1">
              Registered From
            </label>
            <input
              id="reg-from"
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0F5E59] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="reg-to" className="block text-xs font-medium text-slate-600 mb-1">
              Registered To
            </label>
            <input
              id="reg-to"
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0F5E59] focus:outline-none"
            />
          </div>

          <div className="flex gap-2">
            <div className="flex-1">
              <label htmlFor="patient-sort" className="block text-xs font-medium text-slate-600 mb-1">
                Sort
              </label>
              <select
                id="patient-sort"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-[#0F5E59] focus:outline-none"
              >
                <option value="registered_at_desc">Newest First</option>
                <option value="registered_at_asc">Oldest First</option>
                <option value="name_asc">Name (A–Z)</option>
                <option value="code_asc">Patient ID</option>
              </select>
            </div>
            {(q || gender || fromDate || toDate) && (
              <Button variant="ghost" onClick={clearFilters} className="self-end">
                Reset
              </Button>
            )}
          </div>
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={patients}
        rowKey={(p) => p.id}
        loading={loading}
        error={error}
        onRetry={() => void fetchPatients()}
        onRowClick={(p) => navigate(`/patients/${p.id}`)}
        emptyTitle="No matching patients found"
        emptyDescription="No registered patients matched your search or filter criteria."
        emptyActionLabel={hasPermission('patients.create') ? 'Register New Patient' : undefined}
        onEmptyAction={
          hasPermission('patients.create') ? () => navigate('/patients/register') : undefined
        }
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
