import { useMemo } from 'react';
import { useLanguage } from '../contexts/LanguageContext';

export type GalleryPageSize = 6 | 12 | 24 | 50 | 'all';

export const GALLERY_PAGE_SIZE_OPTIONS: ReadonlyArray<6 | 12 | 24 | 50> = [6, 12, 24, 50];

interface PageSizeSelectProps {
  id: string;
  value: GalleryPageSize;
  onChange: (next: GalleryPageSize) => void;
  itemLabel: string;
}

export function PageSizeSelect({ id, value, onChange, itemLabel }: PageSizeSelectProps) {
  const { t } = useLanguage();

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted sm:text-sm">
      <label htmlFor={id}>{t('forms.showLabel')}</label>
      <select
        id={id}
        value={String(value)}
        onChange={(e) => {
          const raw = e.target.value;
          onChange(raw === 'all' ? 'all' : (Number(raw) as 6 | 12 | 24 | 50));
        }}
        className="min-h-[36px] rounded-md border border-line-strong bg-canvas px-2.5 py-1 font-mono text-xs tabular-nums text-ink sm:text-sm"
      >
        {GALLERY_PAGE_SIZE_OPTIONS.map((size) => (
          <option key={size} value={String(size)}>
            {size}
          </option>
        ))}
        <option value="all">{t('forms.showAll')}</option>
      </select>
      <span>{itemLabel}</span>
    </div>
  );
}

interface PaginationBarProps {
  currentPage: number;
  totalPages: number;
  showingFrom: number;
  showingTo: number;
  filteredTotal: number;
  unfilteredTotal: number;
  showingLabel: string;
  filteredFromLabel?: string;
  navAriaLabel: string;
  pageSize: GalleryPageSize;
  onPageChange: (page: number) => void;
  onShowAll?: () => void;
}

export function PaginationBar({
  currentPage,
  totalPages,
  showingFrom,
  showingTo,
  filteredTotal,
  unfilteredTotal,
  showingLabel,
  filteredFromLabel,
  navAriaLabel,
  pageSize,
  onPageChange,
  onShowAll,
}: PaginationBarProps) {
  const { t } = useLanguage();

  const pageNumbers = useMemo(() => {
    const pages: Array<number | 'ellipsis'> = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i += 1) pages.push(i);
    } else {
      pages.push(1);
      if (currentPage > 3) pages.push('ellipsis');
      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);
      for (let i = start; i <= end; i += 1) pages.push(i);
      if (currentPage < totalPages - 2) pages.push('ellipsis');
      pages.push(totalPages);
    }
    return pages;
  }, [currentPage, totalPages]);

  return (
    <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-md border border-line bg-surface-elevated p-4 text-xs text-ink-muted sm:flex-row">
      <p className="tabular-nums" data-from={showingFrom} data-to={showingTo}>
        {showingLabel}
        {filteredTotal !== unfilteredTotal && filteredFromLabel ? ` ${filteredFromLabel}` : ''}
      </p>

      <nav aria-label={navAriaLabel} className="flex flex-wrap items-center justify-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={currentPage <= 1}
          className="min-h-[34px] rounded-md border border-line px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t('results.pageFirst')}
        </button>
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
          className="min-h-[34px] rounded-md border border-line px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t('results.pagePrev')}
        </button>

        {pageNumbers.map((item, idx) =>
          item === 'ellipsis' ? (
            <span key={`ell-${idx}`} className="px-1.5 text-ink-subtle" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => onPageChange(item)}
              aria-current={item === currentPage ? 'page' : undefined}
              className={`min-h-[34px] min-w-[34px] rounded-md border px-2 py-1 font-mono text-xs tabular-nums transition-colors ${
                item === currentPage
                  ? 'border-accent bg-accent font-semibold text-accent-contrast'
                  : 'border-line text-ink hover:bg-surface'
              }`}
            >
              {item}
            </button>
          ),
        )}

        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage >= totalPages}
          className="min-h-[34px] rounded-md border border-line px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t('results.pageNext')}
        </button>
        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={currentPage >= totalPages}
          className="min-h-[34px] rounded-md border border-line px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t('results.pageLast')}
        </button>

        {onShowAll && pageSize !== 'all' && totalPages > 1 && (
          <button
            type="button"
            onClick={onShowAll}
            className="ml-1 min-h-[34px] rounded-md border border-line-strong bg-canvas px-2.5 py-1 text-xs font-medium text-accent transition-colors hover:bg-surface"
          >
            {t('forms.showAll')}
          </button>
        )}
      </nav>
    </div>
  );
}
