import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Droplets,
  Layers,
  Sprout,
  Wheat,
  Waves,
  X,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { ChamberId } from '../../types/game';

export function UndergroundModal() {
  const showUnderground = useGameStore((s) => s.showUnderground);
  const underground = useGameStore((s) => s.underground);
  const weather = useGameStore((s) => s.weather);
  const resources = useGameStore((s) => s.resources);
  const commands = useGameStore((s) => s.commands);
  const [selectedId, setSelectedId] = useState<ChamberId>('fungus_garden');

  if (!showUnderground) return null;

  const selected = underground.chambers.find((c) => c.id === selectedId) ?? underground.chambers[0];
  const waterLevelY = 290 - (underground.moisture / 100) * 185;

  const tunnels: Array<[ChamberId, ChamberId]> = [
    ['tunnel_barricade', 'royal_chamber'],
    ['royal_chamber', 'fungus_garden'],
    ['royal_chamber', 'larvae_nursery'],
    ['fungus_garden', 'granary_cistern'],
    ['larvae_nursery', 'drainage_tunnel'],
    ['granary_cistern', 'drainage_tunnel'],
  ];

  const getChamber = (id: ChamberId) => underground.chambers.find((c) => c.id === id);

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/84 p-3">
      <div className="hud-panel w-full max-w-3xl rounded-2xl p-3 lg:p-4 text-xs flex flex-col gap-2.5 max-h-[94vh] overflow-y-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#857253]/35 pb-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-amber-300" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-amber-200">
              Underground Nest &amp; Fungus Gardens (`)
            </h3>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                underground.flooded
                  ? 'border-red-400/70 bg-red-950/75 text-red-200 raid-pulse'
                  : 'border-sky-400/45 bg-sky-950/55 text-sky-200'
              }`}
              title={`Moisture rises during Rainstorm (${weather.name}) & Garden Hose Flood. Build Drainage Tunnel to prevent flooding!`}
            >
              <Waves className="h-3 w-3" />
              <span>Moisture: {underground.moisture}% {underground.flooded ? '(FLOODED -30%)' : ''}</span>
            </span>
            {underground.fungusFoodPerMin > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/45 bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                <Sprout className="h-3 w-3" />
                <span>+{underground.fungusFoodPerMin} Food/m</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => commands?.jumpToSurfaceHQ()}
              className="hud-button rounded-lg px-2.5 py-1 text-[10px] font-bold text-sky-200 cursor-pointer"
            >
              Surface
            </button>
            <button
              onClick={() => commands?.toggleUnderground()}
              className="hud-button flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Surface Invasion Breach Alert */}
        {underground.surfaceBreached && (
          <div className="raid-pulse flex items-center justify-between gap-2 rounded-xl border border-red-400/80 bg-red-950/88 px-3 py-1.5 text-[11px] font-bold text-red-100">
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-yellow-300" />
              <span>Surface Entrance Breached! Enemy units attacking Queen&apos;s Chamber!</span>
            </span>
            <button
              onClick={() => commands?.jumpToSurfaceHQ()}
              className="rounded-lg bg-red-600/80 hover:bg-red-500 px-2.5 py-1 text-[10px] font-bold uppercase text-white cursor-pointer"
            >
              Jump to Surface
            </button>
          </div>
        )}

        {/* Hand-Inked 2D Earth Strata Cross-Section SVG */}
        <div className="relative overflow-hidden rounded-xl border border-[#857253]/50 bg-[#1a120c]">
          <svg viewBox="0 0 640 300" className="block w-full h-auto max-h-[44vh]">
            <defs>
              <linearGradient id="soilStrata" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4f6338" />
                <stop offset="8%" stopColor="#5a402b" />
                <stop offset="45%" stopColor="#352318" />
                <stop offset="100%" stopColor="#1b110c" />
              </linearGradient>
              <linearGradient id="floodWater" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#0369a1" stopOpacity="0.55" />
              </linearGradient>
            </defs>

            {/* Earth Layers */}
            <rect width="640" height="300" fill="url(#soilStrata)" />
            <path d="M0,26 Q160,18 320,26 T640,24 L640,0 L0,0 Z" fill="#4f6338" stroke="#221710" strokeWidth="2.5" />
            <path d="M0,108 Q160,96 320,112 T640,104" fill="none" stroke="#261810" strokeWidth="2" opacity="0.55" />
            <path d="M0,204 Q160,192 320,210 T640,196" fill="none" stroke="#180f0a" strokeWidth="2.5" opacity="0.6" />

            {/* Tunnel Connectors */}
            {tunnels.map(([aId, bId]) => {
              const a = getChamber(aId);
              const b = getChamber(bId);
              if (!a || !b) return null;
              return (
                <g key={`${aId}-${bId}`}>
                  <line x1={a.cx} y1={a.cy} x2={b.cx} y2={b.cy} stroke="#140c08" strokeWidth="28" strokeLinecap="round" />
                  <line x1={a.cx} y1={a.cy} x2={b.cx} y2={b.cy} stroke="#4a3122" strokeWidth="18" strokeLinecap="round" />
                </g>
              );
            })}

            {/* Dynamic Underground Water / Moisture Overlay */}
            {underground.moisture > 40 && (
              <rect
                x="0"
                y={waterLevelY}
                width="640"
                height={Math.max(0, 300 - waterLevelY)}
                fill="url(#floodWater)"
                pointerEvents="none"
              />
            )}

            {/* Chamber Nodes */}
            {underground.chambers.map((ch) => {
              const isSel = selected?.id === ch.id;
              const built = ch.level > 0;
              return (
                <g
                  key={ch.id}
                  transform={`translate(${ch.cx}, ${ch.cy})`}
                  className="cursor-pointer"
                  onClick={() => setSelectedId(ch.id)}
                >
                  {/* Bioluminescent Glow */}
                  {built && <ellipse rx="46" ry="30" fill={ch.color} opacity="0.16" />}
                  {/* Outer inked cavern */}
                  <ellipse
                    rx="42"
                    ry="25"
                    fill={built ? '#2a1c14' : '#1c1410'}
                    stroke={isSel ? '#fef08a' : built ? ch.color : '#6b5b49'}
                    strokeWidth={isSel ? 3.2 : 2.2}
                    strokeDasharray={built ? undefined : '4 3'}
                  />
                  {/* Chamber Level Icon Details */}
                  {ch.id === 'fungus_garden' && built && (
                    <g>
                      <circle cx="-12" cy="-2" r="5" fill="#4ade80" />
                      <circle cx="0" cy="-7" r="6" fill="#86efac" />
                      <circle cx="13" cy="-1" r="4.5" fill="#4ade80" />
                    </g>
                  )}
                  {ch.id === 'royal_chamber' && (
                    <ellipse cx="0" cy="-2" rx="14" ry="7" fill="#facc15" opacity="0.35" stroke="#fde047" strokeWidth="1.2" />
                  )}
                  <text
                    y="4"
                    textAnchor="middle"
                    fill={built ? '#fef3c7' : '#a8a29e'}
                    fontSize="10.5"
                    fontWeight="bold"
                  >
                    {ch.shortName}
                  </text>
                  <text
                    y="17"
                    textAnchor="middle"
                    fill={built ? ch.color : '#78716c'}
                    fontSize="9"
                    fontWeight="bold"
                  >
                    Lv.{ch.level}/{ch.maxLevel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Chamber Inspector & Upgrade Bar */}
        {selected && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#857253]/40 bg-black/45 p-3">
            <div className="min-w-[200px] flex-1">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: selected.color }} />
                <span className="text-xs font-bold text-amber-100">
                  {selected.name} (Lv.{selected.level}/{selected.maxLevel})
                </span>
              </div>
              <div className="mt-0.5 text-[10px] font-semibold text-emerald-300">{selected.effectPerLevel}</div>
              <p className="mt-0.5 text-[10px] text-[#d8ccb8]/80">{selected.description}</p>
            </div>

            {selected.nextCost ? (
              <button
                onClick={() => commands?.upgradeChamber(selected.id)}
                disabled={!selected.canAfford}
                className="hud-button flex items-center gap-2 rounded-xl px-3 py-2 text-[11px] font-bold text-amber-100 cursor-pointer"
              >
                <ArrowUpCircle className="h-4 w-4 text-emerald-300" />
                <span>{selected.level === 0 ? 'Excavate Lv.1' : `Upgrade Lv.${selected.level + 1}`}</span>
                <span className="flex items-center gap-1.5 text-[10px] tabular-nums border-l border-white/15 pl-2">
                  {selected.nextCost.food > 0 && (
                    <span className={resources.food >= selected.nextCost.food ? 'text-amber-300' : 'text-red-400'}>
                      <Wheat className="inline h-3 w-3 mr-0.5" />{selected.nextCost.food}
                    </span>
                  )}
                  {selected.nextCost.material > 0 && (
                    <span className={resources.material >= selected.nextCost.material ? 'text-orange-300' : 'text-red-400'}>
                      M:{selected.nextCost.material}
                    </span>
                  )}
                  {selected.nextCost.water > 0 && (
                    <span className={resources.water >= selected.nextCost.water ? 'text-sky-300' : 'text-red-400'}>
                      <Droplets className="inline h-3 w-3 mr-0.5" />{selected.nextCost.water}
                    </span>
                  )}
                </span>
              </button>
            ) : (
              <div className="rounded-lg border border-emerald-400/40 bg-emerald-950/50 px-3 py-1.5 text-[10px] font-bold uppercase text-emerald-200">
                Max Level
              </div>
            )}
          </div>
        )}

        {/* Quick Chamber Pills (handy on narrow 735x610 screens!) */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1">
          {underground.chambers.map((ch) => (
            <button
              key={ch.id}
              onClick={() => setSelectedId(ch.id)}
              className={`hud-button flex flex-col items-center rounded-lg px-1.5 py-1 text-[9px] font-bold cursor-pointer ${
                selected?.id === ch.id ? '!border-amber-300 !bg-amber-900/45 text-amber-100' : 'text-[#d8ccb8]'
              }`}
            >
              <span className="truncate">{ch.shortName}</span>
              <span style={{ color: ch.level > 0 ? ch.color : '#78716c' }}>Lv.{ch.level}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
