import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Car,
  Check,
  FileCheck2,
  KeyRound,
  MapPin,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtimeEvent } from '../context/RealtimeContext.jsx';
import { apiRequest } from '../lib/api.js';
import {
  AUTO_PRICING,
  formatCurrency,
  formatOfferBadge,
  getRoleHomePath,
} from '../lib/utils.js';

const STATS = [
  { value: '100%', label: 'Women drivers & riders' },
  { value: 'Up to 3', label: 'Riders per Pink Auto' },
  { value: '4-digit', label: 'Pickup OTP verification' },
  { value: '24×7', label: 'One-tap SOS support' },
];

const FEATURES = [
  {
    icon: ScanFace,
    title: 'Female face authentication',
    desc: 'Every passenger and driver completes face verification before accessing ride booking.',
  },
  {
    icon: MapPin,
    title: 'Pin pickup & drop on map',
    desc: 'Search with Google Places or drag pickup and drop pins directly on the map on any device.',
  },
  {
    icon: Users,
    title: 'Co-passenger friendly',
    desc: 'Travel solo or bring up to 2 female friends or family members in the same Pink Auto.',
  },
  {
    icon: ShieldAlert,
    title: 'Built-in SOS alerts',
    desc: 'Share live GPS location with our safety team and reach 112, 1091, or 100 in one tap.',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Create & verify account',
    desc: 'Sign up as a passenger or driver and complete female face authentication.',
  },
  {
    step: '02',
    title: 'Set route & riders',
    desc: 'Search or drop map pins, choose co-passenger count, and apply festival offers.',
  },
  {
    step: '03',
    title: 'Start ride with OTP',
    desc: 'Share your 4-digit OTP at pickup and track live ride status until drop-off.',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const [fare, setFare] = useState({
    baseFare: AUTO_PRICING.base,
    perKmFare: AUTO_PRICING.perKm,
    minFare: AUTO_PRICING.min,
  });
  const [offers, setOffers] = useState([]);

  const loadPricing = () => {
    apiRequest('/pricing/fare')
      .then((res) => {
        if (res?.fare) {
          setFare({
            baseFare: Number(res.fare.baseFare),
            perKmFare: Number(res.fare.perKmFare),
            minFare: Number(res.fare.minFare),
          });
        }
      })
      .catch(() => {});

    apiRequest('/pricing/offers')
      .then((res) => {
        if (Array.isArray(res?.offers)) {
          setOffers(res.offers.slice(0, 2));
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    const timer = setTimeout(loadPricing, 0);
    return () => clearTimeout(timer);
  }, []);

  useRealtimeEvent('pricing:updated', loadPricing);

  return (
    <div className="bg-[#f5f7f9] text-slate-900">
      {/* Split Hero — Clean Zoho / Freshworks SaaS style */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-1.5 rounded-sm border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Women-only Pink Auto service
              </div>

              <h1 className="mt-5 text-3xl font-semibold leading-tight tracking-tight text-slate-900 sm:text-4xl lg:text-[42px]">
                Safe, simple auto rides built exclusively for women.
              </h1>

              <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
                Book RC-verified female auto drivers in seconds. Drop your pickup and drop pins,
                add up to two co-passengers, verify trips with a pickup OTP, and keep SOS one tap
                away.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                {user ? (
                  <Link
                    to={getRoleHomePath(user.userType)}
                    className="inline-flex items-center gap-2 rounded-sm bg-[#ffb7c5] px-5 py-2.5 text-sm font-medium text-slate-900 transition hover:bg-[#ffa0b3]"
                  >
                    Open {user.userType} dashboard
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/signup?role=passenger"
                      className="inline-flex items-center gap-2 rounded-sm bg-[#ffb7c5] px-5 py-2.5 text-sm font-medium text-slate-900 transition hover:bg-[#ffa0b3]"
                    >
                      Book a Pink Auto
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      to="/signup?role=driver"
                      className="inline-flex items-center gap-2 rounded-sm border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-800 transition hover:bg-slate-50"
                    >
                      Drive with us
                    </Link>
                  </>
                )}
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Auto-only specialist platform
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Transparent city fares
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Festival offers & discounts
                </span>
              </div>
            </div>

            {/* Right Structured Fare & Safety Card */}
            <div className="lg:col-span-5">
              <div className="rounded-sm border border-slate-200 bg-white shadow-xs">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-sm bg-[#ffb7c5] text-slate-900">
                      <Car className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">Pink Auto Pricing</p>
                      <p className="text-[11px] text-slate-500">Standard transparent fare card</p>
                    </div>
                  </div>
                  <span className="rounded-sm border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                    Live
                  </span>
                </div>

                <div className="grid grid-cols-3 divide-x divide-slate-200 border-b border-slate-200">
                  <div className="px-4 py-4 text-center">
                    <p className="text-lg font-semibold text-slate-900">
                      {formatCurrency(fare.baseFare)}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-500">Base fare</p>
                  </div>
                  <div className="px-4 py-4 text-center">
                    <p className="text-lg font-semibold text-slate-900">
                      {formatCurrency(fare.perKmFare)}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-500">Per km</p>
                  </div>
                  <div className="px-4 py-4 text-center">
                    <p className="text-lg font-semibold text-slate-900">
                      {formatCurrency(fare.minFare)}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-500">Minimum</p>
                  </div>
                </div>

                <div className="space-y-2.5 px-5 py-4">
                  {[
                    { icon: FileCheck2, text: 'License & vehicle RC approved by admin' },
                    { icon: KeyRound, text: '4-digit pickup OTP required to start trip' },
                    { icon: ShieldAlert, text: 'SOS alert with GPS & direct helpline links' },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.text} className="flex items-center gap-2.5 text-xs text-slate-600">
                        <Icon className="h-4 w-4 shrink-0 text-rose-700" />
                        <span className="font-medium text-slate-700">{item.text}</span>
                      </div>
                    );
                  })}
                </div>

                {offers.length > 0 && (
                  <div className="border-t border-slate-200 bg-rose-50/50 px-5 py-3">
                    <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-rose-700">
                      <Tag className="h-3.5 w-3.5" />
                      Active festival offers
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {offers.map((offer) => (
                        <span
                          key={offer.id}
                          className="rounded-sm border border-rose-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          <span className="font-mono font-semibold text-rose-700">{offer.code}</span>
                          {' · '}
                          {formatOfferBadge(offer)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Metrics Strip */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-2 divide-x divide-y divide-slate-200 sm:grid-cols-4 sm:divide-y-0">
          {STATS.map((item) => (
            <div key={item.label} className="px-5 py-6 text-center">
              <p className="text-xl font-semibold text-slate-900 sm:text-2xl">{item.value}</p>
              <p className="mt-1 text-xs font-medium text-slate-500">{item.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features Grid */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="max-w-xl">
          <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">
            Designed around rider safety and simplicity
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Everything you need to book, verify, and manage everyday women-only auto rides.
          </p>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-sm border border-slate-200 bg-white p-5 transition hover:border-rose-200"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-sm border border-rose-100 bg-rose-50 text-rose-700">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="mt-4 text-sm font-semibold text-slate-900">{feat.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="max-w-xl">
            <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">
              How PinkPath works
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Three straightforward steps from signup to drop-off.
            </p>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-sm border border-slate-200 bg-slate-50/60 p-5"
              >
                <span className="inline-flex rounded-sm border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs font-semibold text-rose-700">
                  Step {item.step}
                </span>
                <h3 className="mt-3 text-sm font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Clean Portal Strip */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-5 rounded-sm border border-slate-200 bg-white p-6 sm:p-8 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 sm:text-xl">
              Sign in to your workspace
            </h2>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm">
              Choose your role portal to book rides, manage your Pink Auto RC, or oversee safety.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/login?role=passenger"
              className="rounded-sm bg-[#ffb7c5] px-4 py-2 text-xs font-medium text-slate-900 transition hover:bg-[#ffa0b3]"
            >
              Passenger Login
            </Link>
            <Link
              to="/login?role=driver"
              className="rounded-sm border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-50"
            >
              Driver Login
            </Link>
            <Link
              to="/login?role=admin"
              className="rounded-sm border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-50"
            >
              Admin Login
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
