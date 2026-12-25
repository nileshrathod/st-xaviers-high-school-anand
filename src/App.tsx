import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider } from './contexts/AuthContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { SiteDataProvider } from './contexts/SiteDataContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { AboutPage } from './pages/AboutPage';
import { AdminPage } from './pages/AdminPage';
import { AlbumDetailPage } from './pages/AlbumDetailPage';
import { CalendarPage } from './pages/CalendarPage';
import { ContactPage } from './pages/ContactPage';
import { EventDetailPage } from './pages/EventDetailPage';
import { EventsPage } from './pages/EventsPage';
import { FormsPage } from './pages/FormsPage';
import { GalleryPage } from './pages/GalleryPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { NoticesPage } from './pages/NoticesPage';
import { ResultsPage } from './pages/ResultsPage';
import { StaffDetailPage } from './pages/StaffDetailPage';
import { StaffPage } from './pages/StaffPage';
import { VideosPage } from './pages/VideosPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  const routerBase = import.meta.env.BASE_URL.replace(/\/$/, '') || undefined;

  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <SiteDataProvider>
            <BrowserRouter basename={routerBase}>
              <ScrollToTop />
              <Layout>
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/events" element={<EventsPage />} />
                  <Route path="/events/:eventId" element={<EventDetailPage />} />
                  <Route path="/calendar" element={<CalendarPage />} />
                  <Route path="/gallery" element={<GalleryPage />} />
                  <Route path="/gallery/:albumId" element={<AlbumDetailPage />} />
                  <Route path="/videos" element={<VideosPage />} />
                  <Route path="/results" element={<ResultsPage />} />
                  <Route path="/forms" element={<FormsPage />} />
                  <Route path="/staff" element={<StaffPage />} />
                  <Route path="/staff/:staffId" element={<StaffDetailPage />} />
                  <Route path="/notices" element={<NoticesPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/admin" element={<AdminPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Layout>
            </BrowserRouter>
          </SiteDataProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
