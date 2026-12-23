import { useEffect, useRef, type MouseEvent } from 'react';
import { Flag, Map as MapIcon, X } from 'lucide-react';
import { MAP_HEIGHT, MAP_WIDTH, RESOURCE_META } from '../../config/constants';
import { FACTIONS } from '../../config/factions';
import { useGameStore } from '../../store/gameStore';

const MAP_RES = 580;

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

    // All 8 Named Strategic Territory Outposts (always shown as strategic landmarks!)
    ctx.textAlign = 'center';
    for (const t of territories) {
      const tx = t.x * sx;
      const ty = t.y * sy;
      const col = t.ownerId ? FACTIONS[t.ownerId].palette.accent : '#e7e5e4';

      ctx.fillStyle = 'rgba(18, 14, 10, 0.75)';
      ctx.beginPath();
      ctx.arc(tx, ty, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = t.contested ? '#f87171' : col;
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

      // Readable pill label (stagger center Sunlit Ridge above icon so middle row never overlaps!)
      ctx.font = 'bold 10px Inter, Segoe UI, sans-serif';
      const label = `${t.name} (${t.bonusLabel})`;
      const tw = ctx.measureText(label).width + 8;
      const labelAbove = t.name === 'Sunlit Ridge';
      const ly = labelAbove ? ty - 25 : ty + 11;
      ctx.fillStyle = 'rgba(15, 12, 9, 0.82)';
      ctx.fillRect(tx - tw / 2, ly, tw, 14);
      ctx.fillStyle = t.ownerId === 'black_ants' ? '#bae6fd' : '#fef3c7';
      ctx.fillText(label, tx, ly + 10.5);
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
  }, [showTacticalMap, entities, territories, pings, camera, commanderPos, fogCanvas, fogVersion]);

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
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="hud-panel flex flex-col gap-2 rounded-2xl p-3 lg:p-4 max-h-[96vh]">
        <div className="flex items-center justify-between gap-4 border-b border-[#857253]/35 pb-2">
          <div className="flex items-center gap-2">
            <MapIcon className="h-4 w-4 text-sky-300" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-amber-200">
              Tactical World Map — 6400×6400 (M)
            </h3>
            <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-[10px] font-bold text-sky-200">
              <Flag className="h-3 w-3" /> {playerTerritoryCount}/{territories.length} Owned
            </span>
          </div>
          <button
            onClick={() => commands?.toggleTacticalMap()}
            className="hud-button flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <canvas
          ref={canvasRef}
          width={MAP_RES}
          height={MAP_RES}
          onMouseDown={handleMouseDown}
          className="block w-[min(78vw,74vh,580px)] h-[min(78vw,74vh,580px)] rounded-xl border border-[#857253]/55 cursor-crosshair mx-auto"
          title="Left-click: jump camera & close · Right-click: issue move / attack-move order"
        />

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
