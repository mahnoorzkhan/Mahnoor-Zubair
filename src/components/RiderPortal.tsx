import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, Locate, Navigation, ShieldCheck, Truck } from 'lucide-react';
import { OrderRecord, RiderRecord } from '../shared/types.ts';
import { apiFetch, formatPkr } from '../lib/format.ts';
import { DeliveryRouteMap } from './DeliveryRouteMap.tsx';

interface RiderPortalProps {
  token: string;
  userId: string;
  userName: string;
}

export const RiderPortal: React.FC<RiderPortalProps> = ({ token, userId, userName }) => {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [riders, setRiders] = useState<RiderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sharingActive, setSharingActive] = useState(false);
  const [completionNote, setCompletionNote] = useState('');
  const watchIdRef = useRef<number | null>(null);

  const loadData = async () => {
    try {
      const data = await apiFetch<{ orders: OrderRecord[]; riders: RiderRecord[] }>(
        '/api/staff/orders',
        {},
        token
      );
      setOrders(data.orders);
      setRiders(data.riders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load rider dispatch.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [token]);

  const currentRider = riders.find((r) => r.id === userId) || riders[0];
  const assignedOrders = orders.filter(
    (o) =>
      o.delivery.riderId === currentRider?.id ||
      o.status === 'out_for_delivery' ||
      o.status === 'brewing'
  );
  const activeOrder =
    assignedOrders.find((o) => o.status === 'out_for_delivery') || assignedOrders[0];

  const updateRiderPosition = async (params: {
    routeProgress?: number;
    lat?: number;
    lng?: number;
    locationSharingEnabled?: boolean;
  }) => {
    if (!currentRider) return;
    try {
      const res = await apiFetch<{ rider: RiderRecord; order?: OrderRecord }>(
        `/api/riders/${currentRider.id}/location`,
        {
          method: 'POST',
          body: JSON.stringify({
            ...params,
            orderId: activeOrder?.id,
          }),
        },
        token
      );
      setRiders((prev) => prev.map((r) => (r.id === res.rider.id ? res.rider : r)));
      if (res.order) {
        setOrders((prev) => prev.map((o) => (o.id === res.order!.id ? res.order! : o)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to broadcast location.');
    }
  };

  const toggleGpsSharing = () => {
    if (sharingActive) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setSharingActive(false);
      updateRiderPosition({ locationSharingEnabled: false });
      return;
    }

    setSharingActive(true);
    updateRiderPosition({ locationSharingEnabled: true });

    if ('geolocation' in navigator) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          updateRiderPosition({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            locationSharingEnabled: true,
          });
        },
        () => {
          // If browser blocks GPS in sandbox, keep sharing active with route progression
          updateRiderPosition({ locationSharingEnabled: true });
        },
        { enableHighAccuracy: true, maximumAge: 5000 }
      );
    }
  };

  const handleOrderStatus = async (orderId: string, status: 'out_for_delivery' | 'delivered') => {
    try {
      const res = await apiFetch<{ order: OrderRecord }>(
        `/api/staff/orders/${orderId}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status,
            riderId: currentRider?.id,
            completionNote: status === 'delivered' ? completionNote || 'Delivered intact & chilled.' : undefined,
          }),
        },
        token
      );
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      setCompletionNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update delivery status.');
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-[#75605E]">Loading rider dispatch console...</div>;
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Rider Performance KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-4">
          <p className="text-xs text-[#75605E]">Active Rider</p>
          <p className="font-display text-lg font-bold text-[#3B2B2A] mt-1">
            {currentRider?.name || userName}
          </p>
          <p className="text-xs text-[#75605E] mt-0.5">{currentRider?.vehicle || 'Chilled Courier'}</p>
        </div>
        <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-4">
          <p className="text-xs text-[#75605E]">Completed Deliveries</p>
          <p className="font-mono text-2xl font-bold text-[#3B2B2A] mt-1 tabular-nums">
            {currentRider?.deliveriesCompleted ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-4">
          <p className="text-xs text-[#75605E]">On-Time Rate</p>
          <p className="font-mono text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
            {currentRider?.onTimeRatePct ?? 95}%
          </p>
        </div>
        <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-4">
          <p className="text-xs text-[#75605E]">Avg Delivery Time</p>
          <p className="font-mono text-2xl font-bold text-[#8C6BC8] mt-1 tabular-nums">
            {currentRider?.avgDeliveryMinutes ?? 22} min
          </p>
        </div>
      </div>

      {/* Active Route & GPS Sharing */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          {activeOrder ? (
            <>
              <DeliveryRouteMap
                delivery={activeOrder.delivery}
                riders={riders}
                title={`Active Route · ${activeOrder.orderNumber}`}
                heightClass="h-80"
              />

              <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#3B2B2A]">
                      Live GPS Location Sharing & Route Progress
                    </h3>
                    <p className="text-xs text-[#75605E]">
                      Share real-time rider coordinates with customer & operations dispatch
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={toggleGpsSharing}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                      sharingActive || currentRider?.locationSharingEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#FAF3F6] border border-[#3B2B2A]/15 text-[#3B2B2A]'
                    }`}
                  >
                    <Locate className="w-4 h-4" />
                    <span>
                      {sharingActive || currentRider?.locationSharingEnabled
                        ? 'GPS Sharing Enabled'
                        : 'Enable Location Sharing'}
                    </span>
                  </button>
                </div>

                <div>
                  <div className="flex justify-between text-xs text-[#75605E] mb-1.5">
                    <span>Route Progress ({activeOrder.delivery.routeProgress}%)</span>
                    <span>ETA: {activeOrder.delivery.estimatedMinutes} mins</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={activeOrder.delivery.routeProgress}
                    onChange={(e) =>
                      updateRiderPosition({
                        routeProgress: Number(e.target.value),
                        locationSharingEnabled: true,
                      })
                    }
                    className="w-full accent-[#E85D88]"
                  />
                </div>

                {activeOrder.status === 'out_for_delivery' ? (
                  <div className="pt-2 border-t border-[#3B2B2A]/10 flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={completionNote}
                      onChange={(e) => setCompletionNote(e.target.value)}
                      placeholder="Delivery note (e.g. Handed to customer at gate)"
                      className="flex-1 rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => handleOrderStatus(activeOrder.id, 'delivered')}
                      className="px-4 py-2.5 rounded-xl bg-[#E85D88] hover:bg-[#D84B77] text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Confirm Delivery Complete</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOrderStatus(activeOrder.id, 'out_for_delivery')}
                    className="w-full py-2.5 rounded-xl bg-[#3B2B2A] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Truck className="w-4 h-4" />
                    <span>Pick Up & Start Delivery Route</span>
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-3xl border border-[#3B2B2A]/10 bg-white p-8 text-center text-sm text-[#75605E]">
              No active deliveries assigned right now.
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 space-y-3">
          <h3 className="font-display text-lg font-bold text-[#3B2B2A] flex items-center gap-2">
            <Navigation className="w-4 h-4 text-[#E85D88]" />
            <span>Dispatch Queue</span>
          </h3>
          <div className="space-y-2.5 max-h-[460px] overflow-y-auto">
            {assignedOrders.map((ord) => (
              <div
                key={ord.id}
                className="rounded-2xl border border-[#3B2B2A]/10 p-3.5 bg-[#FCF9FC] space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-[#3B2B2A]">{ord.orderNumber}</span>
                  <span className="text-xs font-semibold uppercase text-[#8C6BC8]">
                    {ord.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-xs text-[#3B2B2A] font-medium">
                  {ord.customerName} · {ord.customerPhone}
                </p>
                <p className="text-xs text-[#75605E]">{ord.delivery.address}</p>
                <div className="flex items-center justify-between pt-1 text-xs">
                  <span className="font-mono font-semibold text-[#3B2B2A] tabular-nums">
                    {ord.paymentMethod === 'cash_on_delivery'
                      ? `Collect COD: ${formatPkr(ord.totalPkr)}`
                      : `Prepaid (${formatPkr(ord.totalPkr)})`}
                  </span>
                  <span className="text-[#75605E] flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {ord.delivery.distanceKm} km
                  </span>
                </div>
              </div>
            ))}
          </div>
          <div className="rounded-xl bg-[#FAF5FC] border border-[#8C6BC8]/20 p-3 text-xs text-[#75605E] flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-[#8C6BC8] shrink-0 mt-0.5" />
            <span>
              Online-Only Dispatch Protocol: Collect beverages from the Cloud Dispatch Hub insulated locker bay.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
