import React, { useMemo, useRef, useState } from 'react';
import { Compass, LocateFixed, MapPin, Navigation, ZoomIn, ZoomOut } from 'lucide-react';
import { DeliveryInfo, RiderRecord } from '../shared/types.ts';

interface DeliveryRouteMapProps {
  delivery: DeliveryInfo;
  riders?: RiderRecord[];
  title?: string;
  heightClass?: string;
}

export const DeliveryRouteMap: React.FC<DeliveryRouteMapProps> = ({
  delivery,
  riders = [],
  title = 'Live Dispatch Route',
  heightClass = 'h-80',
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const draggingRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  // Project lat/lng into a clean 600x360 vector map canvas
  const projection = useMemo(() => {
    const hub = delivery.dispatchHub;
    const dest = delivery.destination;
    const allPoints = [hub, dest];
    if (delivery.riderLocation) allPoints.push(delivery.riderLocation);
    for (const r of riders) {
      allPoints.push(r.currentLocation);
    }

    const lats = allPoints.map((p) => p.lat);
    const lngs = allPoints.map((p) => p.lng);
    const minLat = Math.min(...lats) - 0.025;
    const maxLat = Math.max(...lats) + 0.025;
    const minLng = Math.min(...lngs) - 0.025;
    const maxLng = Math.max(...lngs) + 0.025;

    const toXY = (lat: number, lng: number) => {
      const nx = (lng - minLng) / Math.max(0.001, maxLng - minLng);
      const ny = 1 - (lat - minLat) / Math.max(0.001, maxLat - minLat);
      return {
        x: 70 + nx * 460,
        y: 55 + ny * 250,
      };
    };

    const hubPt = toXY(hub.lat, hub.lng);
    const destPt = toXY(dest.lat, dest.lng);
    const midPt = {
      x: (hubPt.x + destPt.x) / 2 + (destPt.y - hubPt.y) * 0.16,
      y: (hubPt.y + destPt.y) / 2 - (destPt.x - hubPt.x) * 0.14,
    };

    // Compute rider position along quadratic Bezier or actual coordinates if sharing enabled
    const t = Math.max(0, Math.min(1, (delivery.routeProgress || 0) / 100));
    const bezierPt = {
      x: (1 - t) * (1 - t) * hubPt.x + 2 * (1 - t) * t * midPt.x + t * t * destPt.x,
      y: (1 - t) * (1 - t) * hubPt.y + 2 * (1 - t) * t * midPt.y + t * t * destPt.y,
    };

    const riderPt =
      delivery.locationSharingEnabled && delivery.riderLocation
        ? toXY(delivery.riderLocation.lat, delivery.riderLocation.lng)
        : bezierPt;

    return { hubPt, destPt, midPt, riderPt, toXY };
  }, [delivery, riders]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current.active) return;
    setPan({
      x: Math.max(-140, Math.min(140, draggingRef.current.origX + (e.clientX - draggingRef.current.startX))),
      y: Math.max(-100, Math.min(100, draggingRef.current.origY + (e.clientY - draggingRef.current.startY))),
    });
  };

  const handlePointerUp = () => {
    draggingRef.current.active = false;
  };

  const pathD = `M ${projection.hubPt.x} ${projection.hubPt.y} Q ${projection.midPt.x} ${projection.midPt.y} ${projection.destPt.x} ${projection.destPt.y}`;

  return (
    <div className="rounded-2xl border border-[#3B2B2A]/10 bg-[#FCF8FA] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#3B2B2A]/10 bg-white">
        <div className="flex items-center gap-2">
          <Navigation className="w-4 h-4 text-[#E85D88]" />
          <span className="text-sm font-semibold text-[#3B2B2A]">{title}</span>
          <span className="text-xs text-[#75605E]">· {delivery.cityZone}</span>
        </div>
        <div className="flex items-center gap-3 text-xs tabular-nums text-[#75605E]">
          <span>{delivery.distanceKm} km</span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-[#3B2B2A]">ETA {delivery.estimatedMinutes} min</span>
          <span aria-hidden="true">·</span>
          <span>
            {delivery.locationSharingEnabled ? 'Rider GPS Live' : 'Route Estimate'}
          </span>
        </div>
      </div>

      <div
        className={`relative w-full ${heightClass} select-none cursor-grab active:cursor-grabbing overflow-hidden bg-gradient-to-br from-[#FFF9FC] via-[#F7F2FC] to-[#FFF4EE]`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <svg
          viewBox="0 0 600 360"
          className="w-full h-full transition-transform duration-150"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
        >
          {/* Subtle Urban Grid & Pastel Neighborhood Blocks */}
          <defs>
            <pattern id="cityGrid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#E8DCE4" strokeWidth="0.75" />
            </pattern>
            <linearGradient id="routeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#8C6BC8" />
              <stop offset="100%" stopColor="#E85D88" />
            </linearGradient>
          </defs>

          <rect width="600" height="360" fill="url(#cityGrid)" />

          {/* Aesthetic Coastal / Park Contours */}
          <path
            d="M 0 310 Q 180 280 340 315 T 600 295 L 600 360 L 0 360 Z"
            fill="#E9E1F5"
            fillOpacity="0.45"
          />
          <circle cx="480" cy="70" r="46" fill="#FCE7F3" fillOpacity="0.45" />
          <circle cx="130" cy="240" r="38" fill="#FFEDD5" fillOpacity="0.45" />

          {/* Arterial Roads */}
          <path d="M 30 180 L 570 165" stroke="#EADFE6" strokeWidth="6" strokeLinecap="round" />
          <path d="M 290 25 L 315 335" stroke="#EADFE6" strokeWidth="5" strokeLinecap="round" />

          {/* Route Track Background */}
          <path
            d={pathD}
            fill="none"
            stroke="#E5D5E4"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray="10 8"
          />

          {/* Active Route Polyline */}
          <path
            d={pathD}
            fill="none"
            stroke="url(#routeGrad)"
            strokeWidth="4.5"
            strokeLinecap="round"
          />

          {/* Extra Fleet Riders if provided */}
          {riders.map((r) => {
            if (r.id === delivery.riderId) return null;
            const pt = projection.toXY(r.currentLocation.lat, r.currentLocation.lng);
            return (
              <g key={r.id} transform={`translate(${pt.x}, ${pt.y})`}>
                <circle r="6" fill="#FFFFFF" stroke="#8C6BC8" strokeWidth="2" />
                <text y="16" textAnchor="middle" className="text-[9px] fill-[#75605E] font-medium">
                  {r.name.split(' ')[0]}
                </text>
              </g>
            );
          })}

          {/* Dispatch Hub Marker */}
          <g transform={`translate(${projection.hubPt.x}, ${projection.hubPt.y})`}>
            <circle r="15" fill="#8C6BC8" fillOpacity="0.16" />
            <circle r="9" fill="#8C6BC8" stroke="#FFFFFF" strokeWidth="2.5" />
            <rect x="-62" y="-34" width="124" height="20" rx="6" fill="#3B2B2A" />
            <text y="-21" textAnchor="middle" className="text-[9.5px] fill-white font-semibold">
              Cloud Dispatch Hub
            </text>
          </g>

          {/* Customer Delivery Pin */}
          <g transform={`translate(${projection.destPt.x}, ${projection.destPt.y})`}>
            <circle r="16" fill="#E85D88" fillOpacity="0.18" />
            <circle r="9" fill="#E85D88" stroke="#FFFFFF" strokeWidth="2.5" />
            <rect x="-56" y="14" width="112" height="20" rx="6" fill="#FFFFFF" stroke="#E4CED8" strokeWidth="1" />
            <text y="27" textAnchor="middle" className="text-[9.5px] fill-[#3B2B2A] font-semibold">
              {delivery.destination.label || delivery.cityZone}
            </text>
          </g>

          {/* Active Rider Pin */}
          {(delivery.riderName || delivery.routeProgress > 0) && (
            <g transform={`translate(${projection.riderPt.x}, ${projection.riderPt.y})`}>
              <circle r="18" fill="#E85D88" fillOpacity="0.15" />
              <circle r="11" fill="#FFFDFE" stroke="#E85D88" strokeWidth="3" />
              <circle r="4" fill="#E85D88" />
              <rect x="-48" y="-33" width="96" height="19" rx="6" fill="#E85D88" />
              <text y="-20" textAnchor="middle" className="text-[9.5px] fill-white font-semibold">
                {delivery.riderName || 'Rider'} · {delivery.routeProgress}%
              </text>
            </g>
          )}
        </svg>

        {/* Interactive Pan/Zoom Controls */}
        <div className="absolute bottom-3 right-3 flex items-center gap-1.5 bg-white/95 border border-[#3B2B2A]/10 rounded-xl p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.2).toFixed(2))))}
            className="p-1.5 rounded-lg hover:bg-[#FAF3F6] text-[#3B2B2A]"
            aria-label="Zoom in route map"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.2).toFixed(2))))}
            className="p-1.5 rounded-lg hover:bg-[#FAF3F6] text-[#3B2B2A]"
            aria-label="Zoom out route map"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="p-1.5 rounded-lg hover:bg-[#FAF3F6] text-[#3B2B2A]"
            aria-label="Recenter route map"
          >
            <LocateFixed className="w-4 h-4" />
          </button>
        </div>

        {/* Map Legend Overlay */}
        <div className="absolute top-3 left-3 bg-white/95 border border-[#3B2B2A]/10 rounded-xl px-3 py-2 text-[11px] text-[#75605E] shadow-sm max-w-[260px]">
          <div className="flex items-center gap-1.5 font-medium text-[#3B2B2A]">
            <Compass className="w-3.5 h-3.5 text-[#8C6BC8]" />
            <span>Online-Only Cloud Kitchen Dispatch</span>
          </div>
          <p className="mt-0.5 truncate">
            <MapPin className="w-3 h-3 inline mr-1 text-[#E85D88]" />
            {delivery.address}
          </p>
        </div>
      </div>
    </div>
  );
};
