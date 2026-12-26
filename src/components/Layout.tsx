import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Maximize2, Menu, Minimize2, Moon, Sun, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useTheme } from '../contexts/ThemeContext';
import { resolveBilingual } from '../lib/bilingual';
import { DraftCrest } from './DraftCrest';
import { WelcomePopupModal } from './WelcomePopupModal';

export function Layout({ children }: { children: React.ReactNode }) {
  const { language, setLanguage, t } = useLanguage();
  const { resolvedTheme, toggleTheme, layoutWidth, toggleLayoutWidth } = useTheme();
  const { data } = useSiteData();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const primaryNav = [
    { to: '/about', label: t('nav.about') },
    { to: '/events', label: t('nav.events') },
    { to: '/calendar', label: t('nav.calendar') },
    { to: '/gallery', label: t('nav.gallery') },
    { to: '/videos', label: t('nav.videos') },
    { to: '/results', label: t('nav.results') },
    { to: '/forms', label: t('nav.forms') },
    { to: '/staff', label: t('nav.staff') },
    { to: '/notices', label: t('nav.notices') },
    { to: '/contact', label: t('nav.contact') },
  ];

  // Clean 5-link top desktop bar per Top Bar Contract, with Calendar/Videos/Notices also cleanly reachable
  const desktopNav = [
    { to: '/about', label: t('nav.about') },
    { to: '/events', label: t('nav.events') },
    { to: '/gallery', label: t('nav.gallery') },
    { to: '/staff', label: t('nav.staff') },
    { to: '/contact', label: t('nav.contact') },
  ];

  const schoolShort = resolveBilingual(data.settings.shortName, language).text;
  const schoolAddress = resolveBilingual(data.settings.address, language).text;
  const isDraftPortal = data.settings.identity.officialEndorsementStatus !== 'officially_endorsed';

  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-clip bg-canvas text-ink">
      <a href="#main-content" className="skip-link">
        {t('site.skipToMain')}
      </a>

      {/* Quiet transparency notice when portal has not yet been formally endorsed */}
      {isDraftPortal && (
        <div className="border-b border-line bg-surface px-4 py-2 text-center text-xs text-ink-muted">
          <div className="mx-auto max-w-6xl">{t('site.draftIdentityNotice')}</div>
        </div>
      )}

      {/* Primary Header: strict single-row 3-zone layout */}
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand Wordmark */}
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-ink transition-opacity hover:opacity-85"
          >
            <DraftCrest size="sm" />
            <span className="font-serif text-base font-semibold tracking-tight sm:text-lg">
              {schoolShort}
            </span>
          </Link>

          {/* Zone 2: Concise single-line desktop navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 lg:flex"
          >
            {desktopNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `shrink-0 whitespace-nowrap py-1 text-sm font-medium transition-colors ${
                    isActive
                      ? 'border-b-2 border-accent text-accent'
                      : 'text-ink-muted hover:text-ink'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: Language Switcher & Theme Toggle + Mobile Menu Trigger */}
          <div className="flex shrink-0 items-center gap-2.5">
            {/* Mandatory bilingual selector */}
            <div
              role="group"
              aria-label={t('nav.languageLabel')}
              className="inline-flex items-center rounded-md border border-line bg-surface p-0.5 text-xs font-medium"
            >
              <button
                type="button"
                onClick={() => setLanguage('en')}
                aria-pressed={language === 'en'}
                className={`min-h-[32px] whitespace-nowrap rounded px-2.5 py-1 transition-colors ${
                  language === 'en'
                    ? 'bg-accent text-accent-contrast'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguage('gu')}
                aria-pressed={language === 'gu'}
                className={`min-h-[32px] whitespace-nowrap rounded px-2.5 py-1 transition-colors ${
                  language === 'gu'
                    ? 'bg-accent text-accent-contrast'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                ગુજરાતી
              </button>
            </div>

            {/* Desktop Layout Width Toggle: Standard vs Wide */}
            <button
              type="button"
              onClick={toggleLayoutWidth}
              aria-pressed={layoutWidth === 'wide'}
              aria-label={
                layoutWidth === 'wide'
                  ? t('nav.switchToStandardLayout')
                  : t('nav.switchToWideLayout')
              }
              title={
                layoutWidth === 'wide'
                  ? t('nav.switchToStandardLayout')
                  : t('nav.switchToWideLayout')
              }
              className={`hidden h-10 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors lg:inline-flex ${
                layoutWidth === 'wide'
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
              }`}
            >
              {layoutWidth === 'wide' ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('nav.layoutStandard')}</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('nav.layoutWide')}</span>
                </>
              )}
            </button>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                resolvedTheme === 'dark'
                  ? `${t('nav.themeLabel')}: ${t('nav.themeLight')}`
                  : `${t('nav.themeLabel')}: ${t('nav.themeDark')}`
              }
              title={resolvedTheme === 'dark' ? t('nav.themeLight') : t('nav.themeDark')}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {/* Mobile menu toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation-drawer"
              aria-label={mobileMenuOpen ? t('nav.closeMenu') : t('nav.menu')}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-ink lg:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div
            id="mobile-navigation-drawer"
            className="border-t border-line bg-canvas px-4 py-4 lg:hidden"
          >
            <nav aria-label="Mobile navigation" className="grid grid-cols-2 gap-2">
              <NavLink
                to="/"
                end
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-[44px] items-center rounded-md px-3 text-sm font-medium ${
                    isActive ? 'bg-accent-soft text-accent' : 'text-ink hover:bg-surface'
                  }`
                }
              >
                {t('nav.home')}
              </NavLink>
              {primaryNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex min-h-[44px] items-center rounded-md px-3 text-sm font-medium ${
                      isActive ? 'bg-accent-soft text-accent' : 'text-ink hover:bg-surface'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <NavLink
                to="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-[44px] items-center rounded-md px-3 text-sm font-medium ${
                    isActive ? 'bg-accent-soft text-accent' : 'text-ink-muted hover:bg-surface'
                  }`
                }
              >
                {t('nav.admin')}
              </NavLink>
            </nav>
          </div>
        )}
      </header>

      {/* Secondary Quiet Sub-navigation bar on Desktop for Calendar, Videos & Notices */}
      <div className="hidden border-b border-line bg-surface/60 lg:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2 text-xs text-ink-muted sm:px-6 lg:px-8">
          <div className="flex items-center gap-5">
            <NavLink
              to="/notices"
              className={({ isActive }) =>
                isActive ? 'font-semibold text-accent' : 'hover:text-ink'
              }
            >
              {t('nav.notices')}
            </NavLink>
            <span aria-hidden="true" className="text-line-strong">·</span>
            <NavLink
              to="/calendar"
              className={({ isActive }) =>
                isActive ? 'font-semibold text-accent' : 'hover:text-ink'
              }
            >
              {t('nav.calendar')}
            </NavLink>
            <span aria-hidden="true" className="text-line-strong">·</span>
            <NavLink
              to="/videos"
              className={({ isActive }) =>
                isActive ? 'font-semibold text-accent' : 'hover:text-ink'
              }
            >
              {t('nav.videos')}
            </NavLink>
            <span aria-hidden="true" className="text-line-strong">·</span>
            <NavLink
              to="/results"
              className={({ isActive }) =>
                isActive ? 'font-semibold text-accent' : 'hover:text-ink'
              }
            >
              {t('nav.results')}
            </NavLink>
            <span aria-hidden="true" className="text-line-strong">·</span>
            <NavLink
              to="/forms"
              className={({ isActive }) =>
                isActive ? 'font-semibold text-accent' : 'hover:text-ink'
              }
            >
              {t('nav.forms')}
            </NavLink>
          </div>
          <div className="flex items-center gap-4">
            <span className="font-mono tabular-nums text-ink-subtle">
              UDISE {data.settings.udiseCode}
            </span>
            <span aria-hidden="true" className="text-line-strong">·</span>
            <Link to="/admin" className="hover:text-ink">
              {t('footer.adminLogin')}
            </Link>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main id="main-content" className="flex-1">
        {children}
      </main>

      {/* Institutional Footer */}
      <footer className="mt-20 border-t border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
            {/* School Identity */}
            <div className="md:col-span-5">
              <div className="flex items-center gap-3">
                <DraftCrest size="md" />
                <div>
                  <p className="font-serif text-lg font-semibold text-ink">
                    {resolveBilingual(data.settings.name, language).text}
                  </p>
                  <p className="text-xs text-ink-subtle">{t('site.draftLogoLabel')}</p>
                </div>
              </div>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-ink-muted">
                {schoolAddress}
              </p>
              <p className="mt-3 font-mono text-xs tabular-nums text-ink-subtle">
                UDISE: {data.settings.udiseCode} · {data.settings.coordinates.lat.toFixed(6)},{' '}
                {data.settings.coordinates.lng.toFixed(6)}
              </p>
            </div>

            {/* Navigation */}
            <div className="md:col-span-3">
              <h2 className="text-sm font-semibold text-ink">{t('footer.navigation')}</h2>
              <ul className="mt-3 space-y-2 text-sm text-ink-muted">
                <li><Link to="/" className="hover:text-ink">{t('nav.home')}</Link></li>
                <li><Link to="/about" className="hover:text-ink">{t('nav.about')}</Link></li>
                <li><Link to="/events" className="hover:text-ink">{t('nav.events')}</Link></li>
                <li><Link to="/calendar" className="hover:text-ink">{t('nav.calendar')}</Link></li>
                <li><Link to="/gallery" className="hover:text-ink">{t('nav.gallery')}</Link></li>
                <li><Link to="/videos" className="hover:text-ink">{t('nav.videos')}</Link></li>
              </ul>
            </div>

            {/* Community & Governance */}
            <div className="md:col-span-4">
              <h2 className="text-sm font-semibold text-ink">{t('footer.community')}</h2>
              <ul className="mt-3 space-y-2 text-sm text-ink-muted">
                <li><Link to="/results" className="hover:text-ink">{t('nav.results')}</Link></li>
                <li><Link to="/forms" className="hover:text-ink">{t('nav.forms')}</Link></li>
                <li><Link to="/notices" className="hover:text-ink">{t('nav.notices')}</Link></li>
                <li><Link to="/staff" className="hover:text-ink">{t('nav.staff')}</Link></li>
                <li><Link to="/contact" className="hover:text-ink">{t('nav.contact')}</Link></li>
                <li>
                  <a
                    href={data.settings.socialLinks.youtubePrimary}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-ink"
                  >
                    YouTube (@xaviersgamdi-anand)
                  </a>
                </li>
                <li>
                  <Link to="/admin" className="font-medium text-accent hover:underline">
                    {t('footer.adminLogin')}
                  </Link>
                </li>
              </ul>
              <p className="mt-5 text-xs leading-relaxed text-ink-subtle">
                {t('footer.privacyNote')}
              </p>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-line pt-6 text-xs text-ink-subtle sm:flex-row sm:items-center">
            <p>{t('footer.copyright')}</p>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'gu' : 'en')}
                className="underline decoration-line-strong underline-offset-4 hover:text-ink"
              >
                {language === 'en' ? 'ગુજરાતીમાં વાંચો' : 'Read in English'}
              </button>
              <a
                href={data.settings.coordinates.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-line-strong underline-offset-4 hover:text-ink"
              >
                {t('home.openGoogleMaps')}
              </a>
            </div>
          </div>
        </div>
      </footer>

      <WelcomePopupModal />
    </div>
  );
}
