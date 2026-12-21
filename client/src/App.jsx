import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { LoginPage } from './features/auth/LoginPage.jsx';
import { RegisterPage } from './features/auth/RegisterPage.jsx';
import { DoctorDashboardPage } from './features/doctor/DoctorDashboardPage.jsx';
import { DoctorPatientReportPage } from './features/doctor/DoctorPatientReportPage.jsx';
import { DashboardPage } from './features/readings/DashboardPage.jsx';
import { HistoryPage } from './features/readings/HistoryPage.jsx';
import { ReportsPage } from './features/reports/ReportsPage.jsx';

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route
        element={
          <ProtectedRoute allowedRoles={['PATIENT']}>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/reports" element={<ReportsPage />} />
      </Route>

      <Route
        element={
          <ProtectedRoute allowedRoles={['DOCTOR']}>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="/doctor" element={<DoctorDashboardPage />} />
        <Route path="/doctor/patients/:patientId" element={<DoctorPatientReportPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
