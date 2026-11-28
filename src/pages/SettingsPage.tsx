import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, ApiError } from '../services/api.ts';
import type { SystemSettings } from '../../shared/types.ts';
import { PageHeader } from '../components/layout/PageHeader.tsx';
import { Card } from '../components/ui/Card.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Input, Select } from '../components/ui/FormField.tsx';
import { LoadingSkeleton } from '../components/ui/States.tsx';

export function SettingsPage() {
  const { refreshBootstrapStatus } = useAuth();
  const { showToast } = useToast();

  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<{ data: SystemSettings }>('/api/settings')
      .then((res) => setSettings(res.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ data: SystemSettings }>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(settings),
      });
      setSettings(res.data);
      await refreshBootstrapStatus();
      showToast('success', 'System settings saved');
    } catch (err) {
      showToast('error', 'Save failed', err instanceof ApiError ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !settings) {
    return (
      <Card>
        <LoadingSkeleton rows={6} />
      </Card>
    );
  }

  const update = (key: keyof SystemSettings, value: string) => {
    setSettings((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  return (
    <div>
      <PageHeader
        title="Hospital System Settings"
        subtitle="Configure facility identity, outpatient clinic hours, slot duration, and scheduling policies"
      />

      <Card className="max-w-3xl">
        <form onSubmit={handleSave} className="divide-y divide-slate-200">
          <div className="p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">1. Hospital Identity</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Official Hospital Name"
                required
                value={settings.hospital_name}
                onChange={(e) => update('hospital_name', e.target.value)}
              />
              <Input
                label="Facility Location"
                required
                value={settings.hospital_location}
                onChange={(e) => update('hospital_location', e.target.value)}
              />
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">2. Outpatient Clinic Schedule</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Clinic Opening Time"
                type="time"
                required
                value={settings.clinic_open_time}
                onChange={(e) => update('clinic_open_time', e.target.value)}
              />
              <Input
                label="Clinic Closing Time"
                type="time"
                required
                value={settings.clinic_close_time}
                onChange={(e) => update('clinic_close_time', e.target.value)}
              />
              <Input
                label="Lunch Break Start"
                type="time"
                value={settings.lunch_break_start}
                onChange={(e) => update('lunch_break_start', e.target.value)}
              />
              <Input
                label="Lunch Break End"
                type="time"
                value={settings.lunch_break_end}
                onChange={(e) => update('lunch_break_end', e.target.value)}
              />
              <Select
                label="Default Appointment Slot Length"
                value={settings.default_slot_minutes}
                onChange={(e) => update('default_slot_minutes', e.target.value)}
              >
                <option value="15">15 minutes</option>
                <option value="20">20 minutes</option>
                <option value="30">30 minutes</option>
              </Select>
              <Select
                label="Backdated Appointments (Admin Only)"
                value={settings.allow_past_appointments}
                onChange={(e) => update('allow_past_appointments', e.target.value)}
              >
                <option value="false">Disabled (Recommended)</option>
                <option value="true">Allowed for Administrators</option>
              </Select>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">3. Display & Calendar</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Date Display Format"
                value={settings.date_format}
                onChange={(e) => update('date_format', e.target.value)}
              >
                <option value="YYYY-MM-DD">YYYY-MM-DD (Gregorian)</option>
                <option value="DD/MM/YYYY">DD/MM/YYYY (Gregorian)</option>
              </Select>
              <Select
                label="Time Display Format"
                value={settings.time_format}
                onChange={(e) => update('time_format', e.target.value)}
              >
                <option value="12h">12-hour (AM/PM)</option>
                <option value="24h">24-hour</option>
              </Select>
            </div>
            <p className="text-xs text-slate-500">
              Active calendar: Gregorian (Ethiopian calendar conversion is planned as a future extension).
            </p>
          </div>

          <div className="flex justify-end bg-slate-50 px-5 sm:px-6 py-4 rounded-b-lg">
            <Button type="submit" loading={saving}>
              <Save className="h-4 w-4" />
              Save Settings
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
