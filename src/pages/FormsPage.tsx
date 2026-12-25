import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ExternalLink,
  FileText,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { resolvePublicAssetUrl } from '../lib/assets';
import { formatSchoolDate, resolveBilingual } from '../lib/bilingual';
import { FormCategory } from '../types/content';

type SortKey = 'formCode' | 'title' | 'category' | 'academicYear' | 'updatedDate' | 'fileType';
type SortDirection = 'asc' | 'desc';
type PageSizeOption = 5 | 10 | 15 | 'all';

const FORM_CATEGORIES: FormCategory[] = [
  'scholarship',
  'admission',
  'competition',
  'certificate',
  'examination',
  'sports',
  'alumni',
  'general',
];

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return 'PDF';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function FormsPage() {
  const { language, t } = useLanguage();
  const { data } = useSiteData();
  const forms = data.forms || [];

  const [selectedCategory, setSelectedCategory] = useState<'all' | FormCategory>('all');
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [pageSize, setPageSize] = useState<PageSizeOption>(5);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [sortKey, setSortKey] = useState<SortKey>('updatedDate');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  useDocumentMeta({
    title: t('forms.pageTitle'),
    description: t('forms.pageSubtitle'),
    language,
  });

  const availableYears = useMemo(
    () => Array.from(new Set(forms.map((f) => f.academicYear))).sort((a, b) => b.localeCompare(a)),
    [forms],
  );

  const filteredRows = useMemo(() => {
    const tokens = searchQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return forms.filter((row) => {
      if (selectedCategory !== 'all' && row.category !== selectedCategory) return false;
      if (selectedYear !== 'all' && row.academicYear !== selectedYear) return false;

      if (tokens.length > 0) {
        const categoryLabel = t(`forms.categories.${row.category}`);
        const haystack = [
          row.formCode,
          row.title.en,
          row.title.gu,
          row.description.en,
          row.description.gu,
          row.category,
          categoryLabel,
          row.academicYear,
          row.fileName,
          row.fileType,
          row.updatedDate,
        ]
          .join(' ')
          .toLowerCase();

        // Multi-word AND matching so e.g. "scholarship 2026" matches immediately
        if (!tokens.every((tok) => haystack.includes(tok))) return false;
      }

      return true;
    });
  }, [forms, selectedCategory, selectedYear, searchQuery, t]);

  const sortedRows = useMemo(() => {
    const copy = [...filteredRows];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'formCode':
          cmp = a.formCode.localeCompare(b.formCode);
          break;
        case 'title':
          cmp = resolveBilingual(a.title, language).text.localeCompare(
            resolveBilingual(b.title, language).text,
          );
          break;
        case 'category':
          cmp = a.category.localeCompare(b.category);
          break;
        case 'academicYear':
          cmp = a.academicYear.localeCompare(b.academicYear);
          break;
        case 'updatedDate':
          cmp = a.updatedDate.localeCompare(b.updatedDate);
          break;
        case 'fileType':
          cmp = a.fileType.localeCompare(b.fileType);
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [filteredRows, sortKey, sortDir, language]);

  const totalEntries = sortedRows.length;
  const effectivePageSize = pageSize === 'all' ? Math.max(1, totalEntries) : pageSize;
  const totalPages = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(totalEntries / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * effectivePageSize;
  const pagedRows =
    pageSize === 'all' ? sortedRows : sortedRows.slice(startIdx, startIdx + effectivePageSize);
  const showingFrom = totalEntries === 0 ? 0 : startIdx + 1;
  const showingTo =
    pageSize === 'all' ? totalEntries : Math.min(startIdx + effectivePageSize, totalEntries);

  const hasActiveFilters =
    selectedCategory !== 'all' || selectedYear !== 'all' || searchQuery.trim().length > 0;

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'updatedDate' || key === 'academicYear' ? 'desc' : 'asc');
    }
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setSelectedCategory('all');
    setSelectedYear('all');
    setSearchQuery('');
    setCurrentPage(1);
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="h-3.5 w-3.5 opacity-45" aria-hidden="true" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
    );
  };

  const pageNumbers = useMemo(() => {
    const pages: Array<number | 'ellipsis'> = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i += 1) pages.push(i);
    } else {
      pages.push(1);
      if (safePage > 3) pages.push('ellipsis');
      const start = Math.max(2, safePage - 1);
      const end = Math.min(totalPages - 1, safePage + 1);
      for (let i = start; i <= end; i += 1) pages.push(i);
      if (safePage < totalPages - 2) pages.push('ellipsis');
      pages.push(totalPages);
    }
    return pages;
  }, [safePage, totalPages]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="border-b border-line pb-8">
        <p className="text-xs font-medium text-ink-subtle tabular-nums">
          UDISE {data.settings.udiseCode} · PDF / Word · {t('forms.opensNewWindow')}
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-ink sm:text-4xl">
          {t('forms.pageTitle')}
        </h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-ink-muted">
          {t('forms.pageSubtitle')}
        </p>
      </header>

      {/* Category & Academic Year Filters */}
      <section
        aria-label="Filter forms"
        className="mt-8 rounded-md border border-line bg-surface-elevated p-4 sm:p-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="forms-category" className="block text-xs font-medium text-ink-subtle">
              {t('forms.filterCategory')}
            </label>
            <select
              id="forms-category"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value as 'all' | FormCategory);
                setCurrentPage(1);
              }}
              className="mt-1.5 min-h-[42px] w-full rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
            >
              <option value="all">{t('forms.allCategories')}</option>
              {FORM_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {t(`forms.categories.${cat}`)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="forms-year" className="block text-xs font-medium text-ink-subtle">
              {t('forms.filterYear')}
            </label>
            <select
              id="forms-year"
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                setCurrentPage(1);
              }}
              className="mt-1.5 min-h-[42px] w-full rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
            >
              <option value="all">{t('forms.allYears')}</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md border border-line-strong bg-canvas px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface"
              >
                <RotateCcw className="h-4 w-4 text-accent" aria-hidden="true" />
                <span>{t('forms.resetFilters')}</span>
              </button>
            ) : (
              <div className="flex min-h-[42px] w-full items-center justify-end text-xs text-ink-subtle tabular-nums">
                {forms.length} {t('forms.entriesLabel')}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* jQuery DataTables-style Container */}
      <section className="mt-6 rounded-md border border-line bg-surface-elevated">
        {/* Top Toolbar: Show [5, 10, 15, All] entries + Free-text Search */}
        <div className="flex flex-col justify-between gap-4 border-b border-line p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-sm text-ink-muted">
            <label htmlFor="forms-page-length">{t('forms.showLabel')}</label>
            <select
              id="forms-page-length"
              value={String(pageSize)}
              onChange={(e) => {
                const raw = e.target.value;
                setPageSize(raw === 'all' ? 'all' : (Number(raw) as 5 | 10 | 15));
                setCurrentPage(1);
              }}
              className="min-h-[38px] rounded-md border border-line-strong bg-canvas px-2.5 py-1 font-mono text-sm tabular-nums text-ink"
            >
              <option value="5">5</option>
              <option value="10">10</option>
              <option value="15">15</option>
              <option value="all">{t('forms.showAll')}</option>
            </select>
            <span>{t('forms.entriesLabel')}</span>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="forms-search" className="text-sm text-ink-muted">
              {t('forms.searchLabel')}
            </label>
            <div className="relative flex-1 sm:w-80">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                aria-hidden="true"
              />
              <input
                id="forms-search"
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder={t('forms.searchPlaceholder')}
                className="min-h-[38px] w-full rounded-md border border-line-strong bg-canvas py-1.5 pr-8 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCurrentPage(1);
                  }}
                  aria-label={t('forms.resetFilters')}
                  className="absolute top-1/2 right-2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-ink-subtle hover:bg-surface hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Responsive DataTable */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-surface text-xs font-semibold text-ink-muted">
                <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => handleSort('formCode')}
                    className="inline-flex items-center gap-1.5 hover:text-ink"
                  >
                    <span>{t('forms.colCode')}</span>
                    {renderSortIcon('formCode')}
                  </button>
                </th>
                <th scope="col" className="min-w-[260px] px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => handleSort('title')}
                    className="inline-flex items-center gap-1.5 hover:text-ink"
                  >
                    <span>{t('forms.colTitle')}</span>
                    {renderSortIcon('title')}
                  </button>
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => handleSort('category')}
                    className="inline-flex items-center gap-1.5 hover:text-ink"
                  >
                    <span>{t('forms.colCategory')}</span>
                    {renderSortIcon('category')}
                  </button>
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => handleSort('academicYear')}
                    className="inline-flex items-center gap-1.5 hover:text-ink"
                  >
                    <span>{t('forms.colYear')}</span>
                    {renderSortIcon('academicYear')}
                  </button>
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => handleSort('updatedDate')}
                    className="inline-flex items-center gap-1.5 hover:text-ink"
                  >
                    <span>{t('forms.colUpdated')}</span>
                    {renderSortIcon('updatedDate')}
                  </button>
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('fileType')}
                    className="inline-flex items-center gap-1.5 hover:text-ink"
                  >
                    <span>{t('forms.colAttachment')}</span>
                    {renderSortIcon('fileType')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-ink-muted">
                    {t('forms.noForms')}
                  </td>
                </tr>
              ) : (
                pagedRows.map((row) => {
                  const fileHref = resolvePublicAssetUrl(row.fileUrl);
                  const isWord = row.fileType === 'word';
                  const isPdf = row.fileType === 'pdf';
                  const actionLabel = isWord
                    ? t('forms.openWord')
                    : isPdf
                      ? t('forms.openDocument')
                      : t('forms.openFile');

                  return (
                    <tr key={row.id} className="transition-colors hover:bg-surface/70">
                      <td className="whitespace-nowrap px-4 py-4 align-top font-mono text-xs font-semibold tabular-nums text-ink">
                        {row.formCode}
                      </td>
                      <td className="px-4 py-4 align-top">
                        <a
                          href={fileHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-serif text-base font-semibold text-ink hover:text-accent hover:underline"
                        >
                          {resolveBilingual(row.title, language).text}
                        </a>
                        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                          {resolveBilingual(row.description, language).text}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 align-top text-xs font-medium text-ink">
                        {t(`forms.categories.${row.category}`)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 align-top font-mono text-xs tabular-nums text-ink">
                        {row.academicYear}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 align-top font-mono text-xs tabular-nums text-ink-subtle">
                        {formatSchoolDate(row.updatedDate, language)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 align-top text-right">
                        <a
                          href={fileHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`${row.fileName} (${t('forms.opensNewWindow')})`}
                          className={`inline-flex min-h-[38px] items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            isWord
                              ? 'border-blue-600/30 bg-blue-600/10 text-blue-700 hover:bg-blue-600 hover:text-white dark:text-blue-300'
                              : 'border-red-600/30 bg-red-600/10 text-red-700 hover:bg-red-700 hover:text-white dark:text-red-300'
                          }`}
                        >
                          <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{actionLabel}</span>
                          <ExternalLink className="h-3 w-3 shrink-0 opacity-80" aria-hidden="true" />
                        </a>
                        <span className="mt-1 block font-mono text-[10px] tabular-nums text-ink-subtle">
                          {row.fileType.toUpperCase()} · {formatFileSize(row.fileSizeBytes)}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* DataTables Footer: Entry counter + Pagination */}
        <div className="flex flex-col items-center justify-between gap-4 border-t border-line p-4 text-xs text-ink-muted sm:flex-row">
          <p className="tabular-nums">
            {t('forms.showingEntries', {
              from: showingFrom,
              to: showingTo,
              total: totalEntries,
            })}
            {totalEntries !== forms.length
              ? ` ${t('forms.filteredFrom', { max: forms.length })}`
              : ''}
          </p>

          <nav aria-label="Forms table pagination" className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setCurrentPage(1)}
              disabled={safePage <= 1}
              className="min-h-[34px] rounded-md border border-line px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t('results.pageFirst')}
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="min-h-[34px] rounded-md border border-line px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t('results.pagePrev')}
            </button>

            {pageNumbers.map((item, idx) =>
              item === 'ellipsis' ? (
                <span key={`ell-${idx}`} className="px-1.5 text-ink-subtle">
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCurrentPage(item)}
                  aria-current={item === safePage ? 'page' : undefined}
                  className={`min-h-[34px] min-w-[34px] rounded-md border px-2 py-1 font-mono text-xs tabular-nums transition-colors ${
                    item === safePage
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
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="min-h-[34px] rounded-md border border-line px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t('results.pageNext')}
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage(totalPages)}
              disabled={safePage >= totalPages}
              className="min-h-[34px] rounded-md border border-line px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t('results.pageLast')}
            </button>
          </nav>
        </div>
      </section>
    </div>
  );
}
