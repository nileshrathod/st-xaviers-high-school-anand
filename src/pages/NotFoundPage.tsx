import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';

export function NotFoundPage() {
  const { language, t } = useLanguage();

  useDocumentMeta({
    title: t('notFound.title'),
    description: t('notFound.description'),
    language,
  });

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center sm:px-6">
      <p className="font-mono text-sm font-medium tabular-nums text-ink-subtle">
        {t('notFound.code')}
      </p>
      <h1 className="mt-2 font-serif text-3xl font-semibold text-ink sm:text-4xl">
        {t('notFound.title')}
      </h1>
      <p className="mt-3 text-base leading-relaxed text-ink-muted">
        {t('notFound.description')}
      </p>
      <Link
        to="/"
        className="mt-8 inline-flex min-h-[44px] items-center rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-accent-contrast transition-colors hover:bg-accent-hover"
      >
        {t('notFound.returnHome')}
      </Link>
    </div>
  );
}
