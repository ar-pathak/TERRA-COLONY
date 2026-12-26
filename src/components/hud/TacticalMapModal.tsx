import { useEffect, useRef, type MouseEvent } from 'react';
import { Eye, Flag, Map as MapIcon, X } from 'lucide-react';
import { MAP_HEIGHT, MAP_WIDTH, RESOURCE_META } from '../../config/constants';
import { FACTIONS } from '../../config/factions';
import { useGameStore } from '../../store/gameStore';
import type { StrategicOverlayMode } from '../../types/game';

const MAP_RES = 580;
const OVERLAY_MODES: Array<{ id: StrategicOverlayMode; label: string }> = [
  { id: 'none', label: 'Off' },
  { id: 'territory', label: 'Territory' },
  { id: 'supply', label: 'Supply' },
  { id: 'resources', label: 'Resources' },
];

export function TacticalMapModal() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);
  const bgUrlRef = useRef<string | null>(null);
  const lastPaintRef = useRef<number>(0);

  const showTacticalMap = useGameStore((s) => s.showTacticalMap);
  const entities = useGameStore((s) => s.minimapEntities);
  const territories = useGameStore((s) => s.territories);
  const pings = useGameStore((s) => s.minimapPings);
  const camera = useGameStore((s) => s.camera);
  const commanderPos = useGameStore((s) => s.commanderPos);
  const terrainUrl = useGameStore((s) => s.minimapTerrainUrl);
  const fogCanvas = useGameStore((s) => s.fogCanvas);
  const fogVersion = useGameStore((s) => s.minimapFogVersion);
  const playerTerritoryCount = useGameStore((s) => s.playerTerritoryCount);
  const strategicOverlay = useGameStore((s) => s.strategicOverlay);
  const elapsedSeconds = useGameStore((s) => s.elapsedSeconds);
  const supplyLinks = useGameStore((s) => s.supplyLinks);
  const raiderCamps = useGameStore((s) => s.raiderCamps);
  const convoys = useGameStore((s) => s.convoys);
  const sieges = useGameStore((s) => s.sieges);
  const reinforcements = useGameStore((s) => s.reinforcements);
  const intelReports = useGameStore((s) => s.intelReports);
  const commands = useGameStore((s) => s.commands);

  useEffect(() => {
    if (!terrainUrl || terrainUrl === bgUrlRef.current) return;
    bgUrlRef.current = terrainUrl;
    const img = new Image();
    img.src = terrainUrl;
    img.onload = () => {
      bgImageRef.current = img;
    };
  }, [terrainUrl]);

  useEffect(() => {
    if (!showTacticalMap) return;
    // Throttle Tactical Map repaints to ~5 Hz (200ms) so FPS stays smooth during Rainstorms!
    const now = performance.now();
    if (now - lastPaintRef.current < 190) return;
    lastPaintRef.current = now;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sx = MAP_RES / MAP_WIDTH;
    const sy = MAP_RES / MAP_HEIGHT;

    if (bgImageRef.current) {
      ctx.drawImage(bgImageRef.current, 0, 0, MAP_RES, MAP_RES);
    } else {
      ctx.fillStyle = '#241e18';
      ctx.fillRect(0, 0, MAP_RES, MAP_RES);
    }

    // Resource nodes (explored)
    for (const e of entities) {
      if (e.kind !== 'resource') continue;
      ctx.fillStyle = e.resourceType ? RESOURCE_META[e.resourceType].lightColor : '#facc15';
      ctx.globalAlpha = 0.72;
      ctx.fillRect(e.x * sx - 1.5, e.y * sy - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;

    // Buildings & Queens
    for (const e of entities) {
      if (e.kind !== 'building' || !e.factionId) continue;
      ctx.fillStyle = FACTIONS[e.factionId].palette.minimap;
      ctx.globalAlpha = e.exploredOnly ? 0.6 : 1;
      ctx.strokeStyle = '#11100d';
      ctx.lineWidth = 1.4;
      const sz = e.isHQ ? 14 : 7;
      ctx.fillRect(e.x * sx - sz / 2, e.y * sy - sz / 2, sz, sz);
      ctx.strokeRect(e.x * sx - sz / 2, e.y * sy - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;

    // Units
    for (const e of entities) {
      if (e.kind !== 'unit' || !e.factionId) continue;
      ctx.fillStyle = FACTIONS[e.factionId].palette.minimap;
      ctx.beginPath();
      ctx.arc(e.x * sx, e.y * sy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Live Fog of War layer (drawn smoothly via hardware bilinear)
    if (fogCanvas) {
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = 0.78;
      ctx.drawImage(fogCanvas, 0, 0, MAP_RES, MAP_RES);
      ctx.globalAlpha = 1;
    }

    // Supply links overlay (safe green, risky amber, cut red dashed)
    if (strategicOverlay === 'supply' || strategicOverlay === 'territory' || supplyLinks.length > 0) {
      for (const link of supplyLinks) {
        ctx.save();
        ctx.strokeStyle = link.status === 'safe' ? '#4ade80' : link.status === 'risky' ? '#facc15' : '#ef4444';
        ctx.lineWidth = link.status === 'cut' ? 2.4 : 1.6;
        if (link.status === 'cut') ctx.setLineDash([5, 4]);
        ctx.globalAlpha = strategicOverlay === 'supply' ? 0.92 : 0.45;
        ctx.beginPath();
        ctx.moveTo(link.fromX * sx, link.fromY * sy);
        ctx.lineTo(link.toX * sx, link.toY * sy);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Physical Supply Convoys (route line + moving cargo square!)
    for (const c of convoys) {
      const cx = c.x * sx;
      const cy = c.y * sy;
      const dx = c.destX * sx;
      const dy = c.destY * sy;
      const col = c.status === 'intercepted' ? '#ef4444' : c.routeStatus === 'risky' ? '#facc15' : '#38bdf8';
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(dx, dy);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.fillRect(cx - 4, cy - 4, 8, 8);
      ctx.strokeRect(cx - 4, cy - 4, 8, 8);
    }

    // Active Sieges (crimson pulsing ring)
    for (const s of sieges) {
      const tx = s.x * sx;
      const ty = s.y * sy;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(tx, ty, 13, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Active Reinforcements (cyan triangle beacon)
    for (const r of reinforcements) {
      const tx = r.targetX * sx;
      const ty = r.targetY * sy;
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(tx, ty, 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Raider Camps (red diamonds)
    for (const camp of raiderCamps) {
      const rx = camp.x * sx;
      const ry = camp.y * sy;
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#180505';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(rx, ry - 5.5);
      ctx.lineTo(rx + 5.5, ry);
      ctx.lineTo(rx, ry + 5.5);
      ctx.lineTo(rx - 5.5, ry);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Expiring Scout Intel pins
    for (const rep of intelReports) {
      const ix = rep.x * sx;
      const iy = rep.y * sy;
      ctx.strokeStyle = rep.threatLevel === 'high' ? '#f87171' : '#facc15';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(ix, iy, 6.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Dynamic Claimed Territory Outposts
    ctx.textAlign = 'center';
    for (const t of territories) {
      const tx = t.x * sx;
      const ty = t.y * sy;
      const col = t.ownerId ? FACTIONS[t.ownerId].palette.accent : '#e7e5e4';

      ctx.fillStyle = 'rgba(18, 14, 10, 0.75)';
      ctx.beginPath();
      ctx.arc(tx, ty, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = t.contested ? '#f87171' : t.supplyConnected ? col : '#ef4444';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(tx, ty, 8, 0, Math.PI * 2);
      ctx.stroke();

      // Flag diamond inside
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(tx, ty - 4.5);
      ctx.lineTo(tx + 4.5, ty);
      ctx.lineTo(tx, ty + 4.5);
      ctx.lineTo(tx - 4.5, ty);
      ctx.closePath();
      ctx.fill();

      ctx.font = 'bold 9.5px Inter, Segoe UI, sans-serif';
      const label = `${t.name}${t.supplyConnected ? '' : ' [CUT]'}`;
      const tw = ctx.measureText(label).width + 8;
      const ly = ty + 11;
      ctx.fillStyle = 'rgba(15, 12, 9, 0.82)';
      ctx.fillRect(tx - tw / 2, ly, tw, 13);
      ctx.fillStyle = t.ownerId === 'black_ants' ? '#bae6fd' : '#fef3c7';
      ctx.fillText(label, tx, ly + 9.5);
    }

    // Commander golden crown beacon
    if (commanderPos) {
      const cx = commanderPos.x * sx;
      const cy = commanderPos.y * sy;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Waypoint & Raid pings
    for (const p of pings) {
      const t = p.age / p.maxAge;
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x * sx, p.y * sy, 8 + t * 34, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Camera viewport box
    ctx.strokeStyle = 'rgba(255, 250, 232, 0.92)';
    ctx.lineWidth = 2;
    ctx.strokeRect(camera.x * sx, camera.y * sy, camera.width * sx, camera.height * sy);
  }, [showTacticalMap, entities, territories, pings, camera, commanderPos, fogCanvas, fogVersion, strategicOverlay, supplyLinks, raiderCamps, intelReports, convoys, sieges, reinforcements]);

  if (!showTacticalMap) return null;

  const toWorld = (evt: MouseEvent<HTMLCanvasElement>) => {
    const rect = evt.currentTarget.getBoundingClientRect();
    const px = Math.max(0, Math.min(rect.width, evt.clientX - rect.left));
    const py = Math.max(0, Math.min(rect.height, evt.clientY - rect.top));
    return {
      x: (px / rect.width) * MAP_WIDTH,
      y: (py / rect.height) * MAP_HEIGHT,
    };
  };

  const handleMouseDown = (evt: MouseEvent<HTMLCanvasElement>) => {
    evt.preventDefault();
    evt.stopPropagation();
    const world = toWorld(evt);
    if (evt.button === 2) {
      commands?.commandFromTacticalMap(world.x, world.y);
      return;
    }
    commands?.focusCameraOn(world.x, world.y);
    commands?.toggleTacticalMap();
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="hud-panel flex flex-col gap-2 rounded-2xl p-3 lg:p-4 max-h-[96vh]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#857253]/35 pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <MapIcon className="h-4 w-4 text-sky-300" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-amber-200">
              Tactical World Map — {MAP_WIDTH}×{MAP_HEIGHT} (M)
            </h3>
            <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-[10px] font-bold text-sky-200">
              <Flag className="h-3 w-3" /> {playerTerritoryCount} Outposts
            </span>
            <div className="flex items-center gap-0.5 rounded-md bg-black/45 border border-[#857253]/35 p-0.5">
              {OVERLAY_MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => commands?.setStrategicOverlay(m.id)}
                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold cursor-pointer ${
                    strategicOverlay === m.id
                      ? 'bg-amber-600/70 text-amber-100'
                      : 'text-[#cbbba0]/75 hover:text-amber-100'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={() => commands?.toggleTacticalMap()}
            className="hud-button flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col md:flex-row gap-3 items-start">
          <canvas
            ref={canvasRef}
            width={MAP_RES}
            height={MAP_RES}
            onMouseDown={handleMouseDown}
            className="block w-[min(74vw,68vh,540px)] h-[min(74vw,68vh,540px)] rounded-xl border border-[#857253]/55 cursor-crosshair mx-auto"
            title="Left-click: jump camera & close · Right-click: issue move / attack-move order"
          />

          <div className="hidden md:flex w-[190px] flex-col gap-2 max-h-[540px] overflow-y-auto text-[10px]">
            <div className="rounded-lg border border-[#857253]/35 bg-black/40 p-2">
              <div className="flex items-center gap-1 font-bold text-amber-200 uppercase tracking-wider text-[9px] mb-1">
                <Eye className="h-3 w-3 text-sky-300" /> Scout Intel ({intelReports.length})
              </div>
              {intelReports.length === 0 ? (
                <div className="text-[#cbbba0]/65 text-[9px]">No active sightings. Send Scouts to recon!</div>
              ) : (
                <div className="flex flex-col gap-1">
                  {intelReports.slice(0, 6).map((r) => (
                    <button
                      key={r.id}
                      onClick={() => {
                        commands?.focusCameraOn(r.x, r.y);
                        commands?.toggleTacticalMap();
                      }}
                      className="rounded border border-[#857253]/30 bg-black/45 p-1 text-left hover:border-amber-300 cursor-pointer"
                    >
                      <div className={`font-bold text-[9px] ${r.threatLevel === 'high' ? 'text-red-300' : 'text-amber-200'}`}>
                        {r.summary}
                      </div>
                      <div className="text-[8px] text-[#cbbba0]/70">
                        {Math.max(0, Math.ceil(r.staleAfterSeconds - (elapsedSeconds - r.timestamp)))}s left
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="rounded-lg border border-[#857253]/35 bg-black/40 p-2 text-[9px] text-[#cbbba0]/80 space-y-1">
              <div className="font-bold text-amber-200 uppercase tracking-wider">Legend</div>
              <div><span className="text-emerald-300">━━</span> Supply Safe</div>
              <div><span className="text-yellow-300">━━</span> Supply Risky</div>
              <div><span className="text-red-400">╌╌</span> Supply Cut</div>
              <div><span className="text-sky-300">■</span> Convoy ({convoys.length})</div>
              <div><span className="text-red-400">○</span> Active Siege ({sieges.length})</div>
              <div><span className="text-red-500">◆</span> Raider Camp ({raiderCamps.length})</div>
            </div>
            <div className="flex gap-1">
              <button
                onClick={() => commands?.saveGame('slot_1')}
                className="hud-button flex-1 rounded py-1 text-[9px] font-bold text-emerald-200 cursor-pointer"
              >
                Save
              </button>
              <button
                onClick={() => commands?.toggleSaveLoadModal()}
                className="hud-button flex-1 rounded py-1 text-[9px] font-bold text-sky-200 cursor-pointer"
              >
                Slots
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#d8ccb8]/85 px-1">
          <span>
            <strong className="text-amber-200">Left-Click:</strong> Jump Camera &amp; Close ·{' '}
            <strong className="text-sky-200">Right-Click:</strong> Dispatch Squad / Commander
          </span>
          <span className="flex items-center gap-2.5">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-sky-400" /> Black Ants</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-red-500" /> Fire Ants</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" /> Termites</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-purple-400" /> Spiders</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-yellow-300" /> Commander</span>
          </span>
        </div>
      </div>
    </div>
  );
}
