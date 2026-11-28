import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, ApiError } from '../services/api.ts';
import type { Department } from '../../shared/types.ts';
import { PageHeader } from '../components/layout/PageHeader.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Modal } from '../components/ui/Modal.tsx';
import { Input, Textarea } from '../components/ui/FormField.tsx';
import { StatusTag } from '../components/ui/StatusTag.tsx';
import { DataTable, type Column } from '../components/ui/DataTable.tsx';

export function DepartmentsPage() {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const canManage = hasPermission('departments.manage');

  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ data: Department[] }>('/api/departments');
      setDepartments(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load departments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDepartments();
  }, [loadDepartments]);

  const openCreate = () => {
    setEditingDept(null);
    setName('');
    setDescription('');
    setModalOpen(true);
  };

  const openEdit = (dept: Department) => {
    setEditingDept(dept);
    setName(dept.name);
    setDescription(dept.description ?? '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingDept) {
        await apiRequest(`/api/departments/${editingDept.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name, description }),
        });
        showToast('success', 'Department updated');
      } else {
        await apiRequest('/api/departments', {
          method: 'POST',
          body: JSON.stringify({ name, description }),
        });
        showToast('success', 'Department created');
      }
      setModalOpen(false);
      await loadDepartments();
    } catch (err) {
      showToast('error', 'Save failed', err instanceof ApiError ? err.message : 'Unable to save.');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (dept: Department) => {
    try {
      await apiRequest(`/api/departments/${dept.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !dept.is_active }),
      });
      showToast('success', `${dept.name} marked ${!dept.is_active ? 'Active' : 'Inactive'}`);
      await loadDepartments();
    } catch (err) {
      showToast('error', 'Action blocked', err instanceof ApiError ? err.message : 'Unable to update status.');
    }
  };

  const columns: Column<Department>[] = [
    {
      key: 'code',
      header: 'Dept ID',
      render: (d) => <span className="font-mono-tabular text-xs font-semibold text-[#0F5E59]">{d.department_code}</span>,
    },
    {
      key: 'name',
      header: 'Department Name',
      render: (d) => <span className="font-medium text-slate-900">{d.name}</span>,
    },
    {
      key: 'description',
      header: 'Description',
      render: (d) => <span className="text-xs text-slate-600">{d.description ?? '—'}</span>,
    },
    {
      key: 'doctors',
      header: 'Assigned Doctors',
      align: 'right',
      render: (d) => (
        <span className="font-mono-tabular text-xs font-medium text-slate-800">
          {d.active_doctor_count ?? 0} active / {d.doctor_count ?? 0} total
        </span>
      ),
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
            render: (d: Department) => (
              <div className="inline-flex gap-1.5">
                <Button size="sm" variant="outline" onClick={() => openEdit(d)}>
                  Edit
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void toggleStatus(d)}>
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
        title="Departments"
        subtitle="Manage hospital clinical departments used dynamically in appointment scheduling"
        actions={
          canManage ? (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Department
            </Button>
          ) : null
        }
      />

      <DataTable
        columns={columns}
        data={departments}
        rowKey={(d) => d.id}
        loading={loading}
        error={error}
        onRetry={() => void loadDepartments()}
        emptyTitle="No departments configured"
        emptyDescription="Add your first hospital department to begin assigning doctors and booking appointments."
        emptyActionLabel={canManage ? 'Add Department' : undefined}
        onEmptyAction={canManage ? openCreate : undefined}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingDept ? `Edit ${editingDept.name}` : 'Add Department'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Department Name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Emergency & Triage"
          />
          <Textarea
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief scope of services offered"
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Department
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
