import { useEffect, useRef, type MouseEvent } from 'react';
import { MAP_HEIGHT, MAP_WIDTH, RESOURCE_META } from '../../config/constants';
import { FACTIONS } from '../../config/factions';
import { useGameStore } from '../../store/gameStore';

const INTERNAL_SIZE = 172;

export function Minimap() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);
  const bgUrlRef = useRef<string | null>(null);
  const isDraggingRef = useRef(false);

  const entities = useGameStore((s) => s.minimapEntities);
  const pings = useGameStore((s) => s.minimapPings);
  const camera = useGameStore((s) => s.camera);
  const terrainUrl = useGameStore((s) => s.minimapTerrainUrl);
  const fogVersion = useGameStore((s) => s.minimapFogVersion);
  const fogCanvas = useGameStore((s) => s.fogCanvas);
  const attackMoveMode = useGameStore((s) => s.attackMoveMode);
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
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sx = INTERNAL_SIZE / MAP_WIDTH;
    const sy = INTERNAL_SIZE / MAP_HEIGHT;

    // 1. Base biome terrain
    if (bgImageRef.current) {
      ctx.drawImage(bgImageRef.current, 0, 0, INTERNAL_SIZE, INTERNAL_SIZE);
    } else {
      ctx.fillStyle = '#2b241d';
      ctx.fillRect(0, 0, INTERNAL_SIZE, INTERNAL_SIZE);
    }

    // 2. Fog-filtered resource dots (explored only)
    for (const e of entities) {
      if (e.kind !== 'resource') continue;
      ctx.fillStyle = e.resourceType ? RESOURCE_META[e.resourceType].lightColor : '#facc15';
      ctx.globalAlpha = 0.8;
      ctx.fillRect(e.x * sx - 1.2, e.y * sy - 1.2, 2.4, 2.4);
    }
    ctx.globalAlpha = 1;

    // 3. Buildings (explored memory or visible)
    for (const e of entities) {
      if (e.kind !== 'building' || !e.factionId) continue;
      ctx.fillStyle = FACTIONS[e.factionId].palette.minimap;
      ctx.globalAlpha = e.exploredOnly ? 0.6 : 1;
      ctx.strokeStyle = '#11100d';
      ctx.lineWidth = 1;
      const sz = e.isHQ ? 8 : 5;
      ctx.fillRect(e.x * sx - sz / 2, e.y * sy - sz / 2, sz, sz);
      ctx.strokeRect(e.x * sx - sz / 2, e.y * sy - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;

    // 4. Units (visible only — enemies hidden in fog!)
    for (const e of entities) {
      if (e.kind !== 'unit' || !e.factionId) continue;
      ctx.fillStyle = FACTIONS[e.factionId].palette.minimap;
      ctx.beginPath();
      ctx.arc(e.x * sx, e.y * sy, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Live 3-State Fog of War shroud synced from simulation
    if (fogCanvas) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(fogCanvas, 0, 0, INTERNAL_SIZE, INTERNAL_SIZE);
    }

    // 6. Pulsing raid / queen-fall pings (drawn above shroud so alerts always read clearly)
    for (const p of pings) {
      const t = p.age / p.maxAge;
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x * sx, p.y * sy, 4 + t * 20, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 7. Camera viewport rectangle
    const vx = Math.max(0, camera.x * sx);
    const vy = Math.max(0, camera.y * sy);
    const vw = Math.min(INTERNAL_SIZE - vx, camera.width * sx);
    const vh = Math.min(INTERNAL_SIZE - vy, camera.height * sy);
    ctx.strokeStyle = 'rgba(255, 250, 232, 0.92)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(vx, vy, Math.max(6, vw), Math.max(6, vh));
  }, [entities, pings, camera, fogCanvas, fogVersion]);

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

  return (
    <div
      className="hud-panel pointer-events-auto flex flex-col gap-1 rounded-xl p-1.5 lg:p-2"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="flex items-center justify-between px-0.5 text-[8px] lg:text-[9px] font-semibold uppercase tracking-wider text-[#d8ccb8]/75">
        <span>Map</span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-sky-400" title="Black Ants (SW)" />
          <span className="h-1.5 w-1.5 rounded-full bg-red-500" title="Fire Ants (NW)" />
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" title="Termites (NE)" />
          <span className="h-1.5 w-1.5 rounded-full bg-purple-400" title="Spiders (SE)" />
        </span>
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
        className="block h-[116px] w-[116px] lg:h-[172px] lg:w-[172px] rounded-lg border border-[#857253]/45 cursor-crosshair"
        title="Left-click/drag: jump camera · Right-click: command selected units"
      />
    </div>
  );
}
