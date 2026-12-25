import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search, User } from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { resolveBilingual } from '../lib/bilingual';

export function StaffPage() {
  const { language, t } = useLanguage();
  const { data } = useSiteData();
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('all');

  useDocumentMeta({
    title: t('staff.pageTitle'),
    description: t('staff.pageSubtitle'),
    language,
  });

  const departments = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of data.staff) {
      map.set(member.department.en, resolveBilingual(member.department, language).text);
    }
    return Array.from(map.entries());
  }, [data.staff, language]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.staff.filter((member) => {
      if (department !== 'all' && member.department.en !== department) return false;
      if (q) {
        const hay = [
          member.fullName.en,
          member.fullName.gu,
          member.designation.en,
          member.designation.gu,
          member.department.en,
          member.department.gu,
          ...member.subjectsTaught.flatMap((s) => [s.en, s.gu]),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.staff, search, department]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="border-b border-line pb-8">
        <h1 className="font-serif text-3xl font-semibold text-ink sm:text-4xl">
          {t('staff.pageTitle')}
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-muted">
          {t('staff.pageSubtitle')}
        </p>
        <p className="mt-4 max-w-3xl rounded-md border border-line bg-surface p-4 text-xs leading-relaxed text-ink-muted">
          {t('staff.verificationNotice')}
        </p>
      </header>

      {/* Search & Department Filter */}
      <div className="mt-8 grid grid-cols-1 gap-4 rounded-md border border-line bg-surface-elevated p-4 sm:grid-cols-12">
        <div className="relative sm:col-span-8">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('staff.searchPlaceholder')}
            aria-label={t('staff.searchPlaceholder')}
            className="min-h-[42px] w-full rounded-md border border-line-strong bg-canvas pl-9 pr-3 text-sm text-ink"
          />
        </div>
        <div className="sm:col-span-4">
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            aria-label={t('staff.allDepartments')}
            className="min-h-[42px] w-full rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="all">{t('staff.allDepartments')}</option>
            {departments.map(([enKey, label]) => (
              <option key={enKey} value={enKey}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-8 rounded-md border border-line bg-surface-elevated p-10 text-center text-sm text-ink-muted">
          {t('staff.noStaffFound')}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((member) => {
            const portrait = member.photoMediaId
              ? data.media.find((m) => m.id === member.photoMediaId)
              : null;

            return (
              <article
                key={member.id}
                className="flex flex-col justify-between rounded-md border border-line bg-surface-elevated p-6"
              >
                <div>
                  <div className="flex items-start gap-4">
                    {portrait ? (
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md border border-line">
                        <MediaFrame media={portrait} aspectClass="aspect-square" />
                      </div>
                    ) : (
                      <div
                        aria-hidden="true"
                        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-ink-subtle"
                      >
                        <User className="h-7 w-7" />
                      </div>
                    )}
                    <div>
                      <p className="text-xs text-ink-subtle">
                        {resolveBilingual(member.department, language).text}
                      </p>
                      <h2 className="mt-0.5 font-serif text-lg font-semibold leading-snug text-ink">
                        <Link to={`/staff/${member.id}`} className="hover:text-accent">
                          {resolveBilingual(member.fullName, language).text}
                        </Link>
                      </h2>
                      <p className="mt-0.5 text-sm text-ink-muted">
                        {resolveBilingual(member.designation, language).text}
                      </p>
                    </div>
                  </div>

                  <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-ink-muted">
                    {resolveBilingual(member.biography, language).text}
                  </p>

                  {/* Display qualifications ONLY when verified */}
                  {member.qualificationsVerified && member.qualifications.length > 0 ? (
                    <p className="mt-4 text-xs text-ink-subtle">
                      <strong className="font-medium text-ink">{t('staff.qualifications')}:</strong>{' '}
                      {member.qualifications.join(', ')}
                    </p>
                  ) : (
                    <p className="mt-4 text-xs text-ink-subtle">{t('staff.qualificationsPending')}</p>
                  )}
                </div>

                <div className="mt-5 border-t border-line pt-3">
                  <Link
                    to={`/staff/${member.id}`}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
                  >
                    <span>{t('staff.viewProfile')}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
