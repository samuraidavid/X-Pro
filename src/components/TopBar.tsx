import { Download } from 'lucide-react';

export type WorkspaceTab = 'simulator' | 'code' | 'guide';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onDownloadZip: () => void;
  downloading: boolean;
}

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'simulator', label: 'Simulator' },
  { id: 'code', label: 'Project Code' },
  { id: 'guide', label: 'Build Guide' },
];

export function TopBar({ activeTab, onSelectTab, onDownloadZip, downloading }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#233044] bg-[#0A0E14]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-8 sm:px-6">
        <button
          type="button"
          onClick={() => onSelectTab('simulator')}
          className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded sm:text-lg"
        >
          X Pro
        </button>

        <nav aria-label="Primary" className="flex items-center gap-3 sm:gap-7">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            const mobileLabel =
              item.id === 'code' ? 'Code' : item.id === 'guide' ? 'Guide' : 'Simulator';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
                className={`relative py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded sm:text-sm ${
                  active ? 'text-sky-400' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <span className="hidden sm:inline">{item.label}</span>
                <span className="sm:hidden">{mobileLabel}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-sky-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onDownloadZip}
          disabled={downloading}
          aria-label="Download Android project ZIP"
          className="inline-flex items-center gap-2 rounded-lg bg-sky-400 px-2.5 py-2 text-xs font-semibold text-[#061523] whitespace-nowrap shrink-0 transition-colors hover:bg-sky-300 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0E14] sm:px-4 sm:text-sm"
        >
          <Download className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">{downloading ? 'Packing…' : 'Download ZIP'}</span>
        </button>
      </div>
    </header>
  );
}
