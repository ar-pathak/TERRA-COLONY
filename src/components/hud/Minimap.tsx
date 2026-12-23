import { useEffect, useRef, type MouseEvent } from 'react';
import { MAP_HEIGHT, MAP_WIDTH, RESOURCE_META } from '../../config/constants';
import { useGameStore } from '../../store/gameStore';

const MINIMAP_SIZE = 176;

export function Minimap() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);
  const bgUrlRef = useRef<string | null>(null);
  const isDraggingRef = useRef(false);

  const entities = useGameStore((s) => s.minimapEntities);
  const pings = useGameStore((s) => s.minimapPings);
  const camera = useGameStore((s) => s.camera);
  const terrainUrl = useGameStore((s) => s.minimapTerrainUrl);
  const commands = useGameStore((s) => s.commands);

  // Cache biome terrain background image once
  useEffect(() => {
    if (!terrainUrl || terrainUrl === bgUrlRef.current) return;
    bgUrlRef.current = terrainUrl;
    const img = new Image();
    img.src = terrainUrl;
    img.onload = () => {
      bgImageRef.current = img;
    };
  }, [terrainUrl]);

  // Repaint minimap canvas on throttled HUD updates
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sx = MINIMAP_SIZE / MAP_WIDTH;
    const sy = MINIMAP_SIZE / MAP_HEIGHT;

    // Background biome terrain
    if (bgImageRef.current) {
      ctx.drawImage(bgImageRef.current, 0, 0, MINIMAP_SIZE, MINIMAP_SIZE);
    } else {
      ctx.fillStyle = '#3f4c2f';
      ctx.fillRect(0, 0, MINIMAP_SIZE, MINIMAP_SIZE);
    }

    // Entities (resources -> buildings -> units for clean readability)
    for (const e of entities) {
      if (e.kind !== 'resource') continue;
      ctx.fillStyle = e.resourceType ? RESOURCE_META[e.resourceType].lightColor : '#facc15';
      ctx.globalAlpha = 0.78;
      ctx.fillRect(e.x * sx - 1.2, e.y * sy - 1.2, 2.4, 2.4);
    }
    ctx.globalAlpha = 1;

    for (const e of entities) {
      if (e.kind !== 'building') continue;
      const isPlayer = e.factionId === 'black_ants';
      ctx.fillStyle = isPlayer ? '#60a5fa' : '#f87171';
      ctx.strokeStyle = '#11100d';
      ctx.lineWidth = 1;
      const sz = e.isHQ ? 8 : 5;
      ctx.fillRect(e.x * sx - sz / 2, e.y * sy - sz / 2, sz, sz);
      ctx.strokeRect(e.x * sx - sz / 2, e.y * sy - sz / 2, sz, sz);
    }

    for (const e of entities) {
      if (e.kind !== 'unit') continue;
      const isPlayer = e.factionId === 'black_ants';
      ctx.fillStyle = isPlayer ? '#93c5fd' : '#fca5a5';
      ctx.beginPath();
      ctx.arc(e.x * sx, e.y * sy, 1.85, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pulsing raid/event pings
    for (const p of pings) {
      const t = p.age / p.maxAge;
      const r = 4 + t * 20;
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x * sx, p.y * sy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Camera viewport rectangle
    const vx = Math.max(0, camera.x * sx);
    const vy = Math.max(0, camera.y * sy);
    const vw = Math.min(MINIMAP_SIZE - vx, camera.width * sx);
    const vh = Math.min(MINIMAP_SIZE - vy, camera.height * sy);
    ctx.strokeStyle = 'rgba(255, 250, 232, 0.92)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(vx, vy, Math.max(6, vw), Math.max(6, vh));
  }, [entities, pings, camera]);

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
      commands?.commandFromMinimap(world.x, world.y);
      return;
    }
    isDraggingRef.current = true;
    commands?.focusCameraOn(world.x, world.y);
  };

  const handleMouseMove = (evt: MouseEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    const world = toWorld(evt);
    commands?.focusCameraOn(world.x, world.y);
  };

  const stopDrag = () => {
    isDraggingRef.current = false;
  };

  return (
    <div
      className="hud-panel pointer-events-auto flex flex-col gap-1.5 rounded-xl p-2"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="flex items-center justify-between px-1 text-[9px] font-semibold uppercase tracking-wider text-[#d8ccb8]/75">
        <span>Colony Map</span>
        <span className="flex items-center gap-2">
          <span className="flex items-center gap-1">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-sky-400" />
            Soil
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-red-400" />
            Wood
          </span>
        </span>
      </div>
      <canvas
        ref={canvasRef}
        width={MINIMAP_SIZE}
        height={MINIMAP_SIZE}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={stopDrag}
        onMouseLeave={stopDrag}
        className="block rounded-lg border border-[#857253]/45 cursor-crosshair"
        style={{ width: MINIMAP_SIZE, height: MINIMAP_SIZE }}
        title="Left-click/drag: jump camera · Right-click: command selected units"
      />
    </div>
  );
}
