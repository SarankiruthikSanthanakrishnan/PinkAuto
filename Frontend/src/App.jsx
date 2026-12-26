import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext.jsx';
import { RealtimeProvider } from './context/RealtimeContext.jsx';
import { Layout } from './components/Layout.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { LandingPage } from './pages/LandingPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { SignupPage } from './pages/SignupPage.jsx';
import { FaceVerifyPage } from './pages/FaceVerifyPage.jsx';
import { PassengerDashboard } from './pages/PassengerDashboard.jsx';
import { DriverDashboard } from './pages/DriverDashboard.jsx';
import { RideDetailPage } from './pages/RideDetailPage.jsx';
import { AdminDashboard } from './pages/AdminDashboard.jsx';

export default function App() {
  return (
    <AuthProvider>
      <RealtimeProvider>
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 3200,
            className: '!rounded-sm !border !border-slate-200 !bg-white !text-xs !font-medium !text-slate-800 !shadow-md',
            success: {
              iconTheme: { primary: '#059669', secondary: '#ffffff' },
            },
            error: {
              iconTheme: { primary: '#d9637e', secondary: '#ffffff' },
              duration: 4200,
            },
          }}
        />
        <BrowserRouter>
        <Layout>
          <Routes>
            {/* Public */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />

            {/* Authenticated shared */}
            <Route
              path="/verify-face"
              element={
                <ProtectedRoute allowedRoles={['passenger', 'driver']}>
                  <FaceVerifyPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/rides/:rideId"
              element={
                <ProtectedRoute allowedRoles={['passenger', 'driver', 'admin']}>
                  <RideDetailPage />
                </ProtectedRoute>
              }
            />

            {/* Role Dashboards */}
            <Route
              path="/passenger"
              element={
                <ProtectedRoute allowedRoles={['passenger']}>
                  <PassengerDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/driver"
              element={
                <ProtectedRoute allowedRoles={['driver']}>
                  <DriverDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
      </RealtimeProvider>
    </AuthProvider>
  );
}
