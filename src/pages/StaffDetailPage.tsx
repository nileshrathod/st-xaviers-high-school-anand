import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, User } from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { resolveBilingual } from '../lib/bilingual';
import { NotFoundPage } from './NotFoundPage';

export function StaffDetailPage() {
  const { staffId } = useParams<{ staffId: string }>();
  const { language, t } = useLanguage();
  const { data } = useSiteData();

  const member = data.staff.find((s) => s.id === staffId || s.slug === staffId);
  const fullName = member ? resolveBilingual(member.fullName, language).text : t('notFound.title');
  const designation = member ? resolveBilingual(member.designation, language).text : '';

  useDocumentMeta({
    title: member ? `${fullName} — ${designation}` : t('notFound.title'),
    description: member ? resolveBilingual(member.biography, language).text.slice(0, 155) : t('notFound.description'),
    language,
  });

  if (!member) {
    return <NotFoundPage />;
  }

  const portrait = member.photoMediaId ? data.media.find((m) => m.id === member.photoMediaId) : null;

  return (
    <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <Link
        to="/staff"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{t('staff.backToDirectory')}</span>
      </Link>

      <div className="mt-8 grid grid-cols-1 gap-8 border-b border-line pb-10 sm:grid-cols-12">
        <div className="sm:col-span-4">
          {portrait ? (
            <MediaFrame media={portrait} aspectClass="aspect-[3/4]" className="rounded-md" />
          ) : (
            <div className="flex aspect-[3/4] flex-col items-center justify-center rounded-md border border-line bg-surface p-6 text-center text-ink-subtle">
              <User className="h-12 w-12" aria-hidden="true" />
              <p className="mt-3 text-xs">{t('site.pendingVerification')}</p>
            </div>
          )}
        </div>

        <div className="sm:col-span-8">
          <p className="text-xs font-medium text-ink-subtle">
            {resolveBilingual(member.department, language).text}
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-ink">{fullName}</h1>
          <p className="mt-1.5 text-base font-medium text-accent">{designation}</p>

          <dl className="mt-6 divide-y divide-line border-y border-line text-sm">
            <div className="py-3">
              <dt className="text-xs text-ink-subtle">{t('staff.qualifications')}</dt>
              <dd className="mt-1 text-ink">
                {member.qualificationsVerified && member.qualifications.length > 0 ? (
                  member.qualifications.join(' · ')
                ) : (
                  <span className="text-ink-subtle">{t('staff.qualificationsPending')}</span>
                )}
              </dd>
            </div>

            {member.certifications.length > 0 && (
              <div className="py-3">
                <dt className="text-xs text-ink-subtle">{t('staff.certifications')}</dt>
                <dd className="mt-1 text-ink">{member.certifications.join(' · ')}</dd>
              </div>
            )}

            {member.subjectsTaught.length > 0 && (
              <div className="py-3">
                <dt className="text-xs text-ink-subtle">{t('staff.subjects')}</dt>
                <dd className="mt-1 text-ink">
                  {member.subjectsTaught.map((s) => resolveBilingual(s, language).text).join(' · ')}
                </dd>
              </div>
            )}

            {typeof member.yearsOfExperience === 'number' && (
              <div className="py-3">
                <dt className="text-xs text-ink-subtle">{t('staff.experience')}</dt>
                <dd className="mt-1 font-mono tabular-nums text-ink">
                  {member.yearsOfExperience} {t('staff.yearsSuffix')}
                </dd>
              </div>
            )}

            <div className="py-3">
              <dt className="text-xs text-ink-subtle">{t('staff.officialContact')}</dt>
              <dd className="mt-1 text-ink">
                {member.contactApprovedForPublic && member.publicContactEmail ? (
                  <a
                    href={`mailto:${member.publicContactEmail}`}
                    className="text-accent hover:underline"
                  >
                    {member.publicContactEmail}
                  </a>
                ) : (
                  <span className="text-ink-subtle">{t('staff.contactNotPublished')}</span>
                )}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <section className="mt-8 max-w-prose space-y-6">
        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">{t('staff.biography')}</h2>
          <p className="mt-3 text-base leading-relaxed text-ink-muted">
            {resolveBilingual(member.biography, language).text}
          </p>
        </div>

        {member.areasOfExpertise.length > 0 && (
          <div>
            <h2 className="font-serif text-xl font-semibold text-ink">{t('staff.expertise')}</h2>
            <p className="mt-2 text-sm text-ink-muted">
              {member.areasOfExpertise.map((a) => resolveBilingual(a, language).text).join(' · ')}
            </p>
          </div>
        )}

        {member.achievements.length > 0 && (
          <div>
            <h2 className="font-serif text-xl font-semibold text-ink">{t('staff.achievements')}</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-ink-muted">
              {member.achievements.map((ach, i) => (
                <li key={i}>{resolveBilingual(ach, language).text}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </article>
  );
}
