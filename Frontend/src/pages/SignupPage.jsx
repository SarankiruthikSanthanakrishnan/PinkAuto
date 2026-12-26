import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Car, Loader2, ShieldCheck, UserRound } from 'lucide-react';
import { FaceCapture } from '../components/FaceCapture.jsx';
import { PinkDatePicker } from '../components/PinkDatePicker.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { formatApiError } from '../lib/api.js';
import { cn, getRoleHomePath } from '../lib/utils.js';

export function SignupPage() {
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get('role') === 'driver' ? 'driver' : 'passenger';

  const { signup } = useAuth();
  const navigate = useNavigate();

  const [userType, setUserType] = useState(initialRole);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [gender, setGender] = useState('female');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [preferredPickupAddress, setPreferredPickupAddress] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [licenseExpiry, setLicenseExpiry] = useState('');
  const [faceFile, setFaceFile] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (gender !== 'female') {
      setError('Only female users are allowed to register on PinkPath.');
      return;
    }
    if (!faceFile) {
      setError('Please capture a selfie or upload a clear face photo for verification.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('fullName', fullName.trim());
      formData.append('email', email.trim());
      formData.append('phone', phone.trim());
      formData.append('password', password);
      formData.append('userType', userType);
      formData.append('gender', gender);
      formData.append('faceImage', faceFile);

      if (userType === 'passenger') {
        if (emergencyContactName.trim()) {
          formData.append('emergencyContactName', emergencyContactName.trim());
        }
        if (emergencyContactPhone.trim()) {
          formData.append('emergencyContactPhone', emergencyContactPhone.trim());
        }
        if (preferredPickupAddress.trim()) {
          formData.append('preferredPickupAddress', preferredPickupAddress.trim());
        }
      } else {
        if (licenseNumber.trim()) formData.append('licenseNumber', licenseNumber.trim());
        if (licenseExpiry) formData.append('licenseExpiry', licenseExpiry);
      }

      const data = await signup(formData);
      navigate(getRoleHomePath(data.user.userType));
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <div className="rounded-3xl bg-white p-6 shadow-xl shadow-rose-100/60 ring-1 ring-slate-200 sm:p-8">
        <div className="text-center">
          <div className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            Female-Only Registration
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Create your PinkPath account
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Complete your details and face authentication to get started.
          </p>
        </div>

        {/* Account Type Cards */}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setUserType('passenger')}
            className={cn(
              'flex items-center gap-3 rounded-2xl border p-4 text-left transition',
              userType === 'passenger'
                ? 'border-rose-500 bg-rose-50/70 ring-2 ring-rose-200'
                : 'border-slate-200 hover:border-rose-200 hover:bg-slate-50'
            )}
          >
            <div
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                userType === 'passenger' ? 'bg-[#ffb7c5] text-slate-900' : 'bg-slate-100 text-slate-600'
              )}
            >
              <UserRound className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Passenger</p>
              <p className="text-xs text-slate-500">Book safe rides</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setUserType('driver')}
            className={cn(
              'flex items-center gap-3 rounded-2xl border p-4 text-left transition',
              userType === 'driver'
                ? 'border-rose-500 bg-rose-50/70 ring-2 ring-rose-200'
                : 'border-slate-200 hover:border-rose-200 hover:bg-slate-50'
            )}
          >
            <div
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                userType === 'driver' ? 'bg-[#ffb7c5] text-slate-900' : 'bg-slate-100 text-slate-600'
              )}
            >
              <Car className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Driver</p>
              <p className="text-xs text-slate-500">Drive & upload RC</p>
            </div>
          </button>
        </div>

        {error && (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {/* Basic Details */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Full Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Priya Sharma"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm outline-none transition focus:border-rose-400 focus:bg-white focus:ring-3 focus:ring-rose-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="priya@example.com"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm outline-none transition focus:border-rose-400 focus:bg-white focus:ring-3 focus:ring-rose-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Phone Number *
              </label>
              <input
                type="tel"
                required
                pattern="[+]?[0-9]{10,15}"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm outline-none transition focus:border-rose-400 focus:bg-white focus:ring-3 focus:ring-rose-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Password * (min 8 chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create strong password"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm outline-none transition focus:border-rose-400 focus:bg-white focus:ring-3 focus:ring-rose-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Gender *</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm outline-none transition focus:border-rose-400 focus:bg-white focus:ring-3 focus:ring-rose-100"
              >
                <option value="female">Female (Allowed)</option>
                <option value="male">Male (Not allowed)</option>
                <option value="other">Other (Not allowed)</option>
              </select>
            </div>
          </div>

          {/* Role-specific optional details */}
          {userType === 'passenger' ? (
            <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Safety Details (Optional)
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                  placeholder="Emergency contact name"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
                />
                <input
                  type="tel"
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  placeholder="Emergency contact phone"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
                />
                <input
                  type="text"
                  value={preferredPickupAddress}
                  onChange={(e) => setPreferredPickupAddress(e.target.value)}
                  placeholder="Preferred pickup address"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100 sm:col-span-2"
                />
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Driver License (Optional now — can upload RC after signup)
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                  placeholder="License number (e.g. TN01 20220012345)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
                />
                <PinkDatePicker
                  label="License Expiry"
                  value={licenseExpiry}
                  onChange={setLicenseExpiry}
                />
              </div>
            </div>
          )}

          {/* Face Authentication Upload / Camera */}
          <div>
            <label className="mb-2 block text-xs font-semibold text-slate-700">
              Female Face Authentication Photo *
            </label>
            <FaceCapture file={faceFile} onFileChange={setFaceFile} disabled={submitting} />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ffb7c5] px-5 py-3.5 text-sm font-semibold text-slate-900 shadow-sm shadow-rose-200 transition hover:bg-[#ffa0b3] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting
              ? 'Verifying Face & Creating Account...'
              : `Verify & Sign Up as ${userType === 'driver' ? 'Driver' : 'Passenger'}`}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-500">
          Already have an account?{' '}
          <Link to={`/login?role=${userType}`} className="font-semibold text-rose-600 hover:text-rose-700">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
