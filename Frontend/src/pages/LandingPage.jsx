import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  Building2,
  Car,
  Check,
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  Handshake,
  KeyRound,
  Loader2,
  Mail,
  MapPin,
  PhoneCall,
  ReceiptText,
  ScanFace,
  Send,
  ShieldAlert,
  ShieldCheck,
  Star,
  Tag,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtimeEvent } from '../context/RealtimeContext.jsx';
import { apiRequest, formatApiError } from '../lib/api.js';
import { StarRating } from '../components/StarRating.jsx';
import {
  AUTO_PRICING,
  cn,
  formatCurrency,
  formatDateTime,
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
    desc: 'Local AI face verification checks every passenger and driver before booking opens — zero third-party keys.',
  },
  {
    icon: MapPin,
    title: 'Pin pickup & drop on map',
    desc: 'Search with Google Places or drag pickup and drop pins directly on the map with clean street addresses.',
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
  {
    icon: FileCheck2,
    title: 'Verified RC & licenses',
    desc: 'Every auto-rickshaw driver uploads her driving license and vehicle RC for admin review.',
  },
  {
    icon: KeyRound,
    title: 'Unique pickup OTP',
    desc: 'Each ride generates a unique 4-digit OTP that hides automatically once the trip starts.',
  },
  {
    icon: ReceiptText,
    title: 'Auto fare invoices',
    desc: 'Every completed ride generates a printable fare invoice synced with Admin Fare Config.',
  },
  {
    icon: Wallet,
    title: 'Daily driver settlements',
    desc: 'Drivers receive transparent day-wise revenue breakdowns, commission rates, and payout invoices.',
  },
];

const FEATURE_SLIDES = [
  {
    badge: 'Women-Only Safety',
    title: 'Local AI Female Face Verification',
    desc: 'Every account is verified directly on our server using landmark-aligned face detection and female verification before ride access is enabled.',
    highlights: ['No external API key required', 'Admin review fallback for borderline photos', 'Instant real-time status updates'],
    icon: ScanFace,
  },
  {
    badge: 'Live Tracking & Routing',
    title: 'Real-Time GPS & Shortest Road Routes',
    desc: 'Track online Pink Autos live on Google Maps, view assigned driver-to-pickup road routes, and preserve completed trip trails.',
    highlights: ['Live online fleet map for admins', 'Road-following OSRM routing', 'Clean structured street addresses'],
    icon: MapPin,
  },
  {
    badge: 'Transparent Billing',
    title: 'Auto Invoices & Festival Offers',
    desc: 'Dynamic admin-managed base fare, per-km pricing, co-passenger fees, and festival promo codes sync identically with every customer invoice.',
    highlights: ['Instant PDF-ready ride invoice', 'Day-wise driver settlement invoices', 'Unique pickup OTP per trip'],
    icon: ReceiptText,
  },
];

const PARTNERS = [
  {
    name: 'Trichy Women Auto Collective',
    category: 'Driver Network',
    desc: 'Empowering licensed women auto drivers across Srirangam & Tiruchirappalli.',
  },
  {
    name: 'SafeCommute Tamil Nadu',
    category: 'Safety Partner',
    desc: 'Supporting late-evening commute awareness and SOS rapid response.',
  },
  {
    name: 'PinkFleet Mobility',
    category: 'Vehicle Partner',
    desc: 'Pink Bajaj RE auto onboarding, RC compliance, and maintenance checks.',
  },
  {
    name: 'Women Helpline 1091 Desk',
    category: 'Emergency Support',
    desc: 'Direct one-tap emergency dialing integrated into every passenger ride.',
  },
  {
    name: 'UPI Instant Settlements',
    category: 'Payments Partner',
    desc: 'Fast, paperless daily driver payouts via UPI and bank transfer.',
  },
  {
    name: 'Campus SafeRide Alliance',
    category: 'Community Partner',
    desc: 'Trusted daily auto pooling for college students and working women.',
  },
];

const FALLBACK_REVIEWS = [
  {
    id: 'f1',
    authorName: 'Ananya S.',
    rating: 5,
    reviewType: 'platform',
    comment: 'Booking a Pink Auto feels completely safe even after late evening classes. Live tracking and OTP start are super smooth.',
    createdAt: null,
  },
  {
    id: 'f2',
    authorName: 'Priya R.',
    rating: 5,
    reviewType: 'ride',
    comment: 'Clean auto, polite woman driver, and the invoice matched the exact fare shown before booking. Love the festival offers too!',
    createdAt: null,
  },
  {
    id: 'f3',
    authorName: 'Meenakshi K.',
    rating: 5,
    reviewType: 'platform',
    comment: 'Finally an auto-only platform built genuinely for women riders and drivers. Transparent pricing and quick support.',
    createdAt: null,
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
  const [featureSlide, setFeatureSlide] = useState(0);
  const [featurePaused, setFeaturePaused] = useState(false);
  const [partnerOffset, setPartnerOffset] = useState(0);
  const [partnerPaused, setPartnerPaused] = useState(false);
  const [publicReviews, setPublicReviews] = useState([]);
  const [reviewSummary, setReviewSummary] = useState({ totalReviews: 0, averageRating: 0 });
  const [contactForm, setContactForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    subject: '',
    message: '',
  });
  const [sendingContact, setSendingContact] = useState(false);

  const loadPublicReviews = () => {
    apiRequest('/feedback/reviews/public')
      .then((res) => {
        setPublicReviews(res.reviews || []);
        setReviewSummary(res.summary || { totalReviews: 0, averageRating: 0 });
      })
      .catch(() => {});
  };

  useEffect(() => {
    const timer = setTimeout(loadPublicReviews, 0);
    return () => clearTimeout(timer);
  }, []);

  useRealtimeEvent('feedback:updated', loadPublicReviews);

  useEffect(() => {
    if (featurePaused) return undefined;
    const id = setInterval(() => {
      setFeatureSlide((i) => (i + 1) % FEATURE_SLIDES.length);
    }, 4500);
    return () => clearInterval(id);
  }, [featurePaused]);

  useEffect(() => {
    if (partnerPaused) return undefined;
    const id = setInterval(() => {
      setPartnerOffset((i) => (i + 1) % PARTNERS.length);
    }, 3500);
    return () => clearInterval(id);
  }, [partnerPaused]);

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    setSendingContact(true);
    try {
      const res = await apiRequest('/feedback/contact', {
        method: 'POST',
        body: contactForm,
      });
      toast.success(res.message || 'Message sent successfully.');
      setContactForm({ fullName: '', email: '', phone: '', subject: '', message: '' });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setSendingContact(false);
    }
  };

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

      {/* Our Features Interactive Carousel */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="max-w-xl">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
              Our Features Spotlight
            </p>
            <h2 className="mt-1 text-xl font-semibold text-slate-900 sm:text-2xl">
              Built for safety, speed, and transparency
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setFeatureSlide((i) => (i - 1 + FEATURE_SLIDES.length) % FEATURE_SLIDES.length)
              }
              aria-label="Previous feature slide"
              className="rounded-sm border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setFeatureSlide((i) => (i + 1) % FEATURE_SLIDES.length)}
              aria-label="Next feature slide"
              className="rounded-sm border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          onMouseEnter={() => setFeaturePaused(true)}
          onMouseLeave={() => setFeaturePaused(false)}
          className="mt-5 overflow-hidden rounded-sm border border-slate-200 bg-white"
        >
          <div
            className="flex transition-transform duration-500 ease-out"
            style={{ transform: `translateX(-${featureSlide * 100}%)` }}
          >
            {FEATURE_SLIDES.map((slide) => {
              const Icon = slide.icon;
              return (
                <div
                  key={slide.title}
                  className="grid w-full shrink-0 grid-cols-1 gap-6 p-6 sm:p-8 lg:grid-cols-12 lg:items-center"
                >
                  <div className="min-w-0 space-y-3 lg:col-span-8">
                    <span className="inline-flex rounded-sm border border-[#ffb7c5] bg-[#fff5f7] px-2.5 py-0.5 text-[11px] font-medium text-rose-700">
                      {slide.badge}
                    </span>
                    <h3 className="text-lg font-semibold text-slate-900 sm:text-xl">
                      {slide.title}
                    </h3>
                    <p className="max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-sm">
                      {slide.desc}
                    </p>
                  </div>

                  <div className="min-w-0 rounded-sm border border-slate-200 bg-slate-50/70 p-4 lg:col-span-4">
                    <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-sm bg-[#ffb7c5] text-slate-900">
                      <Icon className="h-4 w-4" />
                    </div>
                    <ul className="space-y-2 text-xs text-slate-700">
                      {slide.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-center gap-2 border-t border-slate-100 bg-slate-50/50 py-3">
            {FEATURE_SLIDES.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                aria-label={`Go to slide ${idx + 1}`}
                onClick={() => setFeatureSlide(idx)}
                className={cn(
                  'h-1.5 rounded-sm transition-all',
                  featureSlide === idx ? 'w-6 bg-rose-600' : 'w-2 bg-slate-300 hover:bg-slate-400'
                )}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6">
        <div className="max-w-xl">
          <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">
            Designed around rider safety and simplicity
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Everything you need to book, verify, invoice, and settle everyday women-only auto rides.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="min-w-0 rounded-sm border border-slate-200 bg-white p-5 transition hover:border-[#ffb7c5]"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-sm border border-rose-100 bg-[#fff5f7] text-rose-700">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="mt-4 text-sm font-semibold text-slate-900">{feat.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Our Partners Carousel */}
      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="max-w-xl">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-rose-700">
                <Handshake className="h-3.5 w-3.5" />
                Our Partners & Ecosystem
              </p>
              <h2 className="mt-1 text-xl font-semibold text-slate-900 sm:text-2xl">
                Trusted networks powering PinkPath
              </h2>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setPartnerOffset((i) => (i - 1 + PARTNERS.length) % PARTNERS.length)
                }
                aria-label="Previous partner"
                className="rounded-sm border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setPartnerOffset((i) => (i + 1) % PARTNERS.length)}
                aria-label="Next partner"
                className="rounded-sm border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            onMouseEnter={() => setPartnerPaused(true)}
            onMouseLeave={() => setPartnerPaused(false)}
            className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {[0, 1, 2].map((shift) => {
              const partner = PARTNERS[(partnerOffset + shift) % PARTNERS.length];
              return (
                <div
                  key={`${partner.name}-${shift}`}
                  className="min-w-0 rounded-sm border border-slate-200 bg-slate-50/60 p-5 transition hover:border-[#ffb7c5] hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-sm bg-[#ffb7c5] text-slate-900">
                      <Building2 className="h-4 w-4" />
                    </div>
                    <span className="rounded-sm border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600">
                      {partner.category}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-slate-900">{partner.name}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{partner.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Passenger Reviews & Star Ratings */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
              Rider Reviews
            </p>
            <h2 className="mt-1 text-xl font-semibold text-slate-900 sm:text-2xl">
              What women say about PinkPath
            </h2>
          </div>

          <div className="inline-flex items-center gap-2 rounded-sm border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-slate-800">
            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
            <span className="font-semibold">
              {reviewSummary.totalReviews > 0 ? reviewSummary.averageRating.toFixed(1) : '5.0'} / 5
            </span>
            <span className="text-slate-500">
              ({reviewSummary.totalReviews > 0 ? `${reviewSummary.totalReviews} review(s)` : 'Featured'})
            </span>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {(publicReviews.length > 0 ? publicReviews.slice(0, 6) : FALLBACK_REVIEWS).map((r) => (
            <div
              key={r.id}
              className="flex min-w-0 flex-col justify-between rounded-sm border border-slate-200 bg-white p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <StarRating value={r.rating} readOnly size="sm" />
                  <span className="rounded-sm border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium capitalize text-slate-600">
                    {r.reviewType === 'ride' ? 'Completed Ride' : 'PinkPath'}
                  </span>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-700">
                  &ldquo;{r.comment || `Rated ${r.rating} out of 5 stars.`}&rdquo;
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px]">
                <span className="font-semibold text-slate-900">{r.authorName}</span>
                {r.createdAt && (
                  <span className="text-slate-400">{formatDateTime(r.createdAt)}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Contact Us Section */}
      <section id="contact" className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="min-w-0 space-y-4 lg:col-span-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
                  Contact Us
                </p>
                <h2 className="mt-1 text-xl font-semibold text-slate-900 sm:text-2xl">
                  Get in touch with PinkPath
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  Have questions about riding, becoming a verified Pink Auto driver, corporate
                  partnerships, or safety support? Send us a message anytime.
                </p>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-start gap-2.5 rounded-sm border border-slate-200 bg-slate-50 p-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-semibold text-slate-900">Operations Hub</p>
                    <p className="text-slate-600">Srirangam, Tiruchirappalli, Tamil Nadu</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-sm border border-slate-200 bg-slate-50 p-3">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-semibold text-slate-900">Support Email</p>
                    <p className="text-slate-600">support@pinkpath.local</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-sm border border-slate-200 bg-slate-50 p-3">
                  <PhoneCall className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-semibold text-slate-900">Emergency Helplines</p>
                    <p className="text-slate-600">
                      112 (Emergency) · 1091 (Women Helpline) · 100 (Police)
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <form
              onSubmit={handleContactSubmit}
              className="min-w-0 space-y-3 rounded-sm border border-slate-200 bg-slate-50/50 p-5 sm:p-6 lg:col-span-7"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={contactForm.fullName}
                    onChange={(e) => setContactForm((f) => ({ ...f, fullName: e.target.value }))}
                    placeholder="Your name"
                    className="w-full rounded-sm border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#ffb7c5]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={contactForm.email}
                    onChange={(e) => setContactForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="you@example.com"
                    className="w-full rounded-sm border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#ffb7c5]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={contactForm.phone}
                    onChange={(e) => setContactForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="Optional"
                    className="w-full rounded-sm border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#ffb7c5]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Subject *
                  </label>
                  <input
                    type="text"
                    required
                    value={contactForm.subject}
                    onChange={(e) => setContactForm((f) => ({ ...f, subject: e.target.value }))}
                    placeholder="Partnership / Driver / Support"
                    className="w-full rounded-sm border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#ffb7c5]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Message *
                </label>
                <textarea
                  rows={4}
                  required
                  minLength={10}
                  value={contactForm.message}
                  onChange={(e) => setContactForm((f) => ({ ...f, message: e.target.value }))}
                  placeholder="Tell us how we can help..."
                  className="w-full rounded-sm border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#ffb7c5]"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={sendingContact}
                  className="inline-flex items-center gap-1.5 rounded-sm bg-[#ffb7c5] px-5 py-2 text-xs font-medium text-slate-900 transition hover:bg-[#ffa0b3] disabled:opacity-60"
                >
                  {sendingContact ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Send Message
                </button>
              </div>
            </form>
          </div>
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
