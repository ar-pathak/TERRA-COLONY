import { AlertTriangle, Bell, Info, ScrollText, ShieldAlert, Trash2, X } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';

function fmt(sec: number): string {
  const s = Math.floor(Math.max(0, sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function NotificationDrawer() {
  const show = useGameStore((s) => s.showNotifications);
  const notifications = useGameStore((s) => s.notifications);
  const commands = useGameStore((s) => s.commands);

  if (!show) return null;

  return (
    <div className="pointer-events-auto fixed right-2 top-14 z-40 w-[280px] max-h-[340px] hud-panel flex flex-col rounded-xl p-2.5 text-[10px] shadow-2xl">
      <div className="flex items-center justify-between border-b border-[#857253]/35 pb-1.5 mb-1.5">
        <span className="flex items-center gap-1 font-bold uppercase tracking-wider text-amber-200">
          <Bell className="h-3 w-3 text-amber-300" /> Event Log ({notifications.length})
        </span>
        <div className="flex items-center gap-1">
          {notifications.length > 0 && (
            <button
              onClick={() => commands?.clearNotifications()}
              title="Clear notifications"
              className="text-[#cbbba0]/70 hover:text-red-300 cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
          <button
            onClick={() => commands?.toggleNotifications()}
            className="text-[#cbbba0]/70 hover:text-amber-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="overflow-y-auto space-y-1 pr-0.5">
        {notifications.length === 0 ? (
          <div className="text-[#cbbba0]/60 py-2">No events recorded yet.</div>
        ) : (
          notifications.map((n) => {
            const Icon =
              n.severity === 'danger'
                ? ShieldAlert
                : n.severity === 'warning'
                  ? AlertTriangle
                  : n.severity === 'story'
                    ? ScrollText
                    : Info;
            const color =
              n.severity === 'danger'
                ? 'text-red-300 border-red-400/35 bg-red-950/25'
                : n.severity === 'warning'
                  ? 'text-amber-200 border-amber-400/35 bg-amber-950/20'
                  : n.severity === 'story'
                    ? 'text-purple-200 border-purple-400/35 bg-purple-950/20'
                    : 'text-sky-200 border-sky-400/30 bg-black/35';
            return (
              <button
                key={n.id}
                onClick={() => {
                  if (n.x !== undefined && n.y !== undefined) commands?.focusCameraOn(n.x, n.y);
                }}
                className={`w-full rounded-lg border px-2 py-1 text-left ${color} ${n.x !== undefined ? 'cursor-pointer hover:brightness-110' : 'cursor-default'}`}
              >
                <div className="flex items-start gap-1.5">
                  <Icon className="h-3 w-3 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="leading-snug">{n.text}</div>
                    <div className="text-[8px] opacity-65 font-mono mt-0.5">{fmt(n.timestamp)}</div>
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
