import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Car,
  ClipboardList,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  MapPin,
  Menu,
  MessageSquareHeart,
  PhoneCall,
  Pin,
  PinOff,
  ReceiptText,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  ShieldPlus,
  Tag,
  UserRound,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime, useRealtimeEvent } from '../context/RealtimeContext.jsx';
import { apiRequest } from '../lib/api.js';
import { cn, getRoleHomePath } from '../lib/utils.js';
import { StatusBadge } from './StatusBadge.jsx';
import { SosButton } from './SosButton.jsx';

export function Layout({ children }) {
  const { user, profile, logout } = useAuth();
  const { connected } = useRealtime();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [activeSosCount, setActiveSosCount] = useState(0);

  const isExpanded = pinned || hovered;
  const searchParams = new URLSearchParams(location.search);
  const activeTab = searchParams.get('tab') || '';

  // Keep live SOS badge count updated in admin sidebar
  useEffect(() => {
    if (user?.userType !== 'admin') return undefined;
    let active = true;
    apiRequest('/admin/dashboard')
      .then((res) => {
        if (active) setActiveSosCount(Number(res.stats?.activeSosAlerts || 0));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.userType]);

  useRealtimeEvent(['sos:created', 'sos:updated'], (event) => {
    if (user?.userType === 'admin') {
      if (event?.type === 'sos:created') {
        const alertId = event?.payload?.alertId;
        toast.error('New emergency SOS alert received.', {
          id: alertId ? `sos-created-${alertId}` : undefined,
          duration: 6000,
        });
      }
      apiRequest('/admin/dashboard')
        .then((res) => setActiveSosCount(Number(res.stats?.activeSosAlerts || 0)))
        .catch(() => {});
      return;
    }

    if (event?.type === 'sos:updated' && user) {
      const alertId = event?.payload?.alertId;
      const status = event?.payload?.status;
      if (status === 'acknowledged') {
        toast.success('Safety Team acknowledged your SOS alert.', {
          id: `sos-${alertId}-acknowledged`,
        });
      } else if (status === 'resolved') {
        toast.success('Your SOS alert has been resolved.', {
          id: `sos-${alertId}-resolved`,
        });
      }
    }
  });

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  // Build role-based sidebar menu items
  const sidebarItems = !user
    ? []
    : user.userType === 'admin'
    ? [
        { to: '/admin?tab=overview', match: 'overview', label: 'Overview', icon: LayoutDashboard },
        { to: '/admin?tab=fare-offers', match: 'fare-offers', label: 'Fare & Offers', icon: Tag },
        { to: '/admin?tab=zones', match: 'zones', label: 'Service Zones', icon: MapIcon },
        {
          to: '/admin?tab=sos',
          match: 'sos',
          label: 'SOS Alerts',
          icon: ShieldAlert,
          badge: activeSosCount > 0 ? activeSosCount : null,
          badgeTone: 'danger',
        },
        { to: '/admin?tab=face', match: 'face', label: 'Face Auth', icon: ScanFace },
        { to: '/admin?tab=drivers', match: 'drivers', label: 'Drivers & RC', icon: Car },
        { to: '/admin?tab=users', match: 'users', label: 'Users', icon: Users },
        { to: '/admin?tab=rides', match: 'rides', label: 'Rides', icon: ClipboardList },
        { to: '/rides-invoices', match: '/rides-invoices', label: 'Live & Invoices', icon: ReceiptText },
        { to: '/admin?tab=settlements', match: 'settlements', label: 'Settlements', icon: Wallet },
        { to: '/admin?tab=feedback', match: 'feedback', label: 'Reviews & Contact', icon: MessageSquareHeart },
        { to: '/admin?tab=logs', match: 'logs', label: 'Audit Logs', icon: FileCheck2 },
        ...(profile?.isSuperAdmin
          ? [{ to: '/admin?tab=create-admin', match: 'create-admin', label: 'Add Admin', icon: ShieldPlus }]
          : []),
      ]
    : user.userType === 'driver'
    ? [
        { to: '/driver?tab=available', match: 'available', label: 'Available Rides', icon: Car },
        { to: '/driver?tab=my-rides', match: 'my-rides', label: 'My Rides', icon: ClipboardList },
        { to: '/rides-invoices', match: '/rides-invoices', label: 'Invoices', icon: ReceiptText },
        { to: '/driver?tab=vehicles', match: 'vehicles', label: 'Vehicles & RC', icon: FileCheck2 },
        { to: '/driver?tab=settlements', match: 'settlements', label: 'Settlements', icon: Wallet },
        { to: '/driver?tab=profile', match: 'profile', label: 'License Profile', icon: UserRound },
        ...(user.faceVerificationStatus !== 'verified'
          ? [{ to: '/verify-face', match: '/verify-face', label: 'Face Auth', icon: ScanFace }]
          : []),
      ]
    : [
        { to: '/passenger', match: '/passenger', label: 'Book & Rides', icon: Car },
        { to: '/rides-invoices', match: '/rides-invoices', label: 'Rides & Invoices', icon: ReceiptText },
        ...(user.faceVerificationStatus !== 'verified'
          ? [{ to: '/verify-face', match: '/verify-face', label: 'Face Auth', icon: ScanFace }]
          : []),
      ];

  const isItemActive = (item) => {
    if (item.match.startsWith('/')) {
      return location.pathname === item.match;
    }
    if (user?.userType === 'admin' && location.pathname === '/admin') {
      return (activeTab || 'overview') === item.match;
    }
    if (user?.userType === 'driver' && location.pathname === '/driver') {
      return (activeTab || 'available') === item.match;
    }
    return false;
  };

  // Public pages (no sidebar — clean full-width SaaS header)
  if (!user) {
    return (
      <div className="flex min-h-screen flex-col bg-[#f5f7f9] text-slate-900">
        <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
            <Link to="/" className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-sm bg-[#ffb7c5] text-slate-900">
                <Car className="h-4 w-4" />
              </div>
              <span className="text-[15px] font-semibold tracking-tight text-slate-900">
                Pink<span className="text-rose-600">Path</span>
              </span>
              <span className="hidden rounded-sm border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 sm:inline">
                Women-Only Auto
              </span>
            </Link>

            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="rounded-sm border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Log in
              </Link>
              <Link
                to="/signup"
                className="rounded-sm bg-[#ffb7c5] px-3 py-1.5 text-xs font-medium text-slate-900 transition hover:bg-[#ffa0b3]"
              >
                Get started
              </Link>
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1">{children}</main>

        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {/* Brand */}
              <div className="min-w-0 space-y-3">
                <Link to="/" className="inline-flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-sm bg-[#ffb7c5] text-slate-900">
                    <Car className="h-4 w-4" />
                  </div>
                  <span className="text-[15px] font-semibold tracking-tight text-slate-900">
                    Pink<span className="text-rose-600">Path</span>
                  </span>
                </Link>
                <p className="text-xs leading-relaxed text-slate-500">
                  Women-only Pink Auto rides verified by local AI face authentication, RC document
                  approval, pickup OTP, and 24×7 SOS safety tracking.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-sm border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                    <ShieldCheck className="h-3 w-3" />
                    Face Verified
                  </span>
                  <span className="rounded-sm border border-[#ffb7c5] bg-[#fff5f7] px-2 py-0.5 text-[10px] font-medium text-slate-800">
                    Auto-Only
                  </span>
                </div>
              </div>

              {/* Platform Links */}
              <div className="min-w-0 space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-900">
                  Platform
                </h3>
                <ul className="space-y-2 text-xs text-slate-600">
                  <li>
                    <Link to="/" className="transition hover:text-slate-900">
                      Home
                    </Link>
                  </li>
                  <li>
                    <Link to="/login" className="transition hover:text-slate-900">
                      Sign in
                    </Link>
                  </li>
                  <li>
                    <Link to="/signup" className="transition hover:text-slate-900">
                      Book a Pink Auto
                    </Link>
                  </li>
                  <li>
                    <Link to="/signup" className="transition hover:text-slate-900">
                      Drive with PinkPath
                    </Link>
                  </li>
                </ul>
              </div>

              {/* Safety & Emergency Helplines */}
              <div className="min-w-0 space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-900">
                  Emergency Helplines
                </h3>
                <div className="space-y-2 text-xs">
                  <a
                    href="tel:112"
                    className="flex items-center justify-between rounded-sm border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <PhoneCall className="h-3.5 w-3.5" />
                      National Emergency
                    </span>
                    <span className="font-mono font-semibold">112</span>
                  </a>
                  <a
                    href="tel:1091"
                    className="flex items-center justify-between rounded-sm border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Women Helpline
                    </span>
                    <span className="font-mono font-semibold">1091</span>
                  </a>
                  <a
                    href="tel:100"
                    className="flex items-center justify-between rounded-sm border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <PhoneCall className="h-3.5 w-3.5" />
                      Police Control
                    </span>
                    <span className="font-mono font-semibold">100</span>
                  </a>
                </div>
              </div>

              {/* Service Hub */}
              <div className="min-w-0 space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-900">
                  Service Hub
                </h3>
                <div className="space-y-2 text-xs text-slate-600">
                  <p className="flex items-start gap-1.5">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                    <span>Srirangam, Tiruchirappalli, Tamil Nadu</span>
                  </p>
                  <p className="text-slate-500">
                    Up to 3 women riders per auto · Instant pickup OTP · Transparent fare invoices
                    &amp; daily driver settlements.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-slate-200 pt-5 text-[11px] text-slate-500 sm:flex-row">
              <p>© {new Date().getFullYear()} PinkPath — Women-Only Auto Service. All rights reserved.</p>
              <p>Face verified · RC approved · OTP protected · Live SOS</p>
            </div>
          </div>
        </footer>
      </div>
    );
  }

  // Authenticated workspace with crisp Auto-Hide Sidebar
  return (
    <div className="flex min-h-screen bg-[#f5f7f9] text-slate-900">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Auto-Hide Desktop Sidebar (icon rail expands smoothly on hover or pin) */}
      <aside
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200 bg-white shadow-sm transition-[width,transform] duration-200 ease-out',
          // Mobile slide-over
          mobileOpen ? 'w-60 translate-x-0' : '-translate-x-full lg:translate-x-0',
          // Desktop auto-hide width
          isExpanded ? 'lg:w-60' : 'lg:w-[60px]'
        )}
      >
        {/* Sidebar Brand Header */}
        <div
          className={cn(
            'flex h-14 items-center border-b border-slate-200 px-3',
            isExpanded || mobileOpen ? 'justify-between' : 'justify-center'
          )}
        >
          <Link
            to={getRoleHomePath(user.userType)}
            onClick={() => setMobileOpen(false)}
            className="flex min-w-0 items-center gap-2.5 overflow-hidden"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-[#ffb7c5] text-slate-900">
              <Car className="h-4 w-4" />
            </div>
            {(isExpanded || mobileOpen) && (
              <span className="whitespace-nowrap text-[15px] font-semibold tracking-tight text-slate-900">
                Pink<span className="text-rose-600">Path</span>
              </span>
            )}
          </Link>

          {isExpanded && (
            <button
              type="button"
              onClick={() => setPinned((p) => !p)}
              title={pinned ? 'Enable auto-hide sidebar' : 'Pin sidebar open'}
              className="hidden shrink-0 rounded-sm p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 lg:inline-flex"
            >
              {pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
            </button>
          )}

          {mobileOpen && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="shrink-0 rounded-sm p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
              aria-label="Close sidebar"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Nav Items */}
        <nav className="flex-1 space-y-0.5 overflow-x-hidden overflow-y-auto px-2 py-3 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = isItemActive(item);
            return (
              <Link
                key={item.to}
                to={item.to}
                title={isExpanded || mobileOpen ? undefined : item.label}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  'group relative flex h-9 items-center gap-3 rounded-sm px-2.5 text-[13px] font-medium transition-colors duration-150',
                  active
                    ? 'border-l-2 border-l-rose-600 bg-rose-50/80 text-rose-700'
                    : 'border-l-2 border-l-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span
                  className={cn(
                    'flex-1 truncate whitespace-nowrap transition-opacity duration-150',
                    isExpanded || mobileOpen ? 'opacity-100' : 'opacity-0'
                  )}
                >
                  {item.label}
                </span>
                {item.badge && (
                  <span
                    className={cn(
                      'inline-flex h-5 min-w-5 items-center justify-center rounded-sm bg-red-600 px-1 text-[10px] font-semibold text-white',
                      !(isExpanded || mobileOpen) &&
                        'absolute right-1 top-1 h-4 min-w-4 px-0.5 text-[9px]'
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Bottom User & Logout */}
        <div className="border-t border-slate-200 p-2">
          <div className="flex items-center gap-2.5 rounded-sm px-2 py-1.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-slate-100 text-xs font-semibold text-slate-700">
              {user.fullName?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <div
              className={cn(
                'min-w-0 flex-1 overflow-hidden leading-tight transition-opacity duration-150',
                isExpanded || mobileOpen ? 'opacity-100' : 'opacity-0'
              )}
            >
              <p className="truncate text-xs font-semibold text-slate-900">{user.fullName}</p>
              <p className="truncate text-[11px] capitalize text-slate-500">{user.userType}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            className="mt-1 flex h-9 w-full items-center gap-3 rounded-sm px-2.5 text-xs font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span
              className={cn(
                'whitespace-nowrap transition-opacity duration-150',
                isExpanded || mobileOpen ? 'opacity-100' : 'opacity-0'
              )}
            >
              Sign out
            </span>
          </button>
        </div>
      </aside>

      {/* Content Area (shifts smoothly ONLY when sidebar is pinned on desktop) */}
      <div
        className={cn(
          'flex min-h-screen min-w-0 flex-1 flex-col overflow-x-hidden transition-[padding-left] duration-200 ease-out',
          pinned ? 'lg:pl-60' : 'lg:pl-[60px]'
        )}
      >
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-sm border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-sm font-semibold capitalize text-slate-900">
              {user.userType === 'admin'
                ? 'Admin Workspace'
                : user.userType === 'driver'
                ? 'Driver Console'
                : 'Pink Auto Booking'}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              title={connected ? 'Connected to real-time updates' : 'Reconnecting to live updates...'}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-sm border px-2 py-1 text-[11px] font-medium',
                connected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  connected ? 'animate-pulse bg-emerald-500' : 'bg-amber-500'
                )}
              />
              {connected ? 'Live' : 'Syncing'}
            </span>

            {user.userType !== 'admin' && (
              <StatusBadge status={user.faceVerificationStatus} />
            )}
          </div>
        </header>

        <main className="min-w-0 flex-1 pb-16 sm:pb-6">{children}</main>

        <footer className="border-t border-slate-200 bg-white px-4 py-3 text-[11px] text-slate-500 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-2.5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-sm bg-[#ffb7c5] text-slate-900">
                <Car className="h-3 w-3" />
              </span>
              <span className="font-medium text-slate-700">PinkPath</span>
              <span className="text-slate-300">|</span>
              <span>© {new Date().getFullYear()} Women-Only Auto Service</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                SOS:
              </span>
              <a
                href="tel:112"
                className="rounded-sm border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
              >
                112
              </a>
              <a
                href="tel:1091"
                className="rounded-sm border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
              >
                1091
              </a>
              <a
                href="tel:100"
                className="rounded-sm border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
              >
                100
              </a>
            </div>

            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  connected ? 'bg-emerald-500' : 'bg-amber-500'
                )}
              />
              <span className={connected ? 'text-emerald-700' : 'text-amber-700'}>
                {connected ? 'Real-time sync active' : 'Reconnecting...'}
              </span>
            </div>
          </div>
        </footer>
      </div>

      {user.userType !== 'admin' && <SosButton floating />}
    </div>
  );
}
