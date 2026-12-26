import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileDown,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ContactSubmission } from '../types/content';

type SortField = 'createdAt' | 'senderName' | 'senderEmail' | 'subject' | 'status';
type SortDirection = 'asc' | 'desc';
type StatusFilter = 'all' | 'new' | 'reviewed';
type PageSizeOption = 10 | 25 | 50 | 100 | 'all';

interface InquiriesDataTableProps {
  inquiries: ContactSubmission[];
  onToggleStatus: (id: string, nextStatus: 'new' | 'reviewed') => Promise<void> | void;
  onRequestDelete: (inq: ContactSubmission) => void;
  schoolName?: string;
}

/**
 * Neutralize spreadsheet formula triggers (=, +, -, @, tab, CR) and quote per RFC 4180.
 */
function escapeCsvCell(raw: string): string {
  const str = String(raw ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatDateOnly(iso: string): string {
  if (!iso) return '—';
  return iso.slice(0, 10);
}

function formatDateTime(iso: string): string {
  if (!iso) return '—';
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso.slice(0, 16).replace('T', ' ');
    return dt.toLocaleString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export function InquiriesDataTable({
  inquiries,
  onToggleStatus,
  onRequestDelete,
  schoolName = "St. Xavier's High School, Gamdi-Anand",
}: InquiriesDataTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortField, setSortField] = useState<SortField>('createdAt');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [pageSize, setPageSize] = useState<PageSizeOption>(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedInquiry, setSelectedInquiry] = useState<ContactSubmission | null>(null);

  const newCount = useMemo(
    () => inquiries.filter((i) => i.status === 'new').length,
    [inquiries],
  );
  const reviewedCount = useMemo(
    () => inquiries.filter((i) => i.status === 'reviewed').length,
    [inquiries],
  );

  const hasActiveFilters = Boolean(
    searchQuery.trim() || statusFilter !== 'all' || dateFrom || dateTo,
  );

  const filteredAndSorted = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();

    const filtered = inquiries.filter((inq) => {
      if (statusFilter !== 'all' && inq.status !== statusFilter) {
        return false;
      }

      const rowDate = formatDateOnly(inq.createdAt);
      if (dateFrom && rowDate < dateFrom) {
        return false;
      }
      if (dateTo && rowDate > dateTo) {
        return false;
      }

      if (needle) {
        const haystack = [
          inq.senderName,
          inq.senderEmail,
          inq.senderPhone || '',
          inq.subject,
          inq.message,
          inq.status,
          rowDate,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(needle)) {
          return false;
        }
      }

      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'createdAt':
          cmp = (a.createdAt || '').localeCompare(b.createdAt || '');
          break;
        case 'senderName':
          cmp = a.senderName.localeCompare(b.senderName, undefined, { sensitivity: 'base' });
          break;
        case 'senderEmail':
          cmp = a.senderEmail.localeCompare(b.senderEmail, undefined, { sensitivity: 'base' });
          break;
        case 'subject':
          cmp = a.subject.localeCompare(b.subject, undefined, { sensitivity: 'base' });
          break;
        case 'status':
          cmp = a.status.localeCompare(b.status);
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [inquiries, searchQuery, statusFilter, dateFrom, dateTo, sortField, sortDir]);

  const totalFiltered = filteredAndSorted.length;
  const effectivePageSize = pageSize === 'all' ? Math.max(totalFiltered, 1) : pageSize;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedRows = useMemo(() => {
    if (pageSize === 'all') return filteredAndSorted;
    const start = (safePage - 1) * pageSize;
    return filteredAndSorted.slice(start, start + pageSize);
  }, [filteredAndSorted, pageSize, safePage]);

  const startIndex = totalFiltered === 0 ? 0 : (safePage - 1) * effectivePageSize + 1;
  const endIndex = Math.min(safePage * effectivePageSize, totalFiltered);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'createdAt' ? 'desc' : 'asc');
    }
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setDateFrom('');
    setDateTo('');
    setCurrentPage(1);
  };

  const handleExportCsv = () => {
    if (filteredAndSorted.length === 0) return;
    const headers = [
      'No.',
      'Date',
      'Sender Name',
      'Email',
      'Phone',
      'Subject',
      'Message',
      'Status',
    ];
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...filteredAndSorted.map((inq, idx) =>
        [
          String(idx + 1),
          formatDateOnly(inq.createdAt),
          inq.senderName,
          inq.senderEmail,
          inq.senderPhone || '',
          inq.subject,
          inq.message,
          inq.status,
        ]
          .map(escapeCsvCell)
          .join(','),
      ),
    ];

    // UTF-8 BOM ensures Excel opens English & Gujarati characters cleanly
    const csvBlob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(csvBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sxhs-inquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    if (filteredAndSorted.length === 0) return;
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'pt',
      format: 'a4',
    });

    const exportDate = new Date().toISOString().slice(0, 10);
    doc.setFontSize(14);
    doc.setTextColor(23, 37, 84);
    doc.text(`${schoolName} — Contact Inquiries`, 40, 42);

    const filterParts: string[] = [
      `Exported: ${exportDate}`,
      `Records: ${filteredAndSorted.length}${hasActiveFilters ? ` (filtered from ${inquiries.length})` : ''}`,
    ];
    if (statusFilter !== 'all') filterParts.push(`Status: ${statusFilter}`);
    if (dateFrom) filterParts.push(`From: ${dateFrom}`);
    if (dateTo) filterParts.push(`To: ${dateTo}`);
    if (searchQuery.trim()) filterParts.push(`Search: "${searchQuery.trim()}"`);

    doc.setFontSize(9);
    doc.setTextColor(90, 90, 90);
    doc.text(filterParts.join('   |   '), 40, 58);

    autoTable(doc, {
      startY: 70,
      head: [['#', 'Date', 'Sender Name', 'Email', 'Phone', 'Subject', 'Message', 'Status']],
      body: filteredAndSorted.map((inq, idx) => [
        String(idx + 1),
        formatDateOnly(inq.createdAt),
        inq.senderName,
        inq.senderEmail,
        inq.senderPhone || '—',
        inq.subject,
        inq.message,
        inq.status === 'reviewed' ? 'Reviewed' : 'New',
      ]),
      styles: {
        fontSize: 8.5,
        cellPadding: 6,
        overflow: 'linebreak',
        valign: 'top',
      },
      headStyles: {
        fillColor: [29, 53, 87],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 28, halign: 'center' },
        1: { cellWidth: 68 },
        2: { cellWidth: 105 },
        3: { cellWidth: 135 },
        4: { cellWidth: 78 },
        5: { cellWidth: 120 },
        6: { cellWidth: 'auto' },
        7: { cellWidth: 56, halign: 'center' },
      },
      didDrawPage: (hookData) => {
        const pageCount = doc.getNumberOfPages();
        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        doc.setFontSize(8);
        doc.setTextColor(120, 120, 120);
        doc.text(
          `Page ${hookData.pageNumber} of ${pageCount}`,
          pageWidth - 40,
          pageHeight - 20,
          { align: 'right' },
        );
      },
    });

    doc.save(`sxhs-inquiries-${exportDate}.pdf`);
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 opacity-45" aria-hidden="true" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
    );
  };

  // Compute compact page numbers around safePage
  const visiblePageNumbers = useMemo(() => {
    const pages: number[] = [];
    const maxButtons = 5;
    let start = Math.max(1, safePage - Math.floor(maxButtons / 2));
    const end = Math.min(totalPages, start + maxButtons - 1);
    start = Math.max(1, end - maxButtons + 1);
    for (let p = start; p <= end; p += 1) {
      pages.push(p);
    }
    return pages;
  }, [safePage, totalPages]);

  return (
    <div className="space-y-4">
      {/* Top Summary & Export Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-md border border-line bg-surface-elevated p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="rounded border border-line bg-canvas px-3 py-1.5">
            <span className="text-ink-subtle">Total: </span>
            <strong className="font-mono text-ink tabular-nums">{inquiries.length}</strong>
          </div>
          <div className="rounded border border-accent/30 bg-accent-soft px-3 py-1.5">
            <span className="text-ink-muted">New: </span>
            <strong className="font-mono text-accent tabular-nums">{newCount}</strong>
          </div>
          <div className="rounded border border-line bg-canvas px-3 py-1.5">
            <span className="text-ink-subtle">Reviewed: </span>
            <strong className="font-mono text-ink tabular-nums">{reviewedCount}</strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredAndSorted.length === 0}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-line-strong bg-canvas px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={filteredAndSorted.length === 0}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-contrast transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* DataTable Search, Filters & Rows-per-Page Controls */}
      <div className="space-y-3 rounded-md border border-line bg-surface-elevated p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          {/* Instant Text Search */}
          <div className="relative md:col-span-5">
            <label htmlFor="inquiry-search" className="sr-only">
              Search inquiries
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle"
              aria-hidden="true"
            />
            <input
              id="inquiry-search"
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by name, email, phone, subject, message, or date..."
              className="min-h-[40px] w-full rounded-md border border-line-strong bg-canvas py-1.5 pr-9 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-ink-subtle hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Status Filter */}
          <div className="md:col-span-2">
            <label htmlFor="inquiry-status-filter" className="sr-only">
              Filter by status
            </label>
            <select
              id="inquiry-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as StatusFilter);
                setCurrentPage(1);
              }}
              className="min-h-[40px] w-full rounded-md border border-line-strong bg-canvas px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="new">New Only</option>
              <option value="reviewed">Reviewed Only</option>
            </select>
          </div>

          {/* Date From */}
          <div className="md:col-span-2">
            <label htmlFor="inquiry-date-from" className="sr-only">
              From date
            </label>
            <div className="relative">
              <input
                id="inquiry-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setCurrentPage(1);
                }}
                title="From date"
                className="min-h-[40px] w-full rounded-md border border-line-strong bg-canvas px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          {/* Date To */}
          <div className="md:col-span-2">
            <label htmlFor="inquiry-date-to" className="sr-only">
              To date
            </label>
            <input
              id="inquiry-date-to"
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setCurrentPage(1);
              }}
              title="To date"
              className="min-h-[40px] w-full rounded-md border border-line-strong bg-canvas px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
            />
          </div>

          {/* Rows per page */}
          <div className="md:col-span-1">
            <label htmlFor="inquiry-page-size" className="sr-only">
              Rows per page
            </label>
            <select
              id="inquiry-page-size"
              value={String(pageSize)}
              onChange={(e) => {
                const raw = e.target.value;
                setPageSize(raw === 'all' ? 'all' : (Number(raw) as PageSizeOption));
                setCurrentPage(1);
              }}
              title="Entries per page"
              className="min-h-[40px] w-full rounded-md border border-line-strong bg-canvas px-2 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
            >
              <option value="10">10</option>
              <option value="25">25</option>
              <option value="50">50</option>
              <option value="100">100</option>
              <option value="all">All</option>
            </select>
          </div>
        </div>

        {/* Active filter bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-subtle">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Sorted by <strong className="text-ink">{sortField === 'createdAt' ? 'Date' : sortField === 'senderName' ? 'Sender' : sortField === 'senderEmail' ? 'Email' : sortField === 'subject' ? 'Subject' : 'Status'}</strong> ({sortDir === 'desc' ? 'Newest / Z–A' : 'Oldest / A–Z'})
              </span>
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded border border-line-strong bg-canvas px-2 py-0.5 text-xs font-medium text-accent hover:bg-surface"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
          <span className="tabular-nums">
            Showing {startIndex}–{endIndex} of {totalFiltered}
            {hasActiveFilters ? ` (filtered from ${inquiries.length} total)` : ''}
          </span>
        </div>
      </div>

      {/* Responsive DataTable */}
      <div className="overflow-hidden rounded-md border border-line bg-surface-elevated">
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-surface text-xs font-semibold text-ink">
                <th scope="col" className="w-12 px-3 py-3 text-center text-ink-subtle">
                  #
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('createdAt')}
                    className="inline-flex items-center gap-1.5 hover:text-accent"
                  >
                    <span>Date</span>
                    {renderSortIcon('createdAt')}
                  </button>
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('senderName')}
                    className="inline-flex items-center gap-1.5 hover:text-accent"
                  >
                    <span>Sender</span>
                    {renderSortIcon('senderName')}
                  </button>
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('senderEmail')}
                    className="inline-flex items-center gap-1.5 hover:text-accent"
                  >
                    <span>Email &amp; Phone</span>
                    {renderSortIcon('senderEmail')}
                  </button>
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('subject')}
                    className="inline-flex items-center gap-1.5 hover:text-accent"
                  >
                    <span>Subject &amp; Message</span>
                    {renderSortIcon('subject')}
                  </button>
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('status')}
                    className="inline-flex items-center gap-1.5 hover:text-accent"
                  >
                    <span>Status</span>
                    {renderSortIcon('status')}
                  </button>
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-3 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-ink-muted">
                    {inquiries.length === 0
                      ? 'No contact form inquiries received yet.'
                      : 'No inquiries match your current search or date filter.'}
                  </td>
                </tr>
              ) : (
                paginatedRows.map((inq, idx) => {
                  const rowNum = startIndex + idx;
                  return (
                    <tr
                      key={inq.id}
                      className="transition-colors hover:bg-surface/60"
                    >
                      <td className="px-3 py-3 text-center font-mono text-xs text-ink-subtle tabular-nums">
                        {rowNum}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-ink-muted tabular-nums">
                        {formatDateOnly(inq.createdAt)}
                      </td>
                      <td className="px-3 py-3 font-medium text-ink">
                        {inq.senderName}
                      </td>
                      <td className="px-3 py-3 text-xs text-ink-muted">
                        <div className="break-all">{inq.senderEmail}</div>
                        {inq.senderPhone && (
                          <div className="mt-0.5 font-mono text-[11px] text-ink-subtle tabular-nums">
                            {inq.senderPhone}
                          </div>
                        )}
                      </td>
                      <td className="max-w-xs px-3 py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedInquiry(inq)}
                          className="text-left font-medium text-ink hover:text-accent hover:underline"
                        >
                          {inq.subject}
                        </button>
                        <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">
                          {inq.message}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        {inq.status === 'reviewed' ? (
                          <span className="inline-flex items-center gap-1 rounded border border-line-strong bg-surface px-2 py-0.5 text-xs font-medium text-ink-muted">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                            <span>Reviewed</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded border border-accent/40 bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            <span>New</span>
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedInquiry(inq)}
                            title="View full inquiry"
                            aria-label={`View inquiry from ${inq.senderName}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded border border-line-strong bg-canvas text-ink-muted hover:bg-surface hover:text-ink"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onToggleStatus(
                                inq.id,
                                inq.status === 'reviewed' ? 'new' : 'reviewed',
                              )
                            }
                            className="min-h-[32px] rounded border border-line-strong bg-canvas px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface"
                          >
                            {inq.status === 'reviewed' ? 'Mark New' : 'Mark Reviewed'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRequestDelete(inq)}
                            aria-label={`Delete inquiry from ${inq.senderName}`}
                            title="Delete inquiry"
                            className="inline-flex h-8 w-8 items-center justify-center rounded border border-transparent text-ink-muted hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {pageSize !== 'all' && totalPages > 1 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-line bg-surface/50 px-4 py-3 text-xs sm:flex-row">
            <span className="text-ink-subtle tabular-nums">
              Page {safePage} of {totalPages}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage(1)}
                className="min-h-[32px] rounded border border-line-strong bg-canvas px-2.5 py-1 text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
              >
                First
              </button>
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="min-h-[32px] rounded border border-line-strong bg-canvas px-2.5 py-1 text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
              >
                Prev
              </button>
              {visiblePageNumbers.map((pageNum) => (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => setCurrentPage(pageNum)}
                  className={`min-h-[32px] min-w-[32px] rounded border px-2 py-1 font-mono tabular-nums ${
                    pageNum === safePage
                      ? 'border-accent bg-accent font-semibold text-accent-contrast'
                      : 'border-line-strong bg-canvas text-ink hover:bg-surface'
                  }`}
                >
                  {pageNum}
                </button>
              ))}
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="min-h-[32px] rounded border border-line-strong bg-canvas px-2.5 py-1 text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage(totalPages)}
                className="min-h-[32px] rounded border border-line-strong bg-canvas px-2.5 py-1 text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
              >
                Last
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Full Inquiry Detail Modal */}
      {selectedInquiry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="inquiry-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-xl rounded-md border border-line bg-surface-elevated p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
              <div>
                <p className="font-mono text-xs text-ink-subtle tabular-nums">
                  {formatDateTime(selectedInquiry.createdAt)} ·{' '}
                  <span className="font-semibold uppercase text-accent">
                    {selectedInquiry.status}
                  </span>
                </p>
                <h3
                  id="inquiry-detail-title"
                  className="mt-1 font-serif text-xl font-semibold text-ink"
                >
                  {selectedInquiry.subject}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInquiry(null)}
                aria-label="Close inquiry details"
                className="rounded p-1.5 text-ink-muted hover:bg-surface hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <dl className="mt-4 grid grid-cols-1 gap-3 rounded-md border border-line bg-canvas p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-ink-subtle">Sender Name</dt>
                <dd className="mt-0.5 font-medium text-ink">{selectedInquiry.senderName}</dd>
              </div>
              <div>
                <dt className="text-ink-subtle">Email Address</dt>
                <dd className="mt-0.5 break-all font-medium text-ink">
                  {selectedInquiry.senderEmail}
                </dd>
              </div>
              {selectedInquiry.senderPhone && (
                <div>
                  <dt className="text-ink-subtle">Phone</dt>
                  <dd className="mt-0.5 font-mono font-medium text-ink tabular-nums">
                    {selectedInquiry.senderPhone}
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-4">
              <p className="text-xs font-semibold text-ink-subtle">Message</p>
              <div className="mt-1.5 max-h-60 overflow-y-auto whitespace-pre-wrap rounded-md border border-line bg-canvas p-4 text-sm leading-relaxed text-ink">
                {selectedInquiry.message}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const nextStatus = selectedInquiry.status === 'reviewed' ? 'new' : 'reviewed';
                    void onToggleStatus(selectedInquiry.id, nextStatus);
                    setSelectedInquiry({ ...selectedInquiry, status: nextStatus });
                  }}
                  className="min-h-[38px] rounded-md border border-line-strong bg-canvas px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface"
                >
                  {selectedInquiry.status === 'reviewed' ? 'Mark as New' : 'Mark as Reviewed'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedInquiry;
                    setSelectedInquiry(null);
                    onRequestDelete(target);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-red-500/30 bg-red-500/10 px-3.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-500/20 dark:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInquiry(null)}
                className="min-h-[38px] rounded-md bg-accent px-4 py-1.5 text-xs font-medium text-accent-contrast hover:bg-accent-hover"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
