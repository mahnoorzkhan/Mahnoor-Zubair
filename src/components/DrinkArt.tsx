import React, { useState } from 'react';
import { MenuItem } from '../shared/types.ts';

interface DrinkVisualProps {
  item: MenuItem;
  className?: string;
}

export const DrinkVisual: React.FC<DrinkVisualProps> = ({ item, className = '' }) => {
  const [imgError, setImgError] = useState(false);

  if (item.imageUrl && !imgError) {
    return (
      <div className={`relative overflow-hidden bg-[#FAF3F6] ${className}`}>
        <img
          src={item.imageUrl}
          alt={item.name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
      </div>
    );
  }

  // Bespoke Korean pastel SVG drink illustration for non-photographed items & fallback
  const isHot = item.category === 'Hot Chocolate';
  const isFizz = item.category === 'Iced Refreshers';

  return (
    <div
      className={`relative overflow-hidden flex items-center justify-center ${className}`}
      style={{
        background: `radial-gradient(circle at 30% 25%, #FFFFFF 0%, ${item.accentColor}38 55%, #F8EEF4 100%)`,
      }}
    >
      <svg
        viewBox="0 0 240 180"
        className="w-4/5 h-4/5 drop-shadow-[0_12px_20px_rgba(59,43,42,0.08)]"
        aria-label={item.name}
      >
        <defs>
          <linearGradient id={`grad-${item.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={item.accentColor} stopOpacity="0.95" />
            <stop offset="65%" stopColor={item.accentColor} stopOpacity="0.7" />
            <stop offset="100%" stopColor="#6D4C48" stopOpacity="0.85" />
          </linearGradient>
        </defs>

        {/* Soft coaster */}
        <ellipse cx="120" cy="152" rx="54" ry="10" fill="#F3E6EC" stroke="#E4CED8" strokeWidth="1.5" />

        {/* Straw */}
        {!isHot && (
          <path
            d="M136 52 L154 18 L164 21"
            fill="none"
            stroke="#E85D88"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Cup Body */}
        {isHot ? (
          <>
            <path
              d="M78 68 C78 68 80 144 120 144 C160 144 162 68 162 68 Z"
              fill="#FFF9FB"
              stroke="#D8BFC9"
              strokeWidth="2.5"
            />
            <path
              d="M161 84 C178 84 178 118 158 118"
              fill="none"
              stroke="#D8BFC9"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <ellipse cx="120" cy="68" rx="42" ry="10" fill={`url(#grad-${item.id})`} />
            {/* Cloud Foam */}
            <path
              d="M84 68 C88 52 104 49 112 56 C120 46 138 48 144 57 C152 54 158 61 156 68 Z"
              fill="#FFFFFF"
            />
          </>
        ) : (
          <>
            <path
              d="M80 54 L90 142 C91 147 149 147 150 142 L160 54 Z"
              fill="#FFFFFF"
              fillOpacity="0.65"
              stroke="#DFC7D2"
              strokeWidth="2"
            />
            <path
              d="M84 70 L92 138 C93 142 147 142 148 138 L156 70 Z"
              fill={`url(#grad-${item.id})`}
            />
            {/* Ice Cubes or Boba Bubbles */}
            {isFizz ? (
              <>
                <rect x="98" y="80" width="16" height="16" rx="4" fill="#FFFFFF" fillOpacity="0.65" transform="rotate(-12 106 88)" />
                <rect x="122" y="88" width="14" height="14" rx="4" fill="#FFFFFF" fillOpacity="0.6" transform="rotate(14 129 95)" />
                <circle cx="110" cy="118" r="3" fill="#FFFFFF" fillOpacity="0.8" />
                <circle cx="132" cy="110" r="2.5" fill="#FFFFFF" fillOpacity="0.8" />
              </>
            ) : (
              <>
                <circle cx="102" cy="130" r="5" fill="#4B3432" fillOpacity="0.7" />
                <circle cx="116" cy="132" r="5" fill="#4B3432" fillOpacity="0.7" />
                <circle cx="131" cy="129" r="5" fill="#4B3432" fillOpacity="0.7" />
                <circle cx="109" cy="122" r="4.5" fill="#4B3432" fillOpacity="0.6" />
              </>
            )}
            {/* Cloud Cream Top */}
            <path
              d="M82 68 C88 50 105 46 116 55 C126 44 146 48 158 68 Z"
              fill="#FFFDFE"
            />
          </>
        )}

        {/* Cute Sparkle Stars */}
        <path d="M52 52 L55 59 L62 62 L55 65 L52 72 L49 65 L42 62 L49 59 Z" fill="#E85D88" fillOpacity="0.55" />
        <path d="M186 92 L188 97 L193 99 L188 101 L186 106 L184 101 L179 99 L184 97 Z" fill="#8C6BC8" fillOpacity="0.6" />
      </svg>
    </div>
  );
};
