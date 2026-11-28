import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, ApiError } from '../services/api.ts';
import type { RoleCode, RoleRecord } from '../../shared/types.ts';
import { PageHeader } from '../components/layout/PageHeader.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Modal } from '../components/ui/Modal.tsx';
import { Input, Select } from '../components/ui/FormField.tsx';
import { StatusTag } from '../components/ui/StatusTag.tsx';
import { DataTable, type Column } from '../components/ui/DataTable.tsx';

interface StaffAccount {
  id: number;
  staff_code: string;
  full_name: string;
  username: string;
  email: string | null;
  phone: string | null;
  role_code: RoleCode;
  role_name: string;
  is_active: boolean;
  last_login_at: string | null;
}

export function UsersAccessPage() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState<StaffAccount[]>([]);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffAccount | null>(null);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [roleCode, setRoleCode] = useState<RoleCode>('RECEPTIONIST');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [usersRes, rolesRes] = await Promise.all([
        apiRequest<{ data: StaffAccount[] }>('/api/users'),
        apiRequest<{ data: RoleRecord[] }>('/api/users/roles'),
      ]);
      setUsers(usersRes.data);
      setRoles(rolesRes.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load staff accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const openCreate = () => {
    setEditing(null);
    setFullName('');
    setUsername('');
    setEmail('');
    setPhone('');
    setRoleCode('RECEPTIONIST');
    setPassword('');
    setModalOpen(true);
  };

  const openEdit = (u: StaffAccount) => {
    setEditing(u);
    setFullName(u.full_name);
    setUsername(u.username);
    setEmail(u.email ?? '');
    setPhone(u.phone ?? '');
    setRoleCode(u.role_code);
    setPassword('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/api/users/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            full_name: fullName,
            email: email || null,
            phone: phone || null,
            role_code: roleCode,
            ...(password ? { password } : {}),
          }),
        });
        showToast('success', 'Staff account updated');
      } else {
        await apiRequest('/api/users', {
          method: 'POST',
          body: JSON.stringify({
            full_name: fullName,
            username,
            email: email || null,
            phone: phone || null,
            role_code: roleCode,
            password,
          }),
        });
        showToast('success', 'Staff account created');
      }
      setModalOpen(false);
      await loadUsers();
    } catch (err) {
      showToast('error', 'Save failed', err instanceof ApiError ? err.message : 'Unable to save user.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (target: StaffAccount) => {
    try {
      await apiRequest(`/api/users/${target.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !target.is_active }),
      });
      showToast('success', `${target.full_name} marked ${!target.is_active ? 'Active' : 'Inactive'}`);
      await loadUsers();
    } catch (err) {
      showToast('error', 'Action blocked', err instanceof ApiError ? err.message : 'Unable to update account.');
    }
  };

  const columns: Column<StaffAccount>[] = [
    {
      key: 'code',
      header: 'Staff ID',
      render: (u) => <span className="font-mono-tabular text-xs font-semibold text-[#0F5E59]">{u.staff_code}</span>,
    },
    {
      key: 'name',
      header: 'Staff Member',
      render: (u) => (
        <div>
          <p className="font-medium text-slate-900">{u.full_name}</p>
          <p className="text-xs text-slate-500">
            @{u.username}
            {u.email ? ` · ${u.email}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Assigned Role',
      render: (u) => <span className="text-xs font-medium text-slate-800">{u.role_name}</span>,
    },
    {
      key: 'lastLogin',
      header: 'Last Sign In',
      render: (u) => (
        <span className="font-mono-tabular text-xs text-slate-600">
          {u.last_login_at ? u.last_login_at.slice(0, 16) : 'Never'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (u) => <StatusTag status={u.is_active ? 'Active' : 'Inactive'} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (u) => (
        <div className="inline-flex gap-1.5">
          <Button size="sm" variant="outline" onClick={() => openEdit(u)}>
            Edit
          </Button>
          {currentUser?.id !== u.id && (
            <Button size="sm" variant="ghost" onClick={() => void toggleActive(u)}>
              {u.is_active ? 'Deactivate' : 'Activate'}
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Users & Access Control"
        subtitle="Create staff accounts, assign hospital roles, reset passwords, and manage access"
        actions={
          <Button onClick={openCreate}>
            <UserPlus className="h-4 w-4" />
            Add Staff User
          </Button>
        }
      />

      <DataTable
        columns={columns}
        data={users}
        rowKey={(u) => u.id}
        loading={loading}
        error={error}
        onRetry={() => void loadUsers()}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.full_name}` : 'Create Staff Account'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Full Name"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Tigist Haile"
          />
          {!editing && (
            <Input
              label="Username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. tigist.reg"
            />
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Optional"
            />
            <Input
              label="Phone Number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0911..."
            />
          </div>
          <Select
            label="Role"
            required
            value={roleCode}
            onChange={(e) => setRoleCode(e.target.value as RoleCode)}
          >
            {roles.map((r) => (
              <option key={r.id} value={r.code}>
                {r.name}
              </option>
            ))}
          </Select>
          <Input
            label={editing ? 'Reset Password (leave blank to keep current)' : 'Password'}
            type="password"
            required={!editing}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 8 characters"
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save Changes' : 'Create User'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
