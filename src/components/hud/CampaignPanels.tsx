import { BookOpen, Compass, ScrollText, Sparkles, X } from 'lucide-react';
import { CAMPAIGN_CHAPTERS } from '../../config/storyData';
import { useGameStore } from '../../store/gameStore';

export function CampaignTracker() {
  const campaign = useGameStore((s) => s.campaign);
  const commands = useGameStore((s) => s.commands);

  return (
    <button
      onClick={() => commands?.toggleLoreModal()}
      className="hud-panel pointer-events-auto mt-1 flex w-[190px] lg:w-[225px] flex-col items-start rounded-xl px-2.5 py-1.5 text-left hover:border-amber-300/65 cursor-pointer transition-colors"
      title="Open Campaign Chronicle & Discovered Lore"
    >
      <div className="flex w-full items-center justify-between gap-1 text-[9px] font-bold uppercase tracking-wider text-purple-200">
        <span className="flex items-center gap-1 truncate">
          <BookOpen className="h-2.5 w-2.5 text-purple-300 shrink-0" />
          <span className="truncate">{campaign.chapterTitle}</span>
        </span>
        <span className="text-[8px] font-mono text-amber-200 shrink-0">
          {campaign.discoveredRelicCount}/{campaign.totalRelics}
        </span>
      </div>
      <div className="mt-0.5 text-[9px] text-[#e6dac6]/85 line-clamp-2 leading-tight">
        {campaign.objectiveLabel}{' '}
        {campaign.gameMode === 'campaign' && (
          <span className="font-mono text-emerald-300">
            ({campaign.objectiveProgress}/{campaign.objectiveTarget})
          </span>
        )}
      </div>
    </button>
  );
}

export function StrategicChoiceModal() {
  const choice = useGameStore((s) => s.campaign.pendingChoice);
  const commands = useGameStore((s) => s.commands);

  if (!choice) return null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-[55] flex items-center justify-center bg-black/80 p-3">
      <div className="hud-panel w-full max-w-lg rounded-2xl p-5 text-xs space-y-3">
        <div className="flex items-center gap-2 text-amber-200">
          <Sparkles className="h-5 w-5 text-amber-300" />
          <div>
            <div className="text-[9px] uppercase tracking-widest text-purple-300 font-bold">Strategic Decision</div>
            <h3 className="text-base font-black">{choice.title}</h3>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-[#e6dac6]/90">{choice.prompt}</p>
        <div className="space-y-2">
          {choice.options.map((opt) => (
            <button
              key={opt.id}
              onClick={() => commands?.makeCampaignChoice(choice.id, opt.id)}
              className="hud-button w-full rounded-xl p-3 text-left cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-amber-100">{opt.label}</span>
                <span className="rounded bg-black/45 px-1.5 py-0.5 text-[9px] font-bold uppercase text-purple-200">
                  {opt.alignment}
                </span>
              </div>
              <div className="mt-0.5 text-[10px] text-[#cbbba0]/85">{opt.summary}</div>
              <div className="mt-1 text-[10px] font-semibold text-emerald-300">{opt.effectText}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function LoreDiscoveryToast() {
  const popup = useGameStore((s) => s.campaign.latestLorePopup);
  const commands = useGameStore((s) => s.commands);

  if (!popup) return null;

  return (
    <div className="pointer-events-auto fixed bottom-28 right-3 z-40 w-[265px] hud-panel rounded-xl p-3 text-xs border-purple-400/60 shadow-xl">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[9px] font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1">
            <ScrollText className="h-3 w-3" /> Lore Relic Found
          </div>
          <div className="font-bold text-amber-100">{popup.title}</div>
          <div className="text-[9px] text-[#cbbba0]/70">{popup.subtitle} · {popup.biomeLabel}</div>
        </div>
        <button onClick={() => commands?.dismissLorePopup()} className="text-[#cbbba0]/70 hover:text-amber-100 cursor-pointer">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <p className="mt-1.5 text-[10px] leading-snug text-[#e6dac6]/88">{popup.body}</p>
    </div>
  );
}

export function LoreArchiveModal() {
  const show = useGameStore((s) => s.showLoreModal);
  const campaign = useGameStore((s) => s.campaign);
  const commands = useGameStore((s) => s.commands);

  if (!show) return null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-3">
      <div className="hud-panel flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl p-4 lg:p-5 text-xs">
        <div className="flex items-center justify-between border-b border-[#857253]/35 pb-2">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-purple-300" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-amber-200">
              The Myrmid Chronicle — Story &amp; Lore ({campaign.discoveredRelicCount}/{campaign.totalRelics})
            </h3>
          </div>
          <button
            onClick={() => commands?.toggleLoreModal()}
            className="hud-button flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 overflow-y-auto space-y-3 pr-1">
          <div className="rounded-xl border border-amber-400/35 bg-black/40 p-3">
            <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">{campaign.chapterTitle}</div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#e6dac6]/90">{campaign.chapterNarrative}</p>
            <div className="mt-1.5 text-[10px] font-semibold text-emerald-300">
              Objective: {campaign.objectiveLabel} ({campaign.objectiveProgress}/{campaign.objectiveTarget})
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-purple-200 mb-1.5">First Brood Lore Relics</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {campaign.relics.map((rel) => (
                <div
                  key={rel.id}
                  className={`rounded-xl border p-2.5 ${
                    rel.discovered
                      ? 'border-purple-400/45 bg-purple-950/25'
                      : 'border-[#857253]/25 bg-black/30 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-amber-100">{rel.discovered ? rel.title : 'Undiscovered Relic'}</span>
                    <span className="text-[8px] uppercase text-purple-200">{rel.biomeLabel}</span>
                  </div>
                  {rel.discovered ? (
                    <p className="mt-1 text-[10px] leading-snug text-[#e6dac6]/85">{rel.body}</p>
                  ) : (
                    <div className="mt-1 flex items-center gap-1 text-[9px] text-[#cbbba0]/65">
                      <Compass className="h-3 w-3" /> Send scouts into {rel.biomeLabel}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#cbbba0]/80 mb-1">Campaign Chapters</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {CAMPAIGN_CHAPTERS.map((ch) => (
                <div
                  key={ch.id}
                  className={`rounded-lg border px-2 py-1 text-[10px] ${
                    ch.index < campaign.chapterIndex
                      ? 'border-emerald-400/40 bg-emerald-950/25 text-emerald-200'
                      : ch.index === campaign.chapterIndex
                        ? 'border-amber-400/50 bg-amber-950/30 text-amber-100 font-semibold'
                        : 'border-[#857253]/25 bg-black/25 text-[#cbbba0]/65'
                  }`}
                >
                  {ch.title}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
