import { Eye, Music, Volume2, VolumeX, Waves, X } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';

export function SettingsModal() {
  const show = useGameStore((s) => s.showSettingsModal);
  const settings = useGameStore((s) => s.settings);
  const commands = useGameStore((s) => s.commands);

  if (!show) return null;

  const sliders: Array<{
    key: 'masterVolume' | 'musicVolume' | 'ambientVolume' | 'sfxVolume';
    label: string;
    icon: typeof Volume2;
  }> = [
    { key: 'masterVolume', label: 'Master Volume', icon: Volume2 },
    { key: 'musicVolume', label: 'Music Pad', icon: Music },
    { key: 'ambientVolume', label: 'Biome & Weather Ambience', icon: Waves },
    { key: 'sfxVolume', label: 'Effects (SFX)', icon: Volume2 },
  ];

  return (
    <div className="pointer-events-auto fixed inset-0 z-[60] flex items-center justify-center bg-black/78 p-3">
      <div className="hud-panel w-full max-w-md rounded-2xl p-4 lg:p-5 text-xs space-y-3">
        <div className="flex items-center justify-between border-b border-[#857253]/35 pb-2">
          <h3 className="text-sm font-bold uppercase tracking-wider text-amber-200">Settings &amp; Accessibility</h3>
          <button
            onClick={() => commands?.toggleSettingsModal()}
            className="hud-button flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          {sliders.map((s) => {
            const Icon = s.icon;
            const val = Math.round(settings[s.key] * 100);
            return (
              <label key={s.key} className="block space-y-1">
                <div className="flex items-center justify-between text-[11px] text-[#e6dac6]">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <Icon className="h-3.5 w-3.5 text-amber-300" />
                    {s.label}
                  </span>
                  <span className="font-mono text-amber-200">{val}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={val}
                  onChange={(e) => commands?.updateSettings({ [s.key]: Number(e.target.value) / 100 })}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </label>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#857253]/30">
          <button
            onClick={() => commands?.updateSettings({ muted: !settings.muted })}
            className={`hud-button flex items-center justify-center gap-1.5 rounded-lg py-2 font-bold cursor-pointer ${
              settings.muted ? '!border-red-400/70 text-red-200' : 'text-emerald-200'
            }`}
          >
            {settings.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            {settings.muted ? 'Muted' : 'Audio On'}
          </button>

          <button
            onClick={() => commands?.updateSettings({ reducedMotion: !settings.reducedMotion })}
            className={`hud-button flex items-center justify-center gap-1.5 rounded-lg py-2 font-bold cursor-pointer ${
              settings.reducedMotion ? '!border-sky-400 text-sky-200' : 'text-[#e6dac6]'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            {settings.reducedMotion ? 'Reduced Motion' : 'Full Motion'}
          </button>
        </div>

        <button
          onClick={() => commands?.toggleSettingsModal()}
          className="hud-button w-full rounded-xl py-2 font-bold text-amber-100 cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
}
