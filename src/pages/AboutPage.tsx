import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { resolveBilingual } from '../lib/bilingual';

export function AboutPage() {
  const { language, t } = useLanguage();
  const { data } = useSiteData();
  const { settings } = data;

  useDocumentMeta({
    title: t('about.pageTitle'),
    description: t('about.pageSubtitle'),
    language,
  });

  const milestones = [
    {
      year: '1948',
      status: t('site.directoryReported'),
      text:
        language === 'gu'
          ? 'જાહેર UDISE ડિરેક્ટરી (24150101609) મુજબ ગામડી-આણંદ ખાતે શાળાની સ્થાપના નોંધાયેલી છે.'
          : 'School establishment recorded as 1948 in public UDISE directory (code 24150101609). Exact founding date awaits verification from school archival records.',
    },
    {
      year: language === 'gu' ? 'વારસો' : 'Heritage',
      status: t('site.verifiedLabel'),
      text:
        language === 'gu'
          ? 'ગામડી-આણંદના ઐતિહાસિક સંકુલમાં સેન્ટ ફ્રાન્સિસ ઝેવિયર શ્રાઇન નજીક ગુજરાતી માધ્યમમાં માધ્યમિક અને ઉચ્ચતર માધ્યમિક શિક્ષણ.'
          : 'Situated in the historic Gamdi-Anand educational complex alongside St. Francis Xavier Shrine, serving generations of Gujarati-medium secondary and higher secondary students.',
    },
    {
      year: language === 'gu' ? 'વધુ સીમાચિહ્નો' : 'Archive Open',
      status: t('site.pendingVerification'),
      text:
        language === 'gu'
          ? 'પ્લેટિનમ જ્યુબિલી (૭૫ વર્ષ) ઉજવણી, પૂર્વ આચાર્યશ્રીઓ અને શાળાના વિકાસના તબક્કાઓ શાળા કાર્યાલયની ચકાસણી બાદ અહીં ઉમેરવામાં આવશે.'
          : 'Detailed anniversary milestones, Platinum Jubilee documentation, former principals, and verified institutional awards are reserved for entry by school administrators.',
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="border-b border-line pb-8">
        <p className="text-xs font-medium text-ink-subtle tabular-nums">
          {t('site.locationShort')} · UDISE {settings.udiseCode}
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-ink sm:text-4xl">
          {t('about.pageTitle')}
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-muted">
          {t('about.pageSubtitle')}
        </p>
      </header>

      <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12">
        {/* Main Editorial Narrative (70% column, max-w-prose measure) */}
        <div className="space-y-12 lg:col-span-8">
          <section>
            <h2 className="font-serif text-2xl font-semibold text-ink">
              {t('about.introHeading')}
            </h2>
            <p className="mt-4 max-w-prose text-base leading-relaxed text-ink-muted">
              {resolveBilingual(settings.about.introduction, language).text}
            </p>
          </section>

          <section className="border-t border-line pt-10">
            <h2 className="font-serif text-2xl font-semibold text-ink">
              {t('about.historyHeading')}
            </h2>
            <p className="mt-4 max-w-prose text-base leading-relaxed text-ink-muted">
              {resolveBilingual(settings.about.history, language).text}
            </p>
          </section>

          <section className="border-t border-line pt-10">
            <h2 className="font-serif text-2xl font-semibold text-ink">
              {t('about.philosophyHeading')}
            </h2>
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-3">
              <div className="rounded-md border border-line bg-surface-elevated p-5">
                <h3 className="font-serif text-base font-semibold text-ink">
                  {t('about.missionLabel')}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  {resolveBilingual(settings.about.mission, language).text}
                </p>
              </div>
              <div className="rounded-md border border-line bg-surface-elevated p-5">
                <h3 className="font-serif text-base font-semibold text-ink">
                  {t('about.visionLabel')}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  {resolveBilingual(settings.about.vision, language).text}
                </p>
              </div>
              <div className="rounded-md border border-line bg-surface-elevated p-5">
                <h3 className="font-serif text-base font-semibold text-ink">
                  {t('about.valuesLabel')}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  {resolveBilingual(settings.about.values, language).text}
                </p>
              </div>
            </div>
          </section>

          <section className="border-t border-line pt-10">
            <h2 className="font-serif text-2xl font-semibold text-ink">
              {t('about.campusHeading')}
            </h2>
            <p className="mt-4 max-w-prose text-base leading-relaxed text-ink-muted">
              {resolveBilingual(settings.about.campusFacilities, language).text}
            </p>
          </section>

          <section className="border-t border-line pt-10">
            <h2 className="font-serif text-2xl font-semibold text-ink">
              {t('about.academicsHeading')}
            </h2>
            <p className="mt-4 max-w-prose text-base leading-relaxed text-ink-muted">
              {resolveBilingual(settings.about.academics, language).text}
            </p>
          </section>

          <section className="border-t border-line pt-10">
            <h2 className="font-serif text-2xl font-semibold text-ink">
              {t('about.coCurricularHeading')}
            </h2>
            <p className="mt-4 max-w-prose text-base leading-relaxed text-ink-muted">
              {resolveBilingual(settings.about.coCurricular, language).text}
            </p>
            <p className="mt-4 max-w-prose text-base leading-relaxed text-ink-muted">
              {resolveBilingual(settings.about.sportsCultural, language).text}
            </p>
          </section>

          <section className="border-t border-line pt-10">
            <h2 className="font-serif text-2xl font-semibold text-ink">
              {t('about.communityHeading')}
            </h2>
            <p className="mt-4 max-w-prose text-base leading-relaxed text-ink-muted">
              {resolveBilingual(settings.about.community, language).text}
            </p>
          </section>

          <section className="border-t border-line pt-10">
            <h2 className="font-serif text-2xl font-semibold text-ink">
              {t('about.milestonesHeading')}
            </h2>
            <ol className="mt-6 divide-y divide-line border-y border-line">
              {milestones.map((m) => (
                <li key={m.year} className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-4 sm:gap-6">
                  <div>
                    <p className="font-mono text-sm font-semibold tabular-nums text-accent">
                      {m.year}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-subtle">{m.status}</p>
                  </div>
                  <p className="text-sm leading-relaxed text-ink-muted sm:col-span-3">{m.text}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* Right Margin Institutional Facts Ledger */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 rounded-md border border-line bg-surface-elevated p-6">
            <h2 className="font-serif text-xl font-semibold text-ink">
              {t('about.factsHeading')}
            </h2>
            <dl className="mt-5 divide-y divide-line text-sm">
              <div className="py-3">
                <dt className="text-xs text-ink-subtle">{t('about.udiseLabel')}</dt>
                <dd className="mt-1 font-mono font-medium tabular-nums text-ink">
                  {settings.udiseCode}
                </dd>
              </div>
              <div className="py-3">
                <dt className="text-xs text-ink-subtle">{t('about.establishedLabel')}</dt>
                <dd className="mt-1 text-ink">
                  {resolveBilingual(settings.establishedNote, language).text}
                </dd>
              </div>
              <div className="py-3">
                <dt className="text-xs text-ink-subtle">{t('about.mediumLabel')}</dt>
                <dd className="mt-1 text-ink">
                  {resolveBilingual(settings.medium, language).text}
                </dd>
              </div>
              <div className="py-3">
                <dt className="text-xs text-ink-subtle">{t('about.gradesLabel')}</dt>
                <dd className="mt-1 text-ink">
                  {resolveBilingual(settings.gradesOffered, language).text}
                </dd>
              </div>
              <div className="py-3">
                <dt className="text-xs text-ink-subtle">{t('about.managementLabel')}</dt>
                <dd className="mt-1 text-ink">
                  {resolveBilingual(settings.managementType, language).text}
                </dd>
              </div>
              <div className="py-3">
                <dt className="text-xs text-ink-subtle">{t('about.addressLabel')}</dt>
                <dd className="mt-1 text-ink">
                  {resolveBilingual(settings.address, language).text}
                </dd>
              </div>
            </dl>
            <p className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-ink-subtle">
              {t('about.transparencyNote')}
            </p>
            <div className="mt-4">
              <Link
                to="/contact"
                className="text-sm font-medium text-accent hover:underline"
              >
                {t('home.viewContactPage')} →
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
