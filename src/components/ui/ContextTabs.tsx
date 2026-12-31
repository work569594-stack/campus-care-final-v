import { Link } from 'react-router-dom';

export interface ContextTabItem {
  id: string;
  label: string;
  to?: string;
  count?: number;
}

export function ContextTabs({
  tabs,
  activeId,
  onSelect,
  ariaLabel = 'Section navigation',
}: {
  tabs: ContextTabItem[];
  activeId: string;
  onSelect?: (id: string) => void;
  ariaLabel?: string;
}) {
  return (
    <div
      className="border-b border-white/[0.08] overflow-x-auto no-scrollbar"
      role="tablist"
      aria-label={ariaLabel}
    >
      <div className="flex items-center gap-1 min-w-max">
        {tabs.map((tab) => {
          const isActive = tab.id === activeId;
          const classes = `relative px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors flex items-center gap-2 ${
            isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
          }`;

          const inner = (
            <>
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && tab.count > 0 && (
                <span className="font-mono-tabular text-[11px] text-cyan-300">{tab.count}</span>
              )}
              {isActive && (
                <span className="absolute left-0 right-0 bottom-0 h-0.5 rounded-full bg-cyan-400" />
              )}
            </>
          );

          if (tab.to) {
            return (
              <Link key={tab.id} to={tab.to} role="tab" aria-selected={isActive} className={classes}>
                {inner}
              </Link>
            );
          }

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelect?.(tab.id)}
              className={classes}
            >
              {inner}
            </button>
          );
        })}
      </div>
    </div>
  );
}
