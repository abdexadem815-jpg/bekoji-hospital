import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, ApiError } from '../services/api.ts';
import type { Department, Doctor, DoctorScheduleDay } from '../../shared/types.ts';
import { PageHeader } from '../components/layout/PageHeader.tsx';
import { Card } from '../components/ui/Card.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Modal } from '../components/ui/Modal.tsx';
import { Input, Select } from '../components/ui/FormField.tsx';
import { StatusTag } from '../components/ui/StatusTag.tsx';
import { DataTable, type Column } from '../components/ui/DataTable.tsx';

const WEEKDAYS = [
  { day: 1, label: 'Monday' },
  { day: 2, label: 'Tuesday' },
  { day: 3, label: 'Wednesday' },
  { day: 4, label: 'Thursday' },
  { day: 5, label: 'Friday' },
  { day: 6, label: 'Saturday' },
  { day: 0, label: 'Sunday' },
];

function defaultSchedules(): DoctorScheduleDay[] {
  return WEEKDAYS.map((w) => ({
    day_of_week: w.day,
    start_time: '08:00',
    end_time: w.day === 6 ? '12:30' : '17:00',
    is_available: w.day >= 1 && w.day <= 5,
  }));
}

export function DoctorsPage() {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const canManage = hasPermission('doctors.manage');

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [deptFilter, setDeptFilter] = useState('');

  // Form Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);
  const [fullName, setFullName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [phone, setPhone] = useState('');
  const [schedules, setSchedules] = useState<DoctorScheduleDay[]>(defaultSchedules());
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (deptFilter) params.set('departmentId', deptFilter);
      const [docRes, deptRes] = await Promise.all([
        apiRequest<{ data: Doctor[] }>(`/api/doctors?${params.toString()}`),
        apiRequest<{ data: Department[] }>('/api/departments'),
      ]);
      setDoctors(docRes.data);
      setDepartments(deptRes.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load doctors.');
    } finally {
      setLoading(false);
    }
  }, [q, deptFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingDoctor(null);
    setFullName('');
    setSpecialty('');
    setDepartmentId(departments[0] ? String(departments[0].id) : '');
    setPhone('');
    setSchedules(defaultSchedules());
    setModalOpen(true);
  };

  const openEditModal = (doc: Doctor) => {
    setEditingDoctor(doc);
    setFullName(doc.full_name);
    setSpecialty(doc.specialty);
    setDepartmentId(String(doc.department_id));
    setPhone(doc.phone ?? '');

    const byDay = new Map(doc.schedules.map((s) => [s.day_of_week, s]));
    setSchedules(
      WEEKDAYS.map(
        (w) =>
          byDay.get(w.day) ?? {
            day_of_week: w.day,
            start_time: '08:00',
            end_time: '17:00',
            is_available: false,
          }
      )
    );
    setModalOpen(true);
  };

  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        full_name: fullName,
        specialty,
        department_id: Number(departmentId),
        phone: phone || null,
        schedules,
      };
      if (editingDoctor) {
        await apiRequest(`/api/doctors/${editingDoctor.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showToast('success', 'Doctor profile updated');
      } else {
        await apiRequest('/api/doctors', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('success', 'Doctor added');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast('error', 'Save failed', err instanceof ApiError ? err.message : 'Unable to save doctor.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (doc: Doctor) => {
    try {
      await apiRequest(`/api/doctors/${doc.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !doc.is_active }),
      });
      showToast('success', `${doc.full_name} marked ${!doc.is_active ? 'Active' : 'Inactive'}`);
      await loadData();
    } catch (err) {
      showToast('error', 'Action blocked', err instanceof ApiError ? err.message : 'Unable to update status.');
    }
  };

  const columns: Column<Doctor>[] = [
    {
      key: 'code',
      header: 'Doctor ID',
      render: (d) => <span className="font-mono-tabular text-xs font-semibold text-[#0F5E59]">{d.doctor_code}</span>,
    },
    {
      key: 'name',
      header: 'Doctor & Specialty',
      render: (d) => (
        <div>
          <p className="font-medium text-slate-900">{d.full_name}</p>
          <p className="text-xs text-slate-500">{d.specialty}</p>
        </div>
      ),
    },
    {
      key: 'dept',
      header: 'Department',
      render: (d) => <span className="text-xs font-medium text-slate-800">{d.department_name}</span>,
    },
    {
      key: 'phone',
      header: 'Phone',
      render: (d) => (
        <span className="font-mono-tabular text-xs text-slate-600">{d.phone ?? '—'}</span>
      ),
    },
    {
      key: 'availability',
      header: 'Clinic Days',
      render: (d) => {
        const activeDays = d.schedules
          .filter((s) => s.is_available)
          .map((s) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][s.day_of_week]);
        return (
          <span className="text-xs text-slate-700">
            {activeDays.length > 0 ? activeDays.join(', ') : 'Not scheduled'}
          </span>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (d) => <StatusTag status={d.is_active ? 'Active' : 'Inactive'} />,
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right' as const,
            render: (d: Doctor) => (
              <div className="inline-flex gap-1.5">
                <Button size="sm" variant="outline" onClick={() => openEditModal(d)}>
                  Edit
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void toggleActive(d)}>
                  {d.is_active ? 'Deactivate' : 'Activate'}
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div>
      <PageHeader
        title="Doctors"
        subtitle="Manage hospital physicians, department assignments, and weekly outpatient availability"
        actions={
          canManage ? (
            <Button onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Add Doctor
            </Button>
          ) : null
        }
      />

      <Card className="mb-5 p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search doctor name, code, or specialty…"
              className="h-10 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-[#0F5E59] focus:outline-none"
            />
          </div>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            aria-label="Filter doctors by department"
            className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0F5E59] focus:outline-none"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={doctors}
        rowKey={(d) => d.id}
        loading={loading}
        error={error}
        onRetry={() => void loadData()}
        emptyTitle="No doctors found"
        emptyDescription="Add a doctor and configure their weekly clinic availability."
        emptyActionLabel={canManage ? 'Add Doctor' : undefined}
        onEmptyAction={canManage ? openCreateModal : undefined}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingDoctor ? `Edit ${editingDoctor.full_name}` : 'Add Doctor'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveDoctor} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Full Name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Dr. Dawit Tadesse"
            />
            <Input
              label="Specialty"
              required
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              placeholder="e.g. Internal Medicine"
            />
            <Select
              label="Department"
              required
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
            <Input
              label="Phone Number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0911..."
            />
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h4 className="text-sm font-semibold text-slate-900 mb-2">Weekly Clinic Availability</h4>
            <div className="space-y-2">
              {WEEKDAYS.map((w) => {
                const entry = schedules.find((s) => s.day_of_week === w.day)!;
                const updateDay = (patch: Partial<DoctorScheduleDay>) => {
                  setSchedules((prev) =>
                    prev.map((s) => (s.day_of_week === w.day ? { ...s, ...patch } : s))
                  );
                };
                return (
                  <div
                    key={w.day}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 px-3 py-2 text-xs"
                  >
                    <label className="flex items-center gap-2 font-medium text-slate-800 w-28 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={entry.is_available}
                        onChange={(e) => updateDay({ is_available: e.target.checked })}
                        className="h-4 w-4 accent-[#0F5E59]"
                      />
                      {w.label}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        disabled={!entry.is_available}
                        value={entry.start_time}
                        onChange={(e) => updateDay({ start_time: e.target.value })}
                        className="h-8 rounded border border-slate-300 px-2 font-mono-tabular disabled:bg-slate-100"
                      />
                      <span className="text-slate-400">to</span>
                      <input
                        type="time"
                        disabled={!entry.is_available}
                        value={entry.end_time}
                        onChange={(e) => updateDay({ end_time: e.target.value })}
                        className="h-8 rounded border border-slate-300 px-2 font-mono-tabular disabled:bg-slate-100"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Doctor
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
