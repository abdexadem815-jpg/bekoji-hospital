import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { AppShell } from './components/layout/AppShell.tsx';
import { ProtectedRoute } from './components/layout/ProtectedRoute.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { PatientsPage } from './pages/PatientsPage.tsx';
import { PatientRegistrationPage } from './pages/PatientRegistrationPage.tsx';
import { PatientDetailPage } from './pages/PatientDetailPage.tsx';
import { AppointmentsPage } from './pages/AppointmentsPage.tsx';
import { DoctorsPage } from './pages/DoctorsPage.tsx';
import { DepartmentsPage } from './pages/DepartmentsPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { UsersAccessPage } from './pages/UsersAccessPage.tsx';
import { ActivityLogPage } from './pages/ActivityLogPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';
import type { PermissionCode } from '../shared/types.ts';

function ShellPage({
  permission,
  children,
}: {
  permission: PermissionCode;
  children: React.ReactNode;
}) {
  return (
    <ProtectedRoute>
      <AppShell>
        <ProtectedRoute permission={permission}>{children}</ProtectedRoute>
      </AppShell>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/dashboard"
              element={
                <ShellPage permission="dashboard.view">
                  <DashboardPage />
                </ShellPage>
              }
            />
            <Route
              path="/patients"
              element={
                <ShellPage permission="patients.read">
                  <PatientsPage />
                </ShellPage>
              }
            />
            <Route
              path="/patients/register"
              element={
                <ShellPage permission="patients.create">
                  <PatientRegistrationPage />
                </ShellPage>
              }
            />
            <Route
              path="/patients/:id"
              element={
                <ShellPage permission="patients.read">
                  <PatientDetailPage />
                </ShellPage>
              }
            />
            <Route
              path="/appointments"
              element={
                <ShellPage permission="appointments.read">
                  <AppointmentsPage />
                </ShellPage>
              }
            />
            <Route
              path="/doctors"
              element={
                <ShellPage permission="doctors.read">
                  <DoctorsPage />
                </ShellPage>
              }
            />
            <Route
              path="/departments"
              element={
                <ShellPage permission="departments.read">
                  <DepartmentsPage />
                </ShellPage>
              }
            />
            <Route
              path="/reports"
              element={
                <ShellPage permission="reports.view">
                  <ReportsPage />
                </ShellPage>
              }
            />
            <Route
              path="/users"
              element={
                <ShellPage permission="users.manage">
                  <UsersAccessPage />
                </ShellPage>
              }
            />
            <Route
              path="/activity-log"
              element={
                <ShellPage permission="audit.view">
                  <ActivityLogPage />
                </ShellPage>
              }
            />
            <Route
              path="/settings"
              element={
                <ShellPage permission="settings.manage">
                  <SettingsPage />
                </ShellPage>
              }
            />
            <Route
              path="*"
              element={
                <ProtectedRoute>
                  <AppShell>
                    <NotFoundPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
