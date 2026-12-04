'use client';
import React, { useEffect, useState } from 'react';

const SNOWFLAKES = Array.from({ length: 34 }, (_, i) => ({
  id: i,
  left: ((i * 29 + 7) % 98) + 1,
  size: 7 + (i % 4) * 3,
  duration: 10 + (i % 7) * 2.4,
  delay: -((i * 1.9) % 16),
  opacity: 0.38 + (i % 4) * 0.14,
  drift: i % 2 === 0 ? 1 : -1,
}));

const FAIRY_LIGHTS = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  color: i % 3 === 0 ? '#dc2626' : i % 3 === 1 ? '#f59e0b' : '#16a34a',
  delay: (i % 5) * 0.45,
}));

export function dispatchChristmasChange(enabled: boolean) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('qbank-christmas-changed', { detail: { enabled } }));
  }
}

export default function ChristmasTheme() {
  const [enabled, setEnabled] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    fetch('/api/theme', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (active && typeof d?.christmasEnabled === 'boolean') {
          setEnabled(d.christmasEnabled);
        }
      })
      .catch(() => {
        if (active) setEnabled(true);
      });

    const onChange = (e: Event) => {
      const ce = e as CustomEvent<{ enabled: boolean }>;
      if (typeof ce.detail?.enabled === 'boolean') {
        setEnabled(ce.detail.enabled);
      }
    };
    window.addEventListener('qbank-christmas-changed', onChange);
    return () => {
      active = false;
      window.removeEventListener('qbank-christmas-changed', onChange);
    };
  }, []);

  useEffect(() => {
    if (enabled) {
      document.body.classList.add('christmas-mode');
    } else {
      document.body.classList.remove('christmas-mode');
    }
    return () => document.body.classList.remove('christmas-mode');
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div className="xmas-overlay" aria-hidden="true">
      {/* 1. Top Festive Garland & Twinkling Lights Strip */}
      <div className="xmas-top-garland">
        <div className="xmas-lights-row">
          {FAIRY_LIGHTS.map((l) => (
            <span
              key={l.id}
              className="xmas-bulb"
              style={{
                backgroundColor: l.color,
                boxShadow: `0 0 8px ${l.color}`,
                animationDelay: `${l.delay}s`,
              }}
            />
          ))}
        </div>
      </div>

      {/* 2. Festive Slogan Ribbon (Tucked cleanly at top edge, zero layout push) */}
      <div className="xmas-slogan-wrap">
        <div className="xmas-slogan-pill">
          <span className="xmas-slogan-star">✦</span>
          <span>TT Kiểm định VNU vui mừng đón Giáng sinh 2026</span>
          <span className="xmas-slogan-star">✦</span>
        </div>
      </div>

      {/* 3. Santa & Reindeer Sleigh Gliding Across the Top Edge */}
      <div className="xmas-sleigh-track">
        <div className="xmas-sleigh">
          <svg width="168" height="44" viewBox="0 0 168 44" fill="none" xmlns="http://www.w3.org/2000/svg">
            {/* Stardust trail */}
            <circle cx="8" cy="24" r="1.5" fill="#F59E0B" opacity="0.65" />
            <circle cx="17" cy="20" r="2" fill="#FBBF24" opacity="0.8" />
            <circle cx="26" cy="26" r="1.4" fill="#DC2626" opacity="0.7" />
            {/* Sleigh runner & body */}
            <path d="M32 34 C44 37, 66 37, 76 31 C79 29, 80 26, 77 25" stroke="#D97706" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <path d="M36 22 L42 32 L68 32 L73 20 L62 22 L54 19 L36 22 Z" fill="#C81E2B" stroke="#991B1B" strokeWidth="1" />
            {/* Gift sack */}
            <ellipse cx="44" cy="19" rx="6" ry="5.5" fill="#15803D" />
            <rect x="46" y="13" width="6" height="6" rx="1" fill="#F59E0B" />
            {/* Santa */}
            <circle cx="57" cy="16" r="4.5" fill="#FEE2E2" />
            <path d="M52 13 C54 7, 61 7, 63 13 Z" fill="#C81E2B" />
            <circle cx="63.5" cy="10" r="1.8" fill="#FFFFFF" />
            <path d="M53 18 C55 22, 60 22, 61 18" fill="#FFFFFF" />
            <rect x="52" y="20" width="10" height="7" rx="3" fill="#C81E2B" />
            {/* Reins */}
            <path d="M62 21 Q86 24, 114 21" stroke="#B45309" strokeWidth="1.2" fill="none" />
            <path d="M62 22 Q98 26, 144 20" stroke="#B45309" strokeWidth="1.2" fill="none" />
            {/* Reindeer 1 */}
            <g transform="translate(104, 14)">
              <ellipse cx="12" cy="12" rx="8" ry="4" fill="#92400E" />
              <circle cx="21" cy="7" r="3.4" fill="#92400E" />
              <path d="M18 9 L20 6" stroke="#92400E" strokeWidth="2.5" />
              <path d="M21 4 L23 0 M21 4 L19 1 M22 2 L25 2" stroke="#78350F" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M7 15 L4 22 M10 15 L9 22 M16 15 L19 21 M18 14 L22 20" stroke="#78350F" strokeWidth="1.7" strokeLinecap="round" />
              <circle cx="24.5" cy="7.5" r="1.4" fill="#DC2626" />
            </g>
            {/* Lead Reindeer (Rudolph) */}
            <g transform="translate(136, 12)">
              <ellipse cx="12" cy="12" rx="8.5" ry="4.2" fill="#78350F" />
              <circle cx="21.5" cy="7" r="3.5" fill="#78350F" />
              <path d="M18 9 L20.5 6" stroke="#78350F" strokeWidth="2.6" />
              <path d="M21.5 4 L23.5 0 M21.5 4 L19.5 1 M22.5 2 L25.5 2" stroke="#451A03" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M7 15 L4 22 M10 15 L9 22 M16 15 L19 21 M18 14 L22 20" stroke="#451A03" strokeWidth="1.7" strokeLinecap="round" />
              <circle cx="25.2" cy="7.4" r="2" fill="#EF4444" />
            </g>
          </svg>
        </div>
      </div>

      {/* 4. Falling Snowflakes */}
      <div className="xmas-snow-layer">
        {SNOWFLAKES.map((f) => (
          <span
            key={f.id}
            className={`xmas-flake ${f.drift > 0 ? 'drift-r' : 'drift-l'}`}
            style={{
              left: `${f.left}%`,
              fontSize: `${f.size}px`,
              opacity: f.opacity,
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
            }}
          >
            ❄
          </span>
        ))}
      </div>

      {/* 5. Bottom-Right Decorated Christmas Tree (Corner Empty Space Only) */}
      <div className="xmas-corner-tree xmas-corner-right">
        <svg width="88" height="116" viewBox="0 0 88 116" fill="none" xmlns="http://www.w3.org/2000/svg">
          {/* Star */}
          <path d="M44 4 L47 12 L55 12 L48.5 17 L51 25 L44 20 L37 25 L39.5 17 L33 12 L41 12 Z" fill="#F59E0B" />
          {/* Tree tiers */}
          <path d="M44 19 L62 46 L26 46 Z" fill="#16A34A" />
          <path d="M44 36 L70 72 L18 72 Z" fill="#15803D" />
          <path d="M44 56 L78 98 L10 98 Z" fill="#166534" />
          {/* Trunk */}
          <rect x="37" y="98" width="14" height="14" rx="2" fill="#78350F" />
          {/* Red & Gold ornaments */}
          <circle cx="44" cy="36" r="3.2" fill="#DC2626" className="xmas-ornament" />
          <circle cx="34" cy="58" r="3.4" fill="#F59E0B" className="xmas-ornament d2" />
          <circle cx="53" cy="54" r="3.2" fill="#DC2626" className="xmas-ornament d3" />
          <circle cx="28" cy="84" r="3.6" fill="#DC2626" className="xmas-ornament d2" />
          <circle cx="46" cy="78" r="3.4" fill="#FBBF24" className="xmas-ornament" />
          <circle cx="60" cy="86" r="3.5" fill="#DC2626" className="xmas-ornament d3" />
          {/* Gift box at base */}
          <rect x="55" y="100" width="16" height="12" rx="2" fill="#C81E2B" />
          <rect x="61.5" y="100" width="3" height="12" fill="#FBBF24" />
          <rect x="55" y="104.5" width="16" height="3" fill="#FBBF24" />
        </svg>
      </div>

      {/* 6. Bottom-Left Holly & Ornaments Accent */}
      <div className="xmas-corner-tree xmas-corner-left">
        <svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 52 C14 34, 28 24, 44 26 C36 38, 28 48, 12 52 Z" fill="#15803D" opacity="0.88" />
          <path d="M8 46 C18 42, 34 44, 48 54 C32 58, 18 56, 8 46 Z" fill="#16A34A" opacity="0.85" />
          <circle cx="22" cy="44" r="4.2" fill="#C81E2B" />
          <circle cx="30" cy="47" r="3.8" fill="#DC2626" />
          <circle cx="26" cy="39" r="3.5" fill="#EF4444" />
          <circle cx="21" cy="43" r="1.2" fill="#FCA5A5" />
        </svg>
      </div>
    </div>
  );
}
