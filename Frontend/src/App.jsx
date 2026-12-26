import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster, resolveValue, toast } from 'react-hot-toast';
import { AlertCircle, CheckCircle2, Info, Loader2, X } from 'lucide-react';
import { AuthProvider } from './context/AuthContext.jsx';
import { RealtimeProvider } from './context/RealtimeContext.jsx';
import { Layout } from './components/Layout.jsx';
import { ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute.jsx';
import { LandingPage } from './pages/LandingPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { SignupPage } from './pages/SignupPage.jsx';
import { FaceVerifyPage } from './pages/FaceVerifyPage.jsx';
import { PassengerDashboard } from './pages/PassengerDashboard.jsx';
import { DriverDashboard } from './pages/DriverDashboard.jsx';
import { RideDetailPage } from './pages/RideDetailPage.jsx';
import { AdminDashboard } from './pages/AdminDashboard.jsx';
import { RidesAndInvoicesPage } from './pages/RidesAndInvoicesPage.jsx';

export default function App() {
  return (
    <AuthProvider>
      <RealtimeProvider>
        <Toaster position="top-right" gutter={10} toastOptions={{ duration: 3500 }}>
          {(t) => {
            const isError = t.type === 'error';
            const isSuccess = t.type === 'success';
            const isLoading = t.type === 'loading';
            const message = resolveValue(t.message, t);

            const accentClass = isSuccess
              ? 'border-l-emerald-600'
              : isError
              ? 'border-l-red-600'
              : isLoading
              ? 'border-l-[#ffb7c5]'
              : 'border-l-sky-600';

            const iconBgClass = isSuccess
              ? 'bg-emerald-50 text-emerald-600'
              : isError
              ? 'bg-red-50 text-red-600'
              : isLoading
              ? 'bg-[#fff5f7] text-rose-600'
              : 'bg-sky-50 text-sky-600';

            const titleText = isSuccess
              ? 'Success'
              : isError
              ? 'Action Required'
              : isLoading
              ? 'Processing'
              : 'Notification';

            return (
              <div
                className={`pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-sm border border-slate-200 border-l-[3px] bg-white px-3.5 py-2.5 shadow-lg transition-all duration-200 ${accentClass} ${
                  t.visible ? 'translate-y-0 opacity-100' : '-translate-y-1 opacity-0'
                }`}
                role={isError ? 'alert' : 'status'}
              >
                <div
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-sm ${iconBgClass}`}
                >
                  {isSuccess ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : isError ? (
                    <AlertCircle className="h-3.5 w-3.5" />
                  ) : isLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Info className="h-3.5 w-3.5" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold leading-tight text-slate-900">
                    {titleText}
                  </p>
                  <p className="mt-0.5 break-words text-xs leading-snug text-slate-600">
                    {message}
                  </p>
                </div>

                {!isLoading && (
                  <button
                    type="button"
                    onClick={() => toast.dismiss(t.id)}
                    aria-label="Dismiss notification"
                    className="shrink-0 rounded-sm p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          }}
        </Toaster>
        <BrowserRouter>
        <Layout>
          <Routes>
            {/* Public (redirect logged-in users directly to their role dashboard) */}
            <Route
              path="/"
              element={
                <PublicOnlyRoute>
                  <LandingPage />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <LoginPage />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/signup"
              element={
                <PublicOnlyRoute>
                  <SignupPage />
                </PublicOnlyRoute>
              }
            />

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
            <Route
              path="/rides-invoices"
              element={
                <ProtectedRoute allowedRoles={['passenger', 'driver', 'admin']}>
                  <RidesAndInvoicesPage />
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
