import { useEffect, useRef, type MouseEvent } from 'react';
import { Maximize2 } from 'lucide-react';
import { MAP_HEIGHT, MAP_WIDTH, RADAR_VIEW_SPAN, RESOURCE_META } from '../../config/constants';
import { FACTIONS } from '../../config/factions';
import { useGameStore } from '../../store/gameStore';

const INTERNAL_SIZE = 172;

/**
 * Corner Local Radar zoomed around the active camera/Commander (~2400x2400 window)
 * with live Fog slice, Territory Flag diamonds, and quick button to open Full Tactical Map (M).
 */
export function Minimap() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);
  const bgUrlRef = useRef<string | null>(null);
  const isDraggingRef = useRef(false);

  const entities = useGameStore((s) => s.minimapEntities);
  const territories = useGameStore((s) => s.territories);
  const pings = useGameStore((s) => s.minimapPings);
  const camera = useGameStore((s) => s.camera);
  const commanderPos = useGameStore((s) => s.commanderPos);
  const terrainUrl = useGameStore((s) => s.minimapTerrainUrl);
  const fogVersion = useGameStore((s) => s.minimapFogVersion);
  const fogCanvas = useGameStore((s) => s.fogCanvas);
  const attackMoveMode = useGameStore((s) => s.attackMoveMode);
  const commands = useGameStore((s) => s.commands);

  const getRadarWindow = () => {
    const cx = camera.x + camera.width / 2;
    const cy = camera.y + camera.height / 2;
    const half = RADAR_VIEW_SPAN / 2;
    const rx = Math.max(0, Math.min(MAP_WIDTH - RADAR_VIEW_SPAN, cx - half));
    const ry = Math.max(0, Math.min(MAP_HEIGHT - RADAR_VIEW_SPAN, cy - half));
    return { x: rx, y: ry, size: RADAR_VIEW_SPAN };
  };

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
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rw = getRadarWindow();
    const scale = INTERNAL_SIZE / rw.size;

    // 1. Sliced base biome terrain
    if (bgImageRef.current) {
      const srcW = bgImageRef.current.width;
      const srcH = bgImageRef.current.height;
      ctx.drawImage(
        bgImageRef.current,
        (rw.x / MAP_WIDTH) * srcW,
        (rw.y / MAP_HEIGHT) * srcH,
        (rw.size / MAP_WIDTH) * srcW,
        (rw.size / MAP_HEIGHT) * srcH,
        0,
        0,
        INTERNAL_SIZE,
        INTERNAL_SIZE,
      );
    } else {
      ctx.fillStyle = '#2b241d';
      ctx.fillRect(0, 0, INTERNAL_SIZE, INTERNAL_SIZE);
    }

    // 2. Resource dots
    for (const e of entities) {
      if (e.kind !== 'resource') continue;
      const lx = (e.x - rw.x) * scale;
      const ly = (e.y - rw.y) * scale;
      if (lx < -4 || ly < -4 || lx > INTERNAL_SIZE + 4 || ly > INTERNAL_SIZE + 4) continue;
      ctx.fillStyle = e.resourceType ? RESOURCE_META[e.resourceType].lightColor : '#facc15';
      ctx.globalAlpha = 0.8;
      ctx.fillRect(lx - 1.3, ly - 1.3, 2.6, 2.6);
    }
    ctx.globalAlpha = 1;

    // 3. Buildings
    for (const e of entities) {
      if (e.kind !== 'building' || !e.factionId) continue;
      const lx = (e.x - rw.x) * scale;
      const ly = (e.y - rw.y) * scale;
      if (lx < -10 || ly < -10 || lx > INTERNAL_SIZE + 10 || ly > INTERNAL_SIZE + 10) continue;
      ctx.fillStyle = FACTIONS[e.factionId].palette.minimap;
      ctx.globalAlpha = e.exploredOnly ? 0.6 : 1;
      ctx.strokeStyle = '#11100d';
      ctx.lineWidth = 1;
      const sz = e.isHQ ? 9 : 5.5;
      ctx.fillRect(lx - sz / 2, ly - sz / 2, sz, sz);
      ctx.strokeRect(lx - sz / 2, ly - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;

    // 4. Units
    for (const e of entities) {
      if (e.kind !== 'unit' || !e.factionId) continue;
      const lx = (e.x - rw.x) * scale;
      const ly = (e.y - rw.y) * scale;
      if (lx < -4 || ly < -4 || lx > INTERNAL_SIZE + 4 || ly > INTERNAL_SIZE + 4) continue;
      ctx.fillStyle = FACTIONS[e.factionId].palette.minimap;
      ctx.beginPath();
      ctx.arc(lx, ly, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Sliced Fog of War shroud
    if (fogCanvas) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(
        fogCanvas,
        (rw.x / MAP_WIDTH) * fogCanvas.width,
        (rw.y / MAP_HEIGHT) * fogCanvas.height,
        (rw.size / MAP_WIDTH) * fogCanvas.width,
        (rw.size / MAP_HEIGHT) * fogCanvas.height,
        0,
        0,
        INTERNAL_SIZE,
        INTERNAL_SIZE,
      );
    }

    // 6. Territory Flag diamonds inside radar
    for (const t of territories) {
      const lx = (t.x - rw.x) * scale;
      const ly = (t.y - rw.y) * scale;
      if (lx < -8 || ly < -8 || lx > INTERNAL_SIZE + 8 || ly > INTERNAL_SIZE + 8) continue;
      ctx.fillStyle = t.ownerId ? FACTIONS[t.ownerId].palette.accent : '#e7e5e4';
      ctx.strokeStyle = '#11100d';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(lx, ly - 4.5);
      ctx.lineTo(lx + 4.5, ly);
      ctx.lineTo(lx, ly + 4.5);
      ctx.lineTo(lx - 4.5, ly);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 7. Commander golden dot
    if (commanderPos) {
      const lx = (commanderPos.x - rw.x) * scale;
      const ly = (commanderPos.y - rw.y) * scale;
      if (lx >= 0 && ly >= 0 && lx <= INTERNAL_SIZE && ly <= INTERNAL_SIZE) {
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#1c1508';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(lx, ly, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 8. Raid / Alert pings
    for (const p of pings) {
      const lx = (p.x - rw.x) * scale;
      const ly = (p.y - rw.y) * scale;
      const t = p.age / p.maxAge;
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx, ly, 5 + t * 22, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 9. Camera viewport box
    ctx.strokeStyle = 'rgba(255, 250, 232, 0.92)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      (camera.x - rw.x) * scale,
      (camera.y - rw.y) * scale,
      camera.width * scale,
      camera.height * scale,
    );
  });

  const toWorld = (evt: MouseEvent<HTMLCanvasElement>) => {
    const rw = getRadarWindow();
    const rect = evt.currentTarget.getBoundingClientRect();
    const px = Math.max(0, Math.min(rect.width, evt.clientX - rect.left));
    const py = Math.max(0, Math.min(rect.height, evt.clientY - rect.top));
    return {
      x: rw.x + (px / rect.width) * rw.size,
      y: rw.y + (py / rect.height) * rw.size,
    };
  };

  const handleMouseDown = (evt: MouseEvent<HTMLCanvasElement>) => {
    evt.preventDefault();
    evt.stopPropagation();
    const world = toWorld(evt);
    if (evt.button === 2 || (evt.button === 0 && attackMoveMode)) {
      commands?.commandFromMinimap(world.x, world.y);
      return;
    }
    isDraggingRef.current = true;
    commands?.focusCameraOn(world.x, world.y);
  };

  const handleMouseMove = (evt: MouseEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    commands?.focusCameraOn(toWorld(evt).x, toWorld(evt).y);
  };

  // Touch fogVersion dependency cleanly so radar repaints on Fog changes
  void fogVersion;

  return (
    <div
      className="hud-panel pointer-events-auto flex flex-col gap-1 rounded-xl p-1.5 lg:p-2"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="flex items-center justify-between px-0.5 text-[8px] lg:text-[9px] font-semibold uppercase tracking-wider text-[#d8ccb8]/80">
        <span>Radar</span>
        <button
          onClick={() => commands?.toggleTacticalMap()}
          title="Open Full-Screen Tactical World Map (M)"
          className="hud-button flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[8px] font-bold text-sky-200 cursor-pointer"
        >
          <Maximize2 className="h-2.5 w-2.5" />
          <span>Map (M)</span>
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={INTERNAL_SIZE}
        height={INTERNAL_SIZE}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={() => {
          isDraggingRef.current = false;
        }}
        onMouseLeave={() => {
          isDraggingRef.current = false;
        }}
        className="block h-[112px] w-[112px] lg:h-[168px] lg:w-[168px] rounded-lg border border-[#857253]/45 cursor-crosshair"
        title="Local Radar · Left-click: pan · Right-click: command · M: Full World Map"
      />
    </div>
  );
}
