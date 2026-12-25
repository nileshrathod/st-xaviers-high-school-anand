import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Download, RotateCcw, Search } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { resolveBilingual } from '../lib/bilingual';
import { BoardGrade, BoardResultRecord, BoardStream } from '../types/content';

type SortKey =
  | 'academicYear'
  | 'grade'
  | 'stream'
  | 'studentsAppeared'
  | 'studentsPassed'
  | 'passPercentage'
  | 'distinctionCount'
  | 'firstClassCount';

type SortDirection = 'asc' | 'desc';

const PAGE_LENGTH_OPTIONS = [5, 10, 25, 50];

export function ResultsPage() {
  const { language, t } = useLanguage();
  const { data } = useSiteData();
  const results = data.results || [];

  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedGrade, setSelectedGrade] = useState<'all' | BoardGrade>('all');
  const [selectedStream, setSelectedStream] = useState<'all' | BoardStream>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [sortKey, setSortKey] = useState<SortKey>('academicYear');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  useDocumentMeta({
    title: t('results.pageTitle'),
    description: t('results.pageSubtitle'),
    language,
  });

  const availableYears = useMemo(
    () => Array.from(new Set(results.map((r) => r.academicYear))).sort((a, b) => b.localeCompare(a)),
    [results],
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return results.filter((row) => {
      if (selectedYear !== 'all' && row.academicYear !== selectedYear) return false;
      if (selectedGrade !== 'all' && row.grade !== selectedGrade) return false;
      if (selectedStream !== 'all' && row.stream !== selectedStream) return false;
      if (q) {
        const gradeLabel = t(`results.${row.grade}`).toLowerCase();
        const streamLabel = t(`results.stream_${row.stream}`).toLowerCase();
        const mediumEn = row.medium.en.toLowerCase();
        const mediumGu = row.medium.gu.toLowerCase();
        const noteEn = row.schoolTopperNote.en.toLowerCase();
        const noteGu = row.schoolTopperNote.gu.toLowerCase();
        const haystack = [
          row.academicYear,
          String(row.examYear),
          row.boardName,
          gradeLabel,
          streamLabel,
          mediumEn,
          mediumGu,
          noteEn,
          noteGu,
          String(row.passPercentage),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [results, selectedYear, selectedGrade, selectedStream, searchQuery, t]);

  const sortedRows = useMemo(() => {
    const copy = [...filteredRows];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'academicYear':
          cmp = a.academicYear.localeCompare(b.academicYear) || a.grade.localeCompare(b.grade);
          break;
        case 'grade':
          cmp = a.grade.localeCompare(b.grade) || a.stream.localeCompare(b.stream);
          break;
        case 'stream':
          cmp = a.stream.localeCompare(b.stream);
          break;
        case 'studentsAppeared':
          cmp = a.studentsAppeared - b.studentsAppeared;
          break;
        case 'studentsPassed':
          cmp = a.studentsPassed - b.studentsPassed;
          break;
        case 'passPercentage':
          cmp = a.passPercentage - b.passPercentage;
          break;
        case 'distinctionCount':
          cmp = a.distinctionCount - b.distinctionCount;
          break;
        case 'firstClassCount':
          cmp = a.firstClassCount - b.firstClassCount;
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [filteredRows, sortKey, sortDir]);

  const totalEntries = sortedRows.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pagedRows = sortedRows.slice(startIdx, startIdx + pageSize);
  const showingFrom = totalEntries === 0 ? 0 : startIdx + 1;
  const showingTo = Math.min(startIdx + pageSize, totalEntries);

  // Aggregate KPI metrics across currently filtered rows
  const summary = useMemo(() => {
    const totalAppeared = filteredRows.reduce((acc, r) => acc + r.studentsAppeared, 0);
    const totalPassed = filteredRows.reduce((acc, r) => acc + r.studentsPassed, 0);
    const totalDistinction = filteredRows.reduce((acc, r) => acc + r.distinctionCount, 0);
    const overallPassPct = totalAppeared > 0 ? (totalPassed / totalAppeared) * 100 : 0;
    return {
      totalAppeared,
      totalPassed,
      totalDistinction,
      overallPassPct,
    };
  }, [filteredRows]);

  const hasSampleRows = results.some((r) => r.isSampleData || r.verificationStatus !== 'verified');
  const hasActiveFilters =
    selectedYear !== 'all' ||
    selectedGrade !== 'all' ||
    selectedStream !== 'all' ||
    searchQuery.trim().length > 0;

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'academicYear' || key === 'passPercentage' ? 'desc' : 'asc');
    }
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setSelectedYear('all');
    setSelectedGrade('all');
    setSelectedStream('all');
    setSearchQuery('');
    setCurrentPage(1);
  };

  const exportCsv = () => {
    const headers = [
      'Academic Year',
      'Exam Year',
      'Board',
      'Grade',
      'Stream',
      'Medium',
      'Appeared',
      'Passed',
      'Pass %',
      'Distinction',
      'First Class',
      'Remarks',
      'Verification Status',
    ];
    const escapeCell = (val: string | number) => {
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };
    const lines = [
      headers.map(escapeCell).join(','),
      ...sortedRows.map((r: BoardResultRecord) =>
        [
          r.academicYear,
          r.examYear,
          r.boardName,
          r.grade === 'grade_10' ? 'Grade 10 (SSC)' : 'Grade 12 (HSC)',
          r.stream,
          r.medium.en,
          r.studentsAppeared,
          r.studentsPassed,
          r.passPercentage.toFixed(2),
          r.distinctionCount,
          r.firstClassCount,
          r.schoolTopperNote.en,
          r.verificationStatus,
        ]
          .map(escapeCell)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `st-xaviers-gamdi-anand-board-results.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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

  // Compute compact numbered pagination window (DataTables style)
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
      {/* Page Header */}
      <header className="border-b border-line pb-8">
        <p className="text-xs font-medium text-ink-subtle tabular-nums">
          GSEB · UDISE {data.settings.udiseCode} · SSC &amp; HSC
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-ink sm:text-4xl">
          {t('results.pageTitle')}
        </h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-ink-muted">
          {t('results.pageSubtitle')}
        </p>
        {hasSampleRows && (
          <p className="mt-4 rounded-md border border-line bg-surface px-4 py-3 text-xs leading-relaxed text-ink-muted">
            {t('results.sampleNotice')}
          </p>
        )}
      </header>

      {/* Summary KPI Strip (recalculates live with active filters) */}
      <section aria-label="Performance summary" className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-md border border-line bg-surface-elevated p-5">
          <p className="text-xs text-ink-subtle">{t('results.kpiPassRate')}</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-accent sm:text-3xl">
            {summary.overallPassPct.toFixed(2)}%
          </p>
        </div>
        <div className="rounded-md border border-line bg-surface-elevated p-5">
          <p className="text-xs text-ink-subtle">{t('results.kpiAppeared')}</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink sm:text-3xl">
            {summary.totalAppeared.toLocaleString()}
          </p>
        </div>
        <div className="rounded-md border border-line bg-surface-elevated p-5">
          <p className="text-xs text-ink-subtle">{t('results.kpiPassed')}</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink sm:text-3xl">
            {summary.totalPassed.toLocaleString()}
          </p>
        </div>
        <div className="rounded-md border border-line bg-surface-elevated p-5">
          <p className="text-xs text-ink-subtle">{t('results.kpiDistinction')}</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-heritage sm:text-3xl">
            {summary.totalDistinction.toLocaleString()}
          </p>
        </div>
      </section>

      {/* Academic Year / Grade / Stream Filter Bar */}
      <section
        aria-label="Filter results"
        className="mt-8 rounded-md border border-line bg-surface-elevated p-4 sm:p-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="filter-year" className="block text-xs font-medium text-ink-subtle">
              {t('results.filterYear')}
            </label>
            <select
              id="filter-year"
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                setCurrentPage(1);
              }}
              className="mt-1.5 min-h-[42px] w-full rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
            >
              <option value="all">{t('results.allYears')}</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-grade" className="block text-xs font-medium text-ink-subtle">
              {t('results.filterGrade')}
            </label>
            <select
              id="filter-grade"
              value={selectedGrade}
              onChange={(e) => {
                setSelectedGrade(e.target.value as 'all' | BoardGrade);
                setCurrentPage(1);
              }}
              className="mt-1.5 min-h-[42px] w-full rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
            >
              <option value="all">{t('results.allGrades')}</option>
              <option value="grade_10">{t('results.grade_10')}</option>
              <option value="grade_12">{t('results.grade_12')}</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-stream" className="block text-xs font-medium text-ink-subtle">
              {t('results.filterStream')}
            </label>
            <select
              id="filter-stream"
              value={selectedStream}
              onChange={(e) => {
                setSelectedStream(e.target.value as 'all' | BoardStream);
                setCurrentPage(1);
              }}
              className="mt-1.5 min-h-[42px] w-full rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
            >
              <option value="all">{t('results.allStreams')}</option>
              <option value="general">{t('results.stream_general')}</option>
              <option value="science">{t('results.stream_science')}</option>
              <option value="commerce">{t('results.stream_commerce')}</option>
              <option value="arts">{t('results.stream_arts')}</option>
            </select>
          </div>

          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={exportCsv}
              disabled={sortedRows.length === 0}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface disabled:opacity-50"
            >
              <Download className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>{t('results.exportCsv')}</span>
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                title={t('results.resetFilters')}
                aria-label={t('results.resetFilters')}
                className="inline-flex min-h-[42px] items-center justify-center rounded-md border border-line-strong bg-canvas px-3 text-ink-muted hover:text-ink"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* DataTables Container */}
      <section className="mt-6 rounded-md border border-line bg-surface-elevated">
        {/* DataTables Top Toolbar: Show N entries + Search */}
        <div className="flex flex-col justify-between gap-4 border-b border-line p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-sm text-ink-muted">
            <label htmlFor="dt-page-length">{t('results.showLabel')}</label>
            <select
              id="dt-page-length"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="min-h-[36px] rounded-md border border-line-strong bg-canvas px-2.5 py-1 font-mono text-sm tabular-nums text-ink"
            >
              {PAGE_LENGTH_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <span>{t('results.entriesLabel')}</span>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="dt-search" className="text-sm text-ink-muted">
              {t('results.searchLabel')}
            </label>
            <div className="relative flex-1 sm:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                aria-hidden="true"
              />
              <input
                id="dt-search"
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder={t('results.searchPlaceholder')}
                className="min-h-[38px] w-full rounded-md border border-line-strong bg-canvas py-1.5 pl-9 pr-3 text-sm text-ink placeholder:text-ink-subtle"
              />
            </div>
          </div>
        </div>

        {/* Responsive Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-surface text-xs font-semibold text-ink-muted">
                <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => handleSort('academicYear')}
                    className="inline-flex items-center gap-1.5 hover:text-ink"
                  >
                    <span>{t('results.colYear')}</span>
                    {renderSortIcon('academicYear')}
                  </button>
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => handleSort('grade')}
                    className="inline-flex items-center gap-1.5 hover:text-ink"
                  >
                    <span>{t('results.colGrade')}</span>
                    {renderSortIcon('grade')}
                  </button>
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => handleSort('stream')}
                    className="inline-flex items-center gap-1.5 hover:text-ink"
                  >
                    <span>{t('results.colStream')}</span>
                    {renderSortIcon('stream')}
                  </button>
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('studentsAppeared')}
                    className="inline-flex items-center gap-1.5 hover:text-ink"
                  >
                    <span>{t('results.colAppeared')}</span>
                    {renderSortIcon('studentsAppeared')}
                  </button>
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('studentsPassed')}
                    className="inline-flex items-center gap-1.5 hover:text-ink"
                  >
                    <span>{t('results.colPassed')}</span>
                    {renderSortIcon('studentsPassed')}
                  </button>
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('passPercentage')}
                    className="inline-flex items-center gap-1.5 hover:text-ink"
                  >
                    <span>{t('results.colPassPct')}</span>
                    {renderSortIcon('passPercentage')}
                  </button>
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('distinctionCount')}
                    className="inline-flex items-center gap-1.5 hover:text-ink"
                  >
                    <span>{t('results.colDistinction')}</span>
                    {renderSortIcon('distinctionCount')}
                  </button>
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('firstClassCount')}
                    className="inline-flex items-center gap-1.5 hover:text-ink"
                  >
                    <span>{t('results.colFirstClass')}</span>
                    {renderSortIcon('firstClassCount')}
                  </button>
                </th>
                <th scope="col" className="min-w-[230px] px-4 py-3.5">
                  {t('results.colRemarks')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-sm text-ink-muted">
                    {t('results.noRecords')}
                  </td>
                </tr>
              ) : (
                pagedRows.map((row) => (
                  <tr
                    key={row.id}
                    className="transition-colors hover:bg-surface/70"
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-sm font-medium tabular-nums text-ink">
                      {row.academicYear}
                      <span className="block text-[11px] font-normal text-ink-subtle">
                        {row.boardName} · {row.examYear}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-medium text-ink">
                      {t(`results.${row.grade}`)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-ink">
                      <span>{t(`results.stream_${row.stream}`)}</span>
                      <span className="block text-xs text-ink-subtle">
                        {resolveBilingual(row.medium, language).text}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono tabular-nums text-ink">
                      {row.studentsAppeared}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono tabular-nums text-ink">
                      {row.studentsPassed}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-accent">
                      {row.passPercentage.toFixed(2)}%
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono tabular-nums text-heritage">
                      {row.distinctionCount}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono tabular-nums text-ink-muted">
                      {row.firstClassCount}
                    </td>
                    <td className="px-4 py-3.5 text-xs leading-relaxed text-ink-muted">
                      <p>{resolveBilingual(row.schoolTopperNote, language).text}</p>
                      <p className="mt-1 font-medium text-ink-subtle">
                        {row.verificationStatus === 'verified' && !row.isSampleData
                          ? t('results.verifiedTag')
                          : t('results.sampleTag')}
                      </p>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* DataTables Footer: Entry counter + First / Prev / Page Numbers / Next / Last */}
        <div className="flex flex-col items-center justify-between gap-4 border-t border-line p-4 text-xs text-ink-muted sm:flex-row">
          <p className="tabular-nums">
            {t('results.showingEntries', {
              from: showingFrom,
              to: showingTo,
              total: totalEntries,
            })}
            {totalEntries !== results.length
              ? ` ${t('results.filteredFrom', { max: results.length })}`
              : ''}
          </p>

          <nav aria-label="Results table pagination" className="flex flex-wrap items-center gap-1">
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
