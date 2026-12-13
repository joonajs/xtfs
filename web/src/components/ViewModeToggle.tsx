import { LayoutGrid, List } from 'lucide-react';

export type ViewMode = 'rows' | 'grid';

export function ViewModeToggle({
  value,
  onChange,
  compact = false,
  className = '',
}: {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label="File layout view"
      className={`inline-flex items-center gap-0.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-panel)] p-0.5 backdrop-blur-md ${className}`}
    >
      <button
        type="button"
        onClick={() => onChange('rows')}
        aria-pressed={value === 'rows'}
        title="List view"
        aria-label="List view"
        className={`inline-flex items-center justify-center gap-1.5 rounded-[3px] text-xs font-medium transition cursor-pointer ${
          compact ? 'h-[34px] w-[34px]' : 'h-7 px-2.5'
        } ${
          value === 'rows'
            ? 'bg-[var(--surface-2)] text-[var(--text)] shadow-xs'
            : 'text-[var(--text-muted)] hover:text-[var(--text)]'
        }`}
      >
        <List
          className={`h-3.5 w-3.5 ${value === 'rows' ? 'text-[var(--accent)]' : ''}`}
        />
        {!compact && <span>Rows</span>}
      </button>

      <button
        type="button"
        onClick={() => onChange('grid')}
        aria-pressed={value === 'grid'}
        title="Grid view"
        aria-label="Grid view"
        className={`inline-flex items-center justify-center gap-1.5 rounded-[3px] text-xs font-medium transition cursor-pointer ${
          compact ? 'h-[34px] w-[34px]' : 'h-7 px-2.5'
        } ${
          value === 'grid'
            ? 'bg-[var(--surface-2)] text-[var(--text)] shadow-xs'
            : 'text-[var(--text-muted)] hover:text-[var(--text)]'
        }`}
      >
        <LayoutGrid
          className={`h-3.5 w-3.5 ${value === 'grid' ? 'text-[var(--accent)]' : ''}`}
        />
        {!compact && <span>Grid</span>}
      </button>
    </div>
  );
}
