import React, { useState } from 'react';
import { ExternalLink, MapPin } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { resolveBilingual } from '../lib/bilingual';

export function ContactPage() {
  const { language, t } = useLanguage();
  const { data } = useSiteData();
  const { settings } = data;

  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useDocumentMeta({
    title: t('contact.pageTitle'),
    description: t('contact.pageSubtitle'),
    language,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    if (!senderName.trim() || !senderEmail.trim() || !subject.trim() || !message.trim()) {
      setStatusMessage({ type: 'error', text: t('contact.validationRequired') });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail.trim())) {
      setStatusMessage({ type: 'error', text: t('contact.validationEmail') });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: senderName.trim(),
          senderEmail: senderEmail.trim(),
          senderPhone: senderPhone.trim(),
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || t('common.errorLoading'));
      }
      setStatusMessage({ type: 'success', text: t('contact.submitSuccess') });
      setSenderName('');
      setSenderEmail('');
      setSenderPhone('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : t('common.errorLoading'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const officeHoursText = settings.contact.officeHours
    ? resolveBilingual(settings.contact.officeHours, language).text
    : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="border-b border-line pb-8">
        <h1 className="font-serif text-3xl font-semibold text-ink sm:text-4xl">
          {t('contact.pageTitle')}
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-muted">
          {t('contact.pageSubtitle')}
        </p>
      </header>

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* School Contact & Map Details */}
        <div className="space-y-6 lg:col-span-6">
          <div className="rounded-md border border-line bg-surface-elevated p-6">
            <h2 className="font-serif text-xl font-semibold text-ink">
              {resolveBilingual(settings.name, language).text}
            </h2>

            <dl className="mt-5 divide-y divide-line text-sm">
              <div className="py-3.5">
                <dt className="text-xs font-medium text-ink-subtle">{t('contact.addressHeading')}</dt>
                <dd className="mt-1 text-ink">
                  {resolveBilingual(settings.address, language).text}
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="text-xs font-medium text-ink-subtle">{t('contact.phoneHeading')}</dt>
                <dd className="mt-1 font-mono tabular-nums text-ink">
                  {settings.contact.phone || (
                    <span className="font-sans text-ink-subtle">{t('contact.notConfirmedValue')}</span>
                  )}
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="text-xs font-medium text-ink-subtle">{t('contact.emailHeading')}</dt>
                <dd className="mt-1 text-ink">
                  {settings.contact.email ? (
                    <a href={`mailto:${settings.contact.email}`} className="text-accent hover:underline">
                      {settings.contact.email}
                    </a>
                  ) : (
                    <span className="text-ink-subtle">{t('contact.notConfirmedValue')}</span>
                  )}
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="text-xs font-medium text-ink-subtle">{t('contact.hoursHeading')}</dt>
                <dd className="mt-1 text-ink">
                  {officeHoursText || (
                    <span className="text-ink-subtle">{t('contact.notConfirmedValue')}</span>
                  )}
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="text-xs font-medium text-ink-subtle">
                  {t('contact.coordinatesHeading')}
                </dt>
                <dd className="mt-1 font-mono text-xs tabular-nums text-ink-muted">
                  {settings.coordinates.lat.toFixed(7)}, {settings.coordinates.lng.toFixed(7)}
                </dd>
              </div>
            </dl>

            <p className="mt-5 rounded-md border border-line bg-surface p-4 text-xs leading-relaxed text-ink-muted">
              {t('contact.churchDistinction')}
            </p>

            <div className="mt-5">
              <a
                href={settings.coordinates.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-accent-contrast transition-colors hover:bg-accent-hover"
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span>{t('contact.directionsButton')}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="overflow-hidden rounded-md border border-line bg-surface-elevated">
            <iframe
              title={t('contact.pageTitle')}
              src={`https://maps.google.com/maps?hl=${language === 'gu' ? 'gu' : 'en'}&q=${encodeURIComponent(
                "St. Xavier's High School, HX89+7H6, St Xaviers Rd, Gamdi, Anand, Gujarat 388001",
              )}&ll=${settings.coordinates.lat},${settings.coordinates.lng}&z=17&output=embed`}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
              className="h-80 w-full border-0"
            />
          </div>
        </div>

        {/* Accessible Inquiry Form */}
        <div className="lg:col-span-6">
          <div className="rounded-md border border-line bg-surface-elevated p-6 sm:p-8">
            <h2 className="font-serif text-xl font-semibold text-ink">
              {t('contact.formHeading')}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              {t('contact.formSubtitle')}
            </p>

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
              <div>
                <label htmlFor="contact-name" className="block text-sm font-medium text-ink">
                  {t('contact.nameLabel')} *
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-accent"
                />
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="contact-email" className="block text-sm font-medium text-ink">
                    {t('contact.emailLabel')} *
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-accent"
                  />
                </div>
                <div>
                  <label htmlFor="contact-phone" className="block text-sm font-medium text-ink">
                    {t('contact.phoneLabel')}
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    value={senderPhone}
                    onChange={(e) => setSenderPhone(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-accent"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="contact-subject" className="block text-sm font-medium text-ink">
                  {t('contact.subjectLabel')} *
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="contact-message" className="block text-sm font-medium text-ink">
                  {t('contact.messageLabel')} *
                </label>
                <textarea
                  id="contact-message"
                  rows={5}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-accent"
                />
              </div>

              {statusMessage && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`rounded-md border px-4 py-3 text-sm ${
                    statusMessage.type === 'success'
                      ? 'border-accent/40 bg-accent-soft text-ink'
                      : 'border-red-500/40 bg-red-500/10 text-ink'
                  }`}
                >
                  {statusMessage.text}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-accent-contrast transition-colors hover:bg-accent-hover disabled:opacity-60"
              >
                {submitting ? t('contact.submitting') : t('contact.submitButton')}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
