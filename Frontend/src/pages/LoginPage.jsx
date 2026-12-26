import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Loader2, LogIn, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { formatApiError } from '../lib/api.js';
import { cn, getRoleHomePath } from '../lib/utils.js';

const TEMP_ACCOUNTS = {
  passenger: {
    label: 'Temp Passenger Login',
    email: 'sowndharya9883@gmail.com',
    password: '12345678',
  },
  driver: {
    label: 'Temp Driver Login',
    email: 'driver@pinkpath.com',
    password: '12345678',
  },
  admin: {
    label: 'Temp Admin Login',
    email: 'admin@pinkpath.com',
    password: '12345678',
  },
};

const ROLE_TABS = [
  { id: 'passenger', label: 'Passenger' },
  { id: 'driver', label: 'Driver' },
  { id: 'admin', label: 'Admin' },
];

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const initialRole = ROLE_TABS.some((r) => r.id === searchParams.get('role'))
    ? searchParams.get('role')
    : 'passenger';

  const { login } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState(initialRole);
  const [loginMode, setLoginMode] = useState('email');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const payload = {
        password,
        userType: role,
        ...(loginMode === 'email' ? { email: email.trim() } : { phone: phone.trim() }),
      };
      const data = await login(payload);
      navigate(getRoleHomePath(data.user.userType));
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const activeTemp = TEMP_ACCOUNTS[role];

  const handleTempLogin = async () => {
    if (!activeTemp) return;
    setError('');
    setLoginMode('email');
    setEmail(activeTemp.email);
    setPassword(activeTemp.password);
    setSubmitting(true);
    try {
      const data = await login({
        email: activeTemp.email,
        password: activeTemp.password,
        userType: role,
      });
      navigate(getRoleHomePath(data.user.userType));
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-7.5rem)] max-w-md flex-col justify-center px-4 py-8">
      <div className="rounded-sm border border-slate-200 bg-white p-6 shadow-xs sm:p-7">
        <div className="text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-sm bg-rose-50 text-rose-600">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h1 className="mt-3 text-xl font-semibold text-slate-900">Sign in to PinkPath</h1>
          <p className="mt-1 text-xs text-slate-500">Access your passenger, driver, or admin workspace</p>
        </div>

        {/* Role Selector */}
        <div className="mt-5 grid grid-cols-3 gap-1 rounded-sm border border-slate-200 bg-slate-50 p-1">
          {ROLE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setRole(tab.id);
                setError('');
              }}
              className={cn(
                'rounded-sm py-1.5 text-xs font-medium transition',
                role === tab.id
                  ? 'bg-white text-rose-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-5 flex items-start gap-2.5 rounded-sm bg-rose-50 p-3 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700">
              {loginMode === 'email' ? 'Email Address' : 'Phone Number'}
            </label>
            <button
              type="button"
              onClick={() => setLoginMode((m) => (m === 'email' ? 'phone' : 'email'))}
              className="text-xs font-semibold text-rose-600 hover:text-rose-700"
            >
              Use {loginMode === 'email' ? 'phone' : 'email'} instead
            </button>
          </div>

          {loginMode === 'email' ? (
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-sm border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
            />
          ) : (
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9876543210"
              className="w-full rounded-sm border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
            />
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-sm border border-slate-200 bg-white px-3 py-2 pr-10 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-sm bg-[#ffb7c5] px-4 py-2.5 text-sm font-medium text-slate-900 transition hover:bg-[#ffa0b3] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
            {submitting ? 'Signing in...' : `Sign In as ${role.charAt(0).toUpperCase() + role.slice(1)}`}
          </button>
        </form>

        {import.meta.env.DEV && activeTemp && (
          <div className="mt-5 rounded-sm border border-dashed border-rose-200 bg-rose-50/50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-rose-700">
                  <Sparkles className="h-3 w-3" />
                  {activeTemp.label}
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-600">
                  {activeTemp.email} • {activeTemp.password}
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={handleTempLogin}
                className="shrink-0 rounded-sm bg-white px-3 py-2 text-xs font-bold text-rose-700 shadow-xs ring-1 ring-rose-200 transition hover:bg-[#ffb7c5] hover:text-slate-900 disabled:opacity-60"
              >
                Quick Login
              </button>
            </div>
          </div>
        )}

        {role !== 'admin' ? (
          <p className="mt-6 text-center text-xs text-slate-500">
            New to PinkPath?{' '}
            <Link
              to={`/signup?role=${role}`}
              className="font-semibold text-rose-600 hover:text-rose-700"
            >
              Create a verified female account
            </Link>
          </p>
        ) : (
          <p className="mt-6 rounded-sm bg-slate-50 px-3 py-2 text-center text-[11px] text-slate-500">
            Admin accounts are provisioned by the system seed script or a super admin.
          </p>
        )}
      </div>
    </div>
  );
}
