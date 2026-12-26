import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Edit3, Loader2, Map as MapIcon, Plus, Power, Trash2 } from 'lucide-react';
import { apiRequest, formatApiError } from '../lib/api.js';
import { parseDecimal } from '../lib/parsers.js';
import { DEFAULT_LOCATION } from '../lib/utils.js';
import { useRealtimeEvent } from '../context/RealtimeContext.jsx';
import { PinkInput } from './PinkInput.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { ZonePickerMap } from './ZonePickerMap.jsx';

const INITIAL_FORM = {
  name: '',
  city: 'Tiruchirappalli',
  centerLat: String(DEFAULT_LOCATION.lat),
  centerLng: String(DEFAULT_LOCATION.lng),
  radiusKm: '15',
  description: '',
  isActive: true,
};

export function AdminZonesPanel() {
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);

  const loadZones = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await apiRequest('/zones');
      setZones(res.zones || []);
    } catch (err) {
      if (!silent) toast.error(formatApiError(err));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadZones();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadZones]);

  useRealtimeEvent('zones:updated', () => {
    loadZones({ silent: true });
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const centerLat = parseDecimal(form.centerLat, NaN);
    const centerLng = parseDecimal(form.centerLng, NaN);
    const radiusKm = parseDecimal(form.radiusKm, 0);

    if (!Number.isFinite(centerLat) || !Number.isFinite(centerLng)) {
      toast.error('Please enter valid latitude and longitude coordinates.');
      return;
    }
    if (radiusKm <= 0) {
      toast.error('Zone radius must be greater than 0 km.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        city: form.city.trim(),
        centerLat,
        centerLng,
        radiusKm,
        description: form.description.trim(),
        isActive: form.isActive,
      };
      if (editingId) {
        const res = await apiRequest(`/zones/${editingId}`, {
          method: 'PUT',
          body: payload,
        });
        toast.success(res.message || 'Zone updated.');
      } else {
        const res = await apiRequest('/zones', {
          method: 'POST',
          body: payload,
        });
        toast.success(res.message || 'Zone created.');
      }
      setEditingId(null);
      setForm(INITIAL_FORM);
      await loadZones({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (z) => {
    setEditingId(z.id);
    setForm({
      name: z.name,
      city: z.city,
      centerLat: String(z.centerLat),
      centerLng: String(z.centerLng),
      radiusKm: String(z.radiusKm),
      description: z.description || '',
      isActive: Boolean(z.isActive),
    });
  };

  const handleToggle = async (z) => {
    try {
      const res = await apiRequest(`/zones/${z.id}`, {
        method: 'PUT',
        body: { isActive: !z.isActive },
      });
      toast.success(res.message || 'Zone status updated.');
      await loadZones({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    }
  };

  const handleDelete = async (z) => {
    if (!window.confirm(`Delete service zone "${z.name}"?`)) return;
    try {
      const res = await apiRequest(`/zones/${z.id}`, { method: 'DELETE' });
      toast.success(res.message || 'Zone deleted.');
      if (editingId === z.id) {
        setEditingId(null);
        setForm(INITIAL_FORM);
      }
      await loadZones({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    }
  };

  return (
    <div className="mt-4 space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="min-w-0 space-y-3 rounded-sm border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <MapIcon className="h-4 w-4 text-rose-600" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {editingId ? 'Edit Service Zone' : 'Add Service Zone'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Only coordinates inside active zones can request rides.
                </p>
              </div>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm(INITIAL_FORM);
                }}
                className="text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                Cancel edit
              </button>
            )}
          </div>

          <PinkInput
            label="Zone Name"
            required
            placeholder="e.g. Srirangam & Trichy Zone"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
          <PinkInput
            label="City"
            required
            placeholder="e.g. Tiruchirappalli"
            value={form.city}
            onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <PinkInput
              label="Center Lat"
              numericMode="signedDecimal"
              required
              value={form.centerLat}
              onChange={(e) => setForm((f) => ({ ...f, centerLat: e.target.value }))}
            />
            <PinkInput
              label="Center Lng"
              numericMode="signedDecimal"
              required
              value={form.centerLng}
              onChange={(e) => setForm((f) => ({ ...f, centerLng: e.target.value }))}
            />
            <PinkInput
              label="Radius (km)"
              numericMode="decimal"
              required
              value={form.radiusKm}
              onChange={(e) => setForm((f) => ({ ...f, radiusKm: e.target.value }))}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Description (optional)
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Area coverage notes..."
              className="w-full rounded-sm border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#ffb7c5]"
            />
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
              className="h-4 w-4 rounded-sm accent-rose-600"
            />
            Zone is active (allow passenger bookings)
          </label>

          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-1.5 rounded-sm bg-[#ffb7c5] px-4 py-2 text-xs font-medium text-slate-900 transition hover:bg-[#ffa0b3] disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            {editingId ? 'Save Zone Changes' : 'Create Service Zone'}
          </button>
        </form>

        {/* Map Preview */}
        <div className="min-w-0 space-y-2 lg:col-span-7">
          <div className="rounded-sm border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
            Use the <span className="font-semibold text-rose-700">Z</span> pin to set the zone center
            and drag the <span className="font-semibold text-slate-900">R</span> boundary pin to
            resize the service radius directly on the map.
          </div>
          <ZonePickerMap
            centerLat={parseDecimal(form.centerLat, DEFAULT_LOCATION.lat)}
            centerLng={parseDecimal(form.centerLng, DEFAULT_LOCATION.lng)}
            radiusKm={Math.max(0.5, parseDecimal(form.radiusKm, 15))}
            isActive={form.isActive}
            existingZones={zones.filter((z) => z.id !== editingId)}
            onChangeCenter={({ lat, lng, address }) => {
              setForm((f) => ({
                ...f,
                centerLat: String(lat),
                centerLng: String(lng),
                name: f.name || (address ? `${address.split(',')[0]} Zone` : f.name),
              }));
            }}
            onChangeRadius={(nextRadius) => {
              setForm((f) => ({ ...f, radiusKm: String(nextRadius) }));
            }}
            heightClass="h-80 sm:h-[430px]"
          />
        </div>
      </div>

      {/* Zones Table */}
      <section className="min-w-0 rounded-sm border border-slate-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            Configured Service Zones ({zones.length})
          </h3>
          <span className="text-[11px] text-slate-500">
            {zones.filter((z) => z.isActive).length} active zone(s) enforcing bookings
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-8 text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#ffb7c5]" />
            Loading zones...
          </div>
        ) : zones.length === 0 ? (
          <div className="rounded-sm border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-500">
            No service zones configured yet. All bookings are currently allowed until you add an active zone.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Zone Name</th>
                  <th className="px-3 py-2.5">City</th>
                  <th className="px-3 py-2.5">Center Coords</th>
                  <th className="px-3 py-2.5">Radius</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {zones.map((z) => (
                  <tr key={z.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-slate-900">{z.name}</p>
                      {z.description && (
                        <p className="max-w-xs truncate text-[11px] text-slate-500">
                          {z.description}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">{z.city}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-slate-600">
                      {z.centerLat.toFixed(5)}, {z.centerLng.toFixed(5)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-900">
                      {z.radiusKm} km
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge
                        status={z.isActive ? 'active' : 'inactive'}
                        label={z.isActive ? 'Active' : 'Inactive'}
                      />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEdit(z)}
                          className="inline-flex items-center gap-1 rounded-sm border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggle(z)}
                          className="inline-flex items-center gap-1 rounded-sm border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Power className="h-3 w-3" />
                          {z.isActive ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(z)}
                          className="inline-flex items-center gap-1 rounded-sm border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
