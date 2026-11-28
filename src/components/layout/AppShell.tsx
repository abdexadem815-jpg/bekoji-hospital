import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  UserPlus,
  CalendarClock,
  Stethoscope,
  Building2,
  BarChart3,
  ShieldCheck,
  History,
  Settings,
  Menu,
  X,
  Search,
  Bell,
  LogOut,
  ChevronRight,
  Cross,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest } from '../../services/api.ts';
import { formatFullName } from '../../../shared/validation.ts';
import type { Appointment, Patient, PermissionCode } from '../../../shared/types.ts';

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
  permission: PermissionCode;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: <LayoutDashboard className="h-4 w-4" />, permission: 'dashboard.view' },
  { label: 'Patients', to: '/patients', icon: <Users className="h-4 w-4" />, permission: 'patients.read' },
  { label: 'Patient Registration', to: '/patients/register', icon: <UserPlus className="h-4 w-4" />, permission: 'patients.create' },
  { label: 'Appointments', to: '/appointments', icon: <CalendarClock className="h-4 w-4" />, permission: 'appointments.read' },
  { label: 'Doctors', to: '/doctors', icon: <Stethoscope className="h-4 w-4" />, permission: 'doctors.read' },
  { label: 'Departments', to: '/departments', icon: <Building2 className="h-4 w-4" />, permission: 'departments.read' },
  { label: 'Reports', to: '/reports', icon: <BarChart3 className="h-4 w-4" />, permission: 'reports.view' },
  { label: 'Users & Access', to: '/users', icon: <ShieldCheck className="h-4 w-4" />, permission: 'users.manage' },
  { label: 'Activity Log', to: '/activity-log', icon: <History className="h-4 w-4" />, permission: 'audit.view' },
  { label: 'Settings', to: '/settings', icon: <Settings className="h-4 w-4" />, permission: 'settings.manage' },
];

function getBreadcrumbs(pathname: string): Array<{ label: string; to?: string }> {
  if (pathname === '/dashboard') return [{ label: 'Dashboard' }];
  if (pathname === '/patients') return [{ label: 'Dashboard', to: '/dashboard' }, { label: 'Patients' }];
  if (pathname === '/patients/register') {
    return [
      { label: 'Dashboard', to: '/dashboard' },
      { label: 'Patients', to: '/patients' },
      { label: 'Register Patient' },
    ];
  }
  if (pathname.startsWith('/patients/')) {
    return [
      { label: 'Dashboard', to: '/dashboard' },
      { label: 'Patients', to: '/patients' },
      { label: 'Patient Record' },
    ];
  }
  const map: Record<string, string> = {
    '/appointments': 'Appointments',
    '/doctors': 'Doctors',
    '/departments': 'Departments',
    '/reports': 'Reports',
    '/users': 'Users & Access',
    '/activity-log': 'Activity Log',
    '/settings': 'Settings',
  };
  return [{ label: 'Dashboard', to: '/dashboard' }, { label: map[pathname] ?? 'Page' }];
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, hospitalName, hasPermission, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [quickResults, setQuickResults] = useState<Patient[]>([]);
  const [quickOpen, setQuickOpen] = useState(false);

  const [notifOpen, setNotifOpen] = useState(false);
  const [checkedInList, setCheckedInList] = useState<Appointment[]>([]);

  useEffect(() => {
    setMobileMenuOpen(false);
    setQuickOpen(false);
    setNotifOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!user || !hasPermission('patients.read') || quickQuery.trim().length < 2) {
      setQuickResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiRequest<{ data: Patient[] }>(
          `/api/patients?q=${encodeURIComponent(quickQuery.trim())}&limit=5`
        );
        setQuickResults(res.data);
        setQuickOpen(true);
      } catch {
        setQuickResults([]);
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [quickQuery, user, hasPermission]);

  const loadNotifications = async () => {
    if (!user || !hasPermission('appointments.read')) return;
    try {
      const res = await apiRequest<{ data: Appointment[] }>('/api/appointments?view=daily&status=Checked%20In');
      setCheckedInList(res.data.slice(0, 6));
    } catch {
      setCheckedInList([]);
    }
  };

  const visibleNavItems = NAV_ITEMS.filter((item) => hasPermission(item.permission));
  const breadcrumbs = getBreadcrumbs(location.pathname);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <Link
        to="/"
        className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-4 shrink-0 hover:bg-slate-50 transition-colors"
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0F5E59] text-white shrink-0">
          <Cross className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">{hospitalName}</p>
          <p className="truncate text-[11px] text-slate-500">Outpatient Desk · Home</p>
        </div>
      </Link>

      <nav aria-label="Primary Navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {visibleNavItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/dashboard' || item.to === '/patients'}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#E6F2F1] text-[#0F5E59]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`
            }
          >
            <span className="shrink-0">{item.icon}</span>
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {user && (
        <div className="border-t border-slate-200 p-3 shrink-0">
          <div className="rounded-md bg-slate-50 px-3 py-2.5">
            <p className="truncate text-xs font-semibold text-slate-900">{user.full_name}</p>
            <p className="truncate text-[11px] text-slate-500">
              {user.role_name} · <span className="font-mono-tabular">{user.staff_code}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2 flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F7F6] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-64 max-w-[80vw] h-full">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-2 top-3 z-20 rounded-md p-2 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-14 lg:h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-md p-2 text-slate-600 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={crumb.label}>
                  {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />}
                  {crumb.to ? (
                    <Link
                      to={crumb.to}
                      className="text-slate-500 hover:text-slate-900 truncate whitespace-nowrap"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="font-medium text-slate-900 truncate whitespace-nowrap">
                      {crumb.label}
                    </span>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {hasPermission('patients.read') && (
              <div className="relative hidden sm:block w-64 md:w-72">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  onFocus={() => {
                    if (quickResults.length > 0) setQuickOpen(true);
                  }}
                  placeholder="Quick search patient ID or phone…"
                  aria-label="Quick search patient"
                  className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F5E59] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5E59]/20"
                />

                {quickOpen && quickQuery.trim().length >= 2 && (
                  <div className="absolute right-0 mt-1.5 w-80 rounded-lg border border-slate-200 bg-white shadow-md overflow-hidden z-40">
                    {quickResults.length === 0 ? (
                      <div className="px-4 py-3 text-xs text-slate-500">
                        No patient matches "{quickQuery}".
                      </div>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {quickResults.map((p) => (
                          <li key={p.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setQuickQuery('');
                                setQuickOpen(false);
                                navigate(`/patients/${p.id}`);
                              }}
                              className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-slate-50 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-slate-900">
                                  {formatFullName(p.first_name, p.father_name, p.grandfather_name)}
                                </p>
                                <p className="truncate text-[11px] text-slate-500">
                                  <span className="font-mono-tabular">{p.patient_code}</span> · {p.woreda}
                                </p>
                              </div>
                              <span className="text-[11px] text-[#0F5E59] font-medium shrink-0">Open</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}

            {hasPermission('appointments.read') && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    const next = !notifOpen;
                    setNotifOpen(next);
                    if (next) void loadNotifications();
                  }}
                  aria-label="View checked-in patient queue notifications"
                  className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                >
                  <Bell className="h-4 w-4" />
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-1.5 w-80 rounded-lg border border-slate-200 bg-white shadow-md z-40 overflow-hidden">
                    <div className="border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900">Checked-In Waiting Queue</span>
                      <Link
                        to="/appointments"
                        className="text-xs font-medium text-[#0F5E59] hover:underline"
                      >
                        View Schedule
                      </Link>
                    </div>
                    {checkedInList.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-slate-500">
                        No patients currently marked as Checked In today.
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                        {checkedInList.map((a) => (
                          <li key={a.id}>
                            <Link
                              to="/appointments"
                              className="block px-4 py-2.5 hover:bg-slate-50"
                            >
                              <p className="text-xs font-medium text-slate-900">{a.patient_name}</p>
                              <p className="text-[11px] text-slate-500">
                                <span className="font-mono-tabular">{a.appointment_time}</span> · {a.doctor_name}
                              </p>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
