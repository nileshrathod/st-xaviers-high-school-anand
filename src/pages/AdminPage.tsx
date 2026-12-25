import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Eye,
  LogOut,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { formatSchoolDate, resolveBilingual } from '../lib/bilingual';
import { parseYouTubeInput } from '../lib/youtube';
import {
  AdminRole,
  AdminUserPublic,
  AuditLogEntry,
  BoardGrade,
  BoardResultRecord,
  BoardStream,
  ContactSubmission,
  EventCategory,
  MediaAsset,
  NoticeCategory,
  NoticeRecord,
  PhotoAlbum,
  PublicationStatus,
  SchoolEvent,
  SchoolSettings,
  StaffProfile,
  VideoRecord,
} from '../types/content';

type AdminTab =
  | 'overview'
  | 'events'
  | 'notices'
  | 'gallery'
  | 'videos'
  | 'results'
  | 'staff'
  | 'settings'
  | 'users'
  | 'inquiries';

interface AdminBootstrapData {
  settings: SchoolSettings;
  events: SchoolEvent[];
  albums: PhotoAlbum[];
  media: MediaAsset[];
  videos: VideoRecord[];
  results: BoardResultRecord[];
  staff: StaffProfile[];
  notices: NoticeRecord[];
  auditLogs: AuditLogEntry[];
  contactSubmissions: ContactSubmission[];
  users: AdminUserPublic[];
}

interface ConfirmDeleteState {
  title: string;
  endpoint: string;
}

export function AdminPage() {
  const { language, t } = useLanguage();
  const { session, loading: authLoading, setupFirstAdmin, login, logout, authFetch } = useAuth();
  const { refresh: refreshPublicSite } = useSiteData();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [adminData, setAdminData] = useState<AdminBootstrapData | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ConfirmDeleteState | null>(null);
  const [previewModal, setPreviewModal] = useState<{ title: string; enBody: string; guBody: string } | null>(null);

  // Auth form states
  const [authEmail, setAuthEmail] = useState('');
  const [authName, setAuthName] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Event form states
  const [evtTitleEn, setEvtTitleEn] = useState('');
  const [evtTitleGu, setEvtTitleGu] = useState('');
  const [evtDescEn, setEvtDescEn] = useState('');
  const [evtDescGu, setEvtDescGu] = useState('');
  const [evtDate, setEvtDate] = useState('2027-01-26');
  const [evtVenueEn, setEvtVenueEn] = useState("St. Xavier's High School Campus, Gamdi-Anand");
  const [evtVenueGu, setEvtVenueGu] = useState('સેન્ટ ઝેવિયર્સ હાઈસ્કૂલ સંકુલ, ગામડી-આણંદ');
  const [evtCategory, setEvtCategory] = useState<EventCategory>('annual_day');
  const [evtStatus, setEvtStatus] = useState<PublicationStatus>('draft');

  // Notice form states
  const [notTitleEn, setNotTitleEn] = useState('');
  const [notTitleGu, setNotTitleGu] = useState('');
  const [notDescEn, setNotDescEn] = useState('');
  const [notDescGu, setNotDescGu] = useState('');
  const [notCategory, setNotCategory] = useState<NoticeCategory>('announcement');
  const [notPinned, setNotPinned] = useState(false);
  const [notExpiry, setNotExpiry] = useState('');

  // Album & Media upload states
  const [albTitleEn, setAlbTitleEn] = useState('');
  const [albTitleGu, setAlbTitleGu] = useState('');
  const [albAcademicYear, setAlbAcademicYear] = useState('2026-27');
  const [albYear, setAlbYear] = useState(2026);
  const [albCategory, setAlbCategory] = useState<EventCategory>('annual_day');
  const [uploadAlbumId, setUploadAlbumId] = useState('');
  const [uploadFolder, setUploadFolder] = useState('annual-day');
  const [uploadAltEn, setUploadAltEn] = useState('');
  const [uploadAltGu, setUploadAltGu] = useState('');
  const [uploadCaptionEn, setUploadCaptionEn] = useState('');
  const [uploadCaptionGu, setUploadCaptionGu] = useState('');
  const [uploadMinors, setUploadMinors] = useState(false);
  const [uploadConsent, setUploadConsent] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  // YouTube video form states
  const [vidUrl, setVidUrl] = useState('');
  const [vidTitleEn, setVidTitleEn] = useState('');
  const [vidTitleGu, setVidTitleGu] = useState('');
  const [vidDescEn, setVidDescEn] = useState('');
  const [vidDescGu, setVidDescGu] = useState('');
  const [vidEventId, setVidEventId] = useState('');

  // Board Results form states
  const [resYear, setResYear] = useState('2025-26');
  const [resGrade, setResGrade] = useState<BoardGrade>('grade_10');
  const [resStream, setResStream] = useState<BoardStream>('general');
  const [resAppeared, setResAppeared] = useState(120);
  const [resPassed, setResPassed] = useState(114);
  const [resDistinction, setResDistinction] = useState(32);
  const [resFirstClass, setResFirstClass] = useState(50);
  const [resNoteEn, setResNoteEn] = useState('');
  const [resNoteGu, setResNoteGu] = useState('');

  // Staff form states
  const [stfNameEn, setStfNameEn] = useState('');
  const [stfNameGu, setStfNameGu] = useState('');
  const [stfRoleEn, setStfRoleEn] = useState('');
  const [stfRoleGu, setStfRoleGu] = useState('');
  const [stfDeptEn, setStfDeptEn] = useState('Secondary Section');
  const [stfDeptGu, setStfDeptGu] = useState('માધ્યમિક વિભાગ');
  const [stfQuals, setStfQuals] = useState('');
  const [stfQualsVerified, setStfQualsVerified] = useState(false);
  const [stfBioEn, setStfBioEn] = useState('');
  const [stfBioGu, setStfBioGu] = useState('');

  // Settings form states
  const [setPhone, setSetPhone] = useState('');
  const [setEmail, setSetEmail] = useState('');
  const [setHoursEn, setSetHoursEn] = useState('');
  const [setHoursGu, setSetHoursGu] = useState('');
  const [setLeaderApproved, setSetLeaderApproved] = useState(false);
  const [setLeaderMsgEn, setSetLeaderMsgEn] = useState('');
  const [setLeaderMsgGu, setSetLeaderMsgGu] = useState('');
  const [setLeaderAuthorEn, setSetLeaderAuthorEn] = useState('');
  const [setLeaderAuthorGu, setSetLeaderAuthorGu] = useState('');

  // New user form (Super Admin only)
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserPass, setNewUserPass] = useState('');
  const [newUserRole, setNewUserRole] = useState<AdminRole>('editor');

  useDocumentMeta({
    title: t('admin.title'),
    description: t('admin.subtitle'),
    language,
  });

  const loadAdminBootstrap = useCallback(async () => {
    if (!session.authenticated) return;
    try {
      const res = await authFetch('/api/admin/bootstrap');
      if (!res.ok) return;
      const json = (await res.json()) as AdminBootstrapData;
      setAdminData(json);
      setSetPhone(json.settings.contact.phone || '');
      setSetEmail(json.settings.contact.email || '');
      setSetHoursEn(json.settings.contact.officeHours?.en || '');
      setSetHoursGu(json.settings.contact.officeHours?.gu || '');
      setSetLeaderApproved(json.settings.about.leadershipMessageApproved);
      setSetLeaderMsgEn(json.settings.about.leadershipMessage.en);
      setSetLeaderMsgGu(json.settings.about.leadershipMessage.gu);
      setSetLeaderAuthorEn(json.settings.about.leadershipAuthor.en);
      setSetLeaderAuthorGu(json.settings.about.leadershipAuthor.gu);
      if (json.albums.length > 0 && !uploadAlbumId) {
        setUploadAlbumId(json.albums[0].id);
      }
    } catch {
      setFeedback({ type: 'err', text: t('common.errorLoading') });
    }
  }, [authFetch, session.authenticated, t, uploadAlbumId]);

  useEffect(() => {
    void loadAdminBootstrap();
  }, [loadAdminBootstrap]);

  const showStatus = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
  };

  const syncAll = async () => {
    await Promise.all([loadAdminBootstrap(), refreshPublicSite()]);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setAuthBusy(true);
    const result = session.setupRequired
      ? await setupFirstAdmin({ email: authEmail, displayName: authName, password: authPassword })
      : await login(authEmail, authPassword);
    setAuthBusy(false);
    if (!result.ok) {
      showStatus('err', result.error || 'Authentication failed.');
    } else {
      setAuthPassword('');
    }
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDelete) return;
    const res = await authFetch(confirmDelete.endpoint, { method: 'DELETE' });
    const json = await res.json().catch(() => ({}));
    setConfirmDelete(null);
    if (!res.ok) {
      showStatus('err', json.error || 'Delete failed.');
      return;
    }
    showStatus('ok', 'Record permanently removed.');
    await syncAll();
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: { en: evtTitleEn, gu: evtTitleGu },
        description: { en: evtDescEn, gu: evtDescGu },
        venue: { en: evtVenueEn, gu: evtVenueGu },
        eventDate: evtDate,
        category: evtCategory,
        status: evtStatus,
        verificationStatus: 'verified',
      }),
    });
    const json = await res.json();
    if (!res.ok) return showStatus('err', json.error || 'Could not save event.');
    setEvtTitleEn('');
    setEvtTitleGu('');
    setEvtDescEn('');
    setEvtDescGu('');
    showStatus('ok', 'Event saved.');
    await syncAll();
  };

  const handleUpdateEventStatus = async (id: string, status: PublicationStatus) => {
    const res = await authFetch(`/api/admin/events/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      return showStatus('err', json.error || 'Status update failed.');
    }
    showStatus('ok', `Event status set to ${status}.`);
    await syncAll();
  };

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/notices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: { en: notTitleEn, gu: notTitleGu },
        description: { en: notDescEn, gu: notDescGu },
        category: notCategory,
        isPinned: notPinned,
        expiryDate: notExpiry || null,
        status: session.user?.role === 'editor' ? 'pending_approval' : 'published',
      }),
    });
    const json = await res.json();
    if (!res.ok) return showStatus('err', json.error || 'Could not save notice.');
    setNotTitleEn('');
    setNotTitleGu('');
    setNotDescEn('');
    setNotDescGu('');
    showStatus('ok', 'Notice saved.');
    await syncAll();
  };

  const handleApproveNotice = async (id: string, status: PublicationStatus) => {
    const res = await authFetch(`/api/admin/notices/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, approvalStatus: status === 'published' ? 'approved' : 'pending' }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      return showStatus('err', json.error || 'Could not update notice.');
    }
    showStatus('ok', 'Notice status updated.');
    await syncAll();
  };

  const handleCreateAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/albums', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: { en: albTitleEn, gu: albTitleGu },
        academicYear: albAcademicYear,
        calendarYear: albYear,
        category: albCategory,
        status: session.user?.role === 'editor' ? 'draft' : 'published',
      }),
    });
    const json = await res.json();
    if (!res.ok) return showStatus('err', json.error || 'Could not create album.');
    setAlbTitleEn('');
    setAlbTitleGu('');
    showStatus('ok', 'Photo album created.');
    await syncAll();
  };

  const handleMediaUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) return showStatus('err', 'Please choose a JPEG, PNG, or WebP image file.');
    if (uploadFile.size > 5 * 1024 * 1024) {
      return showStatus('err', 'Image exceeds the 5 MB limit.');
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataBase64 = typeof reader.result === 'string' ? reader.result : '';
      const res = await authFetch('/api/admin/media/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dataBase64,
          mimeType: uploadFile.type,
          albumId: uploadAlbumId || null,
          categoryFolder: uploadFolder,
          year: albYear,
          altText: { en: uploadAltEn, gu: uploadAltGu },
          caption: { en: uploadCaptionEn || uploadAltEn, gu: uploadCaptionGu || uploadAltGu },
          containsIdentifiableMinors: uploadMinors,
          minorConsentVerified: uploadConsent,
        }),
      });
      const json = await res.json();
      if (!res.ok) return showStatus('err', json.error || 'Upload failed.');
      setUploadFile(null);
      setUploadAltEn('');
      setUploadAltGu('');
      setUploadCaptionEn('');
      setUploadCaptionGu('');
      showStatus('ok', 'Image uploaded with EXIF stripped and placed in the Pending Approval queue.');
      await syncAll();
    };
    reader.readAsDataURL(uploadFile);
  };

  const handleMediaReview = async (id: string, decision: 'approve' | 'reject' | 'unpublish') => {
    const res = await authFetch(`/api/admin/media/${id}/review`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, minorConsentVerified: decision === 'approve' }),
    });
    const json = await res.json();
    if (!res.ok) return showStatus('err', json.error || 'Media review failed.');
    showStatus('ok', `Media marked as ${decision}.`);
    await syncAll();
  };

  const handleAddVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/videos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        youtubeUrl: vidUrl,
        title: { en: vidTitleEn, gu: vidTitleGu },
        description: { en: vidDescEn, gu: vidDescGu },
        eventId: vidEventId || null,
        status: session.user?.role === 'editor' ? 'pending_approval' : 'published',
      }),
    });
    const json = await res.json();
    if (!res.ok) return showStatus('err', json.error || 'Could not add YouTube video.');
    setVidUrl('');
    setVidTitleEn('');
    setVidTitleGu('');
    setVidDescEn('');
    setVidDescGu('');
    showStatus('ok', 'YouTube video validated and saved.');
    await syncAll();
  };

  const handleCreateResult = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/results', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        academicYear: resYear,
        grade: resGrade,
        stream: resGrade === 'grade_10' ? 'general' : resStream,
        boardName: 'GSEB',
        studentsAppeared: Number(resAppeared),
        studentsPassed: Number(resPassed),
        distinctionCount: Number(resDistinction),
        firstClassCount: Number(resFirstClass),
        schoolTopperNote: { en: resNoteEn, gu: resNoteGu },
        status: session.user?.role === 'editor' ? 'pending_approval' : 'published',
        verificationStatus: session.user?.role === 'editor' ? 'pending_school_confirmation' : 'verified',
      }),
    });
    const json = await res.json();
    if (!res.ok) return showStatus('err', json.error || 'Could not save board result.');
    setResNoteEn('');
    setResNoteGu('');
    showStatus('ok', 'Board result record saved.');
    await syncAll();
  };

  const handleVerifyResult = async (id: string) => {
    const res = await authFetch(`/api/admin/results/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        verificationStatus: 'verified',
        status: 'published',
      }),
    });
    if (!res.ok) return showStatus('err', 'Could not verify board result.');
    showStatus('ok', 'Board result marked as verified by school office.');
    await syncAll();
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const qualifications = stfQuals
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await authFetch('/api/admin/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: { en: stfNameEn, gu: stfNameGu },
        designation: { en: stfRoleEn, gu: stfRoleGu },
        department: { en: stfDeptEn, gu: stfDeptGu },
        qualifications,
        qualificationsVerified: stfQualsVerified,
        biography: { en: stfBioEn, gu: stfBioGu },
        status: session.user?.role === 'editor' ? 'pending_approval' : 'published',
      }),
    });
    const json = await res.json();
    if (!res.ok) return showStatus('err', json.error || 'Could not save staff profile.');
    setStfNameEn('');
    setStfNameGu('');
    setStfRoleEn('');
    setStfRoleGu('');
    setStfQuals('');
    setStfBioEn('');
    setStfBioGu('');
    showStatus('ok', 'Staff profile saved.');
    await syncAll();
  };

  const handleApproveStaff = async (id: string, approve: boolean) => {
    const res = await authFetch(`/api/admin/staff/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: approve ? 'published' : 'draft',
        approvalStatus: approve ? 'approved' : 'pending',
      }),
    });
    if (!res.ok) return showStatus('err', 'Staff update failed.');
    showStatus('ok', approve ? 'Staff profile approved and published.' : 'Staff profile unpublished.');
    await syncAll();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contact: {
          phone: setPhone || null,
          email: setEmail || null,
          officeHours: setHoursEn || setHoursGu ? { en: setHoursEn, gu: setHoursGu } : null,
        },
        about: {
          leadershipMessageApproved: setLeaderApproved,
          leadershipMessage: { en: setLeaderMsgEn, gu: setLeaderMsgGu },
          leadershipAuthor: { en: setLeaderAuthorEn, gu: setLeaderAuthorGu },
        },
      }),
    });
    const json = await res.json();
    if (!res.ok) return showStatus('err', json.error || 'Could not update settings.');
    showStatus('ok', 'School settings saved.');
    await syncAll();
  };

  const handleCreateAdminUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: newUserEmail,
        displayName: newUserName,
        password: newUserPass,
        role: newUserRole,
      }),
    });
    const json = await res.json();
    if (!res.ok) return showStatus('err', json.error || 'Could not create user.');
    setNewUserEmail('');
    setNewUserName('');
    setNewUserPass('');
    showStatus('ok', 'Admin account created.');
    await syncAll();
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-ink-muted">
        {t('common.loading')}
      </div>
    );
  }

  // Unauthenticated Gate: First-run Super Admin Setup OR Server-Backed Login
  if (!session.authenticated || !session.user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 sm:px-6">
        <div className="rounded-md border border-line bg-surface-elevated p-6 sm:p-8">
          <div className="flex items-center gap-2.5 text-accent">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <span className="text-xs font-semibold">{t('admin.title')}</span>
          </div>

          <h1 className="mt-3 font-serif text-2xl font-semibold text-ink">
            {session.setupRequired ? t('admin.setupTitle') : t('admin.signInTitle')}
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            {session.setupRequired ? t('admin.setupDescription') : t('admin.devEnvironmentBanner')}
          </p>

          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
            {session.setupRequired && (
              <div>
                <label htmlFor="admin-name" className="block text-sm font-medium text-ink">
                  {t('admin.nameLabel')}
                </label>
                <input
                  id="admin-name"
                  type="text"
                  required
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3.5 py-2.5 text-sm text-ink"
                />
              </div>
            )}

            <div>
              <label htmlFor="admin-email" className="block text-sm font-medium text-ink">
                {t('admin.emailLabel')}
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3.5 py-2.5 text-sm text-ink"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-sm font-medium text-ink">
                {t('admin.passwordLabel')}
              </label>
              <input
                id="admin-password"
                type="password"
                required
                minLength={10}
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3.5 py-2.5 text-sm text-ink"
              />
            </div>

            {feedback && (
              <div
                role="alert"
                className={`rounded-md border px-4 py-3 text-sm ${
                  feedback.type === 'err'
                    ? 'border-red-500/40 bg-red-500/10 text-ink'
                    : 'border-accent/40 bg-accent-soft text-ink'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full min-h-[44px] rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-accent-contrast transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {session.setupRequired ? t('admin.createAdminButton') : t('admin.signInButton')}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const canPublish = session.user.role === 'super_admin' || session.user.role === 'content_admin';
  const isSuperAdmin = session.user.role === 'super_admin';
  const liveYoutubePreview = vidUrl ? parseYouTubeInput(vidUrl) : null;

  const tabs: Array<{ id: AdminTab; label: string; visible: boolean }> = [
    { id: 'overview', label: t('admin.tabs.overview'), visible: true },
    { id: 'events', label: t('admin.tabs.events'), visible: true },
    { id: 'notices', label: t('admin.tabs.notices'), visible: true },
    { id: 'gallery', label: t('admin.tabs.gallery'), visible: true },
    { id: 'videos', label: t('admin.tabs.videos'), visible: true },
    { id: 'results', label: t('admin.tabs.results'), visible: true },
    { id: 'staff', label: t('admin.tabs.staff'), visible: true },
    { id: 'settings', label: t('admin.tabs.settings'), visible: canPublish },
    { id: 'users', label: t('admin.tabs.users'), visible: true },
    { id: 'inquiries', label: t('admin.tabs.inquiries'), visible: canPublish },
  ];

  const pendingMediaCount = adminData?.media.filter((m) => m.approvalStatus === 'pending').length || 0;
  const pendingStaffCount = adminData?.staff.filter((s) => s.approvalStatus === 'pending').length || 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Top Admin Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-line pb-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-ink">{t('admin.title')}</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {session.user.displayName} ({session.user.email}) ·{' '}
            <strong className="font-medium text-accent">
              {t(`admin.roles.${session.user.role}`)}
            </strong>
          </p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex min-h-[42px] items-center gap-2 self-start rounded-md border border-line-strong bg-surface-elevated px-4 py-2 text-sm font-medium text-ink hover:bg-surface sm:self-auto"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>{t('admin.signOutButton')}</span>
        </button>
      </header>

      {/* Environment & Role Transparency Notice */}
      <div className="mt-5 space-y-2">
        <p className="rounded-md border border-line bg-surface px-4 py-3 text-xs leading-relaxed text-ink-muted">
          {t('admin.devEnvironmentBanner')}
        </p>
        {!canPublish && (
          <p className="rounded-md border border-heritage/40 bg-heritage-soft px-4 py-3 text-xs text-ink">
            {t('admin.editorApprovalNote')}
          </p>
        )}
      </div>

      {/* Status Toast */}
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`mt-4 flex items-center justify-between rounded-md border px-4 py-3 text-sm ${
            feedback.type === 'err'
              ? 'border-red-500/40 bg-red-500/10 text-ink'
              : 'border-accent/40 bg-accent-soft text-ink'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-medium underline"
          >
            {t('common.close')}
          </button>
        </div>
      )}

      {/* Tab Bar */}
      <nav aria-label="Admin sections" className="mt-6 flex flex-wrap gap-1.5 border-b border-line pb-3">
        {tabs
          .filter((tab) => tab.visible)
          .map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] whitespace-nowrap rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'bg-accent text-accent-contrast'
                  : 'text-ink-muted hover:bg-surface hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
      </nav>

      {/* Tab Panels */}
      {!adminData ? (
        <div className="py-12 text-sm text-ink-muted">{t('common.loading')}</div>
      ) : (
        <div className="mt-8">
          {/* OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-8">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="rounded-md border border-line bg-surface-elevated p-5">
                  <p className="text-xs text-ink-subtle">{t('admin.tabs.events')}</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">
                    {adminData.events.length}
                  </p>
                </div>
                <div className="rounded-md border border-line bg-surface-elevated p-5">
                  <p className="text-xs text-ink-subtle">{t('admin.tabs.notices')}</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">
                    {adminData.notices.length}
                  </p>
                </div>
                <div className="rounded-md border border-line bg-surface-elevated p-5">
                  <p className="text-xs text-ink-subtle">Media Pending Approval</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-heritage">
                    {pendingMediaCount}
                  </p>
                </div>
                <div className="rounded-md border border-line bg-surface-elevated p-5">
                  <p className="text-xs text-ink-subtle">Staff Pending Approval</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-heritage">
                    {pendingStaffCount}
                  </p>
                </div>
              </div>

              <div className="rounded-md border border-line bg-surface-elevated p-6">
                <h2 className="font-serif text-lg font-semibold text-ink">Recent Audit Trail</h2>
                {adminData.auditLogs.length === 0 ? (
                  <p className="mt-3 text-sm text-ink-muted">No audit events recorded yet.</p>
                ) : (
                  <ul className="mt-4 divide-y divide-line text-xs">
                    {adminData.auditLogs.slice(0, 12).map((log) => (
                      <li key={log.id} className="flex flex-col justify-between gap-1 py-2.5 sm:flex-row">
                        <span className="text-ink">
                          <strong className="font-medium">{log.action}</strong> — {log.summary}
                        </span>
                        <span className="font-mono tabular-nums text-ink-subtle">
                          {log.actorEmail} · {log.timestamp.slice(0, 19).replace('T', ' ')}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* EVENTS MANAGER */}
          {activeTab === 'events' && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <form
                onSubmit={handleCreateEvent}
                className="space-y-4 rounded-md border border-line bg-surface-elevated p-6 lg:col-span-5"
              >
                <h2 className="font-serif text-lg font-semibold text-ink">
                  {t('admin.addNew')} — {t('admin.tabs.events')}
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="date"
                    required
                    value={evtDate}
                    onChange={(e) => setEvtDate(e.target.value)}
                    className="rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                  <select
                    value={evtCategory}
                    onChange={(e) => setEvtCategory(e.target.value as EventCategory)}
                    className="rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  >
                    {['annual_day', 'sports_day', 'cultural', 'festivals', 'science_exhibition', 'book_fair', 'seminar', 'competition', 'school_trip', 'alumni', 'community', 'other'].map((c) => (
                      <option key={c} value={c}>{t(`events.categories.${c}`)}</option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  required
                  placeholder={`${t('admin.englishFields')} — Title`}
                  value={evtTitleEn}
                  onChange={(e) => setEvtTitleEn(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <input
                  type="text"
                  placeholder={`${t('admin.gujaratiFields')} — શીર્ષક`}
                  value={evtTitleGu}
                  onChange={(e) => setEvtTitleGu(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <textarea
                  rows={3}
                  placeholder={`${t('admin.englishFields')} — Description`}
                  value={evtDescEn}
                  onChange={(e) => setEvtDescEn(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <textarea
                  rows={3}
                  placeholder={`${t('admin.gujaratiFields')} — વિગત`}
                  value={evtDescGu}
                  onChange={(e) => setEvtDescGu(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    placeholder="Venue (EN)"
                    value={evtVenueEn}
                    onChange={(e) => setEvtVenueEn(e.target.value)}
                    className="rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                  <input
                    type="text"
                    placeholder="સ્થળ (GU)"
                    value={evtVenueGu}
                    onChange={(e) => setEvtVenueGu(e.target.value)}
                    className="rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                </div>
                <select
                  value={evtStatus}
                  onChange={(e) => setEvtStatus(e.target.value as PublicationStatus)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                >
                  <option value="draft">{t('admin.statusLabels.draft')}</option>
                  {canPublish && <option value="published">{t('admin.statusLabels.published')}</option>}
                </select>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewModal({
                        title: evtTitleEn || '(Untitled Event)',
                        enBody: `${evtTitleEn}\n\n${evtDescEn}`,
                        guBody: `${evtTitleGu}\n\n${evtDescGu}`,
                      })
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-line-strong px-3.5 py-2 text-sm text-ink hover:bg-surface"
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    <span>{t('admin.preview')}</span>
                  </button>
                  <button
                    type="submit"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-contrast hover:bg-accent-hover"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{t('admin.save')}</span>
                  </button>
                </div>
              </form>

              <div className="space-y-3 lg:col-span-7">
                {adminData.events.map((evt) => (
                  <div
                    key={evt.id}
                    className="flex flex-col justify-between gap-3 rounded-md border border-line bg-surface-elevated p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-xs text-ink-subtle tabular-nums">
                        {formatSchoolDate(evt.eventDate, language)} ·{' '}
                        {t(`admin.statusLabels.${evt.status}`)}
                      </p>
                      <p className="mt-0.5 font-medium text-ink">
                        {resolveBilingual(evt.title, language).text}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {canPublish && evt.status !== 'published' && (
                        <button
                          type="button"
                          onClick={() => void handleUpdateEventStatus(evt.id, 'published')}
                          className="rounded border border-accent px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-accent-soft"
                        >
                          {t('admin.publish')}
                        </button>
                      )}
                      {canPublish && evt.status === 'published' && (
                        <button
                          type="button"
                          onClick={() => void handleUpdateEventStatus(evt.id, 'draft')}
                          className="rounded border border-line-strong px-2.5 py-1.5 text-xs text-ink-muted hover:text-ink"
                        >
                          {t('admin.unpublish')}
                        </button>
                      )}
                      {canPublish && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              title: evt.title.en,
                              endpoint: `/api/admin/events/${evt.id}`,
                            })
                          }
                          aria-label={t('admin.delete')}
                          className="rounded border border-line p-1.5 text-ink-muted hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* NOTICES MANAGER */}
          {activeTab === 'notices' && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <form
                onSubmit={handleCreateNotice}
                className="space-y-4 rounded-md border border-line bg-surface-elevated p-6 lg:col-span-5"
              >
                <h2 className="font-serif text-lg font-semibold text-ink">
                  {t('admin.addNew')} — {t('admin.tabs.notices')}
                </h2>
                <select
                  value={notCategory}
                  onChange={(e) => setNotCategory(e.target.value as NoticeCategory)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                >
                  {['announcement', 'holiday', 'examination', 'event', 'parent_communication', 'circular', 'deadline'].map((c) => (
                    <option key={c} value={c}>{t(`notices.categories.${c}`)}</option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Title (EN)"
                  value={notTitleEn}
                  onChange={(e) => setNotTitleEn(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <input
                  type="text"
                  placeholder="શીર્ષક (GU)"
                  value={notTitleGu}
                  onChange={(e) => setNotTitleGu(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <textarea
                  rows={3}
                  placeholder="Description (EN)"
                  value={notDescEn}
                  onChange={(e) => setNotDescEn(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <textarea
                  rows={3}
                  placeholder="વિગત (GU)"
                  value={notDescGu}
                  onChange={(e) => setNotDescGu(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <div className="flex items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={notPinned}
                      onChange={(e) => setNotPinned(e.target.checked)}
                    />
                    <span>{t('notices.pinned')}</span>
                  </label>
                  <input
                    type="date"
                    value={notExpiry}
                    onChange={(e) => setNotExpiry(e.target.value)}
                    aria-label={t('notices.validUntil')}
                    className="rounded-md border border-line-strong bg-canvas px-2.5 py-1.5 text-xs text-ink"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-contrast hover:bg-accent-hover"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{t('admin.save')}</span>
                </button>
              </form>

              <div className="space-y-3 lg:col-span-7">
                {adminData.notices.map((n) => (
                  <div
                    key={n.id}
                    className="flex flex-col justify-between gap-3 rounded-md border border-line bg-surface-elevated p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-xs text-ink-subtle tabular-nums">
                        {formatSchoolDate(n.publishedDate, language)} ·{' '}
                        {t(`admin.statusLabels.${n.status}`)} · {n.approvalStatus}
                      </p>
                      <p className="mt-0.5 font-medium text-ink">
                        {resolveBilingual(n.title, language).text}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {canPublish && (n.status !== 'published' || n.approvalStatus !== 'approved') && (
                        <button
                          type="button"
                          onClick={() => void handleApproveNotice(n.id, 'published')}
                          className="rounded border border-accent px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-accent-soft"
                        >
                          {t('admin.approve')}
                        </button>
                      )}
                      {canPublish && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              title: n.title.en,
                              endpoint: `/api/admin/notices/${n.id}`,
                            })
                          }
                          aria-label={t('admin.delete')}
                          className="rounded border border-line p-1.5 text-ink-muted hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ALBUMS & MEDIA UPLOAD + APPROVAL WORKFLOW */}
          {activeTab === 'gallery' && (
            <div className="space-y-10">
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
                {/* Upload Image Form */}
                <form
                  onSubmit={handleMediaUpload}
                  className="space-y-4 rounded-md border border-line bg-surface-elevated p-6"
                >
                  <h2 className="font-serif text-lg font-semibold text-ink">
                    Upload Photograph (EXIF-Stripped, Approval Required)
                  </h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <select
                      value={uploadAlbumId}
                      onChange={(e) => setUploadAlbumId(e.target.value)}
                      className="rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                    >
                      <option value="">No specific album</option>
                      {adminData.albums.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title.en} ({a.academicYear})
                        </option>
                      ))}
                    </select>
                    <select
                      value={uploadFolder}
                      onChange={(e) => setUploadFolder(e.target.value)}
                      className="rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                    >
                      <option value="campus">school-media/campus/</option>
                      <option value="annual-day">school-media/events/annual-day/</option>
                      <option value="sports-day">school-media/events/sports-day/</option>
                      <option value="independence-day">school-media/events/independence-day/</option>
                      <option value="staff">school-media/staff/</option>
                    </select>
                  </div>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    required
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Descriptive Alt Text (EN) — required for accessibility"
                    value={uploadAltEn}
                    onChange={(e) => setUploadAltEn(e.target.value)}
                    className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                  <input
                    type="text"
                    placeholder="વૈકલ્પિક લખાણ / Alt Text (GU)"
                    value={uploadAltGu}
                    onChange={(e) => setUploadAltGu(e.target.value)}
                    className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                  <input
                    type="text"
                    placeholder="Caption (EN)"
                    value={uploadCaptionEn}
                    onChange={(e) => setUploadCaptionEn(e.target.value)}
                    className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                  <input
                    type="text"
                    placeholder="કેપ્શન (GU)"
                    value={uploadCaptionGu}
                    onChange={(e) => setUploadCaptionGu(e.target.value)}
                    className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                  <div className="space-y-2 rounded-md border border-line bg-surface p-3 text-xs text-ink-muted">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={uploadMinors}
                        onChange={(e) => setUploadMinors(e.target.checked)}
                      />
                      <span>Photograph contains identifiable students / minors</span>
                    </label>
                    {uploadMinors && (
                      <label className="flex items-center gap-2 font-medium text-ink">
                        <input
                          type="checkbox"
                          checked={uploadConsent}
                          onChange={(e) => setUploadConsent(e.target.checked)}
                        />
                        <span>School safeguarding permission verified (no student names attached)</span>
                      </label>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-contrast hover:bg-accent-hover"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>Upload to Approval Queue</span>
                  </button>
                </form>

                {/* Create Album Form */}
                <form
                  onSubmit={handleCreateAlbum}
                  className="space-y-4 rounded-md border border-line bg-surface-elevated p-6"
                >
                  <h2 className="font-serif text-lg font-semibold text-ink">Create Photo Album</h2>
                  <input
                    type="text"
                    required
                    placeholder="Album Title (EN)"
                    value={albTitleEn}
                    onChange={(e) => setAlbTitleEn(e.target.value)}
                    className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                  <input
                    type="text"
                    placeholder="આલ્બમ શીર્ષક (GU)"
                    value={albTitleGu}
                    onChange={(e) => setAlbTitleGu(e.target.value)}
                    className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                  <div className="grid grid-cols-3 gap-3">
                    <input
                      type="text"
                      placeholder="2026-27"
                      value={albAcademicYear}
                      onChange={(e) => setAlbAcademicYear(e.target.value)}
                      className="rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                    />
                    <input
                      type="number"
                      value={albYear}
                      onChange={(e) => setAlbYear(Number(e.target.value))}
                      className="rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                    />
                    <select
                      value={albCategory}
                      onChange={(e) => setAlbCategory(e.target.value as EventCategory)}
                      className="rounded-md border border-line-strong bg-canvas px-2 py-2 text-sm text-ink"
                    >
                      {['annual_day', 'sports_day', 'cultural', 'festivals', 'science_exhibition', 'alumni', 'other'].map((c) => (
                        <option key={c} value={c}>{t(`events.categories.${c}`)}</option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-contrast hover:bg-accent-hover"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Create Album</span>
                  </button>
                </form>
              </div>

              {/* Media Review Queue & Library */}
              <div>
                <h2 className="font-serif text-xl font-semibold text-ink">
                  Media Assets & Approval Queue
                </h2>
                <div className="mt-4 space-y-3">
                  {adminData.media.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-col justify-between gap-4 rounded-md border border-line bg-surface-elevated p-4 sm:flex-row sm:items-center"
                    >
                      <div>
                        <p className="font-mono text-xs text-ink-subtle">
                          {m.optimizedKey} · {m.approvalStatus} · {m.status}
                          {m.exifStripped ? ' · EXIF stripped' : ''}
                        </p>
                        <p className="mt-1 text-sm font-medium text-ink">
                          {resolveBilingual(m.caption, language).text}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {canPublish && m.approvalStatus !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => void handleMediaReview(m.id, 'approve')}
                            className="inline-flex items-center gap-1 rounded border border-accent px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent-soft"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t('admin.approve')}</span>
                          </button>
                        )}
                        {canPublish && m.approvalStatus === 'approved' && m.storageDriver !== 'placeholder' && (
                          <button
                            type="button"
                            onClick={() => void handleMediaReview(m.id, 'unpublish')}
                            className="rounded border border-line-strong px-2.5 py-1.5 text-xs text-ink-muted hover:text-ink"
                          >
                            {t('admin.unpublish')}
                          </button>
                        )}
                        {canPublish && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({
                                title: m.optimizedKey,
                                endpoint: `/api/admin/media/${m.id}`,
                              })
                            }
                            aria-label={t('admin.delete')}
                            className="rounded border border-line p-1.5 text-ink-muted hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* YOUTUBE VIDEOS MANAGER */}
          {activeTab === 'videos' && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <form
                onSubmit={handleAddVideo}
                className="space-y-4 rounded-md border border-line bg-surface-elevated p-6 lg:col-span-5"
              >
                <h2 className="font-serif text-lg font-semibold text-ink">Add YouTube Video</h2>
                <input
                  type="text"
                  required
                  placeholder="YouTube URL, youtu.be, Shorts, Playlist, or 11-char ID"
                  value={vidUrl}
                  onChange={(e) => setVidUrl(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                {liveYoutubePreview && (
                  <p
                    className={`rounded border px-3 py-2 font-mono text-xs ${
                      liveYoutubePreview.valid
                        ? 'border-accent/40 bg-accent-soft text-ink'
                        : 'border-red-500/40 bg-red-500/10 text-ink'
                    }`}
                  >
                    {liveYoutubePreview.valid
                      ? `Valid ${liveYoutubePreview.type} · ID: ${liveYoutubePreview.id}`
                      : liveYoutubePreview.error}
                  </p>
                )}
                <input
                  type="text"
                  required
                  placeholder="Video Title (EN)"
                  value={vidTitleEn}
                  onChange={(e) => setVidTitleEn(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <input
                  type="text"
                  placeholder="વિડિઓ શીર્ષક (GU)"
                  value={vidTitleGu}
                  onChange={(e) => setVidTitleGu(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <textarea
                  rows={2}
                  placeholder="Description (EN)"
                  value={vidDescEn}
                  onChange={(e) => setVidDescEn(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <textarea
                  rows={2}
                  placeholder="વિગત (GU)"
                  value={vidDescGu}
                  onChange={(e) => setVidDescGu(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <select
                  value={vidEventId}
                  onChange={(e) => setVidEventId(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                >
                  <option value="">Optional: Link to event</option>
                  {adminData.events.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.title.en}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-contrast hover:bg-accent-hover"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{t('admin.save')}</span>
                </button>
              </form>

              <div className="space-y-3 lg:col-span-7">
                {adminData.videos.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-3 rounded-md border border-line bg-surface-elevated p-4"
                  >
                    <div>
                      <p className="font-mono text-xs text-ink-subtle">
                        {v.videoType} · {v.youtubeId || 'channel-ref'} · {v.status}
                      </p>
                      <p className="mt-0.5 font-medium text-ink">
                        {resolveBilingual(v.title, language).text}
                      </p>
                    </div>
                    {canPublish && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDelete({
                            title: v.title.en,
                            endpoint: `/api/admin/videos/${v.id}`,
                          })
                        }
                        aria-label={t('admin.delete')}
                        className="rounded border border-line p-1.5 text-ink-muted hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* BOARD RESULTS MANAGER (GRADE 10 & 12) */}
          {activeTab === 'results' && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <form
                onSubmit={handleCreateResult}
                className="space-y-4 rounded-md border border-line bg-surface-elevated p-6 lg:col-span-5"
              >
                <h2 className="font-serif text-lg font-semibold text-ink">
                  {t('admin.addNew')} — {t('admin.tabs.results')}
                </h2>
                <div className="grid grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="2025-26"
                    value={resYear}
                    onChange={(e) => setResYear(e.target.value)}
                    className="rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                  <select
                    value={resGrade}
                    onChange={(e) => {
                      const next = e.target.value as BoardGrade;
                      setResGrade(next);
                      if (next === 'grade_10') setResStream('general');
                      else if (resStream === 'general') setResStream('science');
                    }}
                    className="rounded-md border border-line-strong bg-canvas px-2 py-2 text-sm text-ink"
                  >
                    <option value="grade_10">{t('results.grade_10')}</option>
                    <option value="grade_12">{t('results.grade_12')}</option>
                  </select>
                  <select
                    value={resGrade === 'grade_10' ? 'general' : resStream}
                    disabled={resGrade === 'grade_10'}
                    onChange={(e) => setResStream(e.target.value as BoardStream)}
                    className="rounded-md border border-line-strong bg-canvas px-2 py-2 text-sm text-ink disabled:opacity-60"
                  >
                    {resGrade === 'grade_10' ? (
                      <option value="general">{t('results.stream_general')}</option>
                    ) : (
                      <>
                        <option value="science">{t('results.stream_science')}</option>
                        <option value="commerce">{t('results.stream_commerce')}</option>
                        <option value="arts">{t('results.stream_arts')}</option>
                      </>
                    )}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-ink-subtle">{t('results.colAppeared')}</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={resAppeared}
                      onChange={(e) => setResAppeared(Number(e.target.value))}
                      className="mt-1 w-full rounded-md border border-line-strong bg-canvas px-3 py-2 font-mono text-sm text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-ink-subtle">{t('results.colPassed')}</label>
                    <input
                      type="number"
                      min={0}
                      max={resAppeared}
                      required
                      value={resPassed}
                      onChange={(e) => setResPassed(Number(e.target.value))}
                      className="mt-1 w-full rounded-md border border-line-strong bg-canvas px-3 py-2 font-mono text-sm text-ink"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-ink-subtle">{t('results.colDistinction')}</label>
                    <input
                      type="number"
                      min={0}
                      max={resPassed}
                      value={resDistinction}
                      onChange={(e) => setResDistinction(Number(e.target.value))}
                      className="mt-1 w-full rounded-md border border-line-strong bg-canvas px-3 py-2 font-mono text-sm text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-ink-subtle">{t('results.colFirstClass')}</label>
                    <input
                      type="number"
                      min={0}
                      max={resPassed}
                      value={resFirstClass}
                      onChange={(e) => setResFirstClass(Number(e.target.value))}
                      className="mt-1 w-full rounded-md border border-line-strong bg-canvas px-3 py-2 font-mono text-sm text-ink"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Highlights / Remarks (EN)"
                  value={resNoteEn}
                  onChange={(e) => setResNoteEn(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <input
                  type="text"
                  placeholder="વિશેષ નોંધ (GU)"
                  value={resNoteGu}
                  onChange={(e) => setResNoteGu(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-contrast hover:bg-accent-hover"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{t('admin.save')}</span>
                </button>
              </form>

              <div className="space-y-3 lg:col-span-7">
                {(adminData.results || []).map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-col justify-between gap-3 rounded-md border border-line bg-surface-elevated p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="font-mono text-xs tabular-nums text-ink-subtle">
                        {r.academicYear} · {t(`results.${r.grade}`)} · {t(`results.stream_${r.stream}`)} ·{' '}
                        {r.passPercentage.toFixed(2)}% ({r.studentsPassed}/{r.studentsAppeared})
                      </p>
                      <p className="mt-1 text-xs text-ink-muted">
                        {resolveBilingual(r.schoolTopperNote, language).text}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-ink-subtle">
                        {r.verificationStatus === 'verified' && !r.isSampleData
                          ? t('results.verifiedTag')
                          : t('results.sampleTag')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {canPublish && (r.verificationStatus !== 'verified' || r.isSampleData) && (
                        <button
                          type="button"
                          onClick={() => void handleVerifyResult(r.id)}
                          className="rounded border border-accent px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-accent-soft"
                        >
                          {t('admin.approve')}
                        </button>
                      )}
                      {canPublish && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              title: `${r.academicYear} ${r.grade} (${r.stream})`,
                              endpoint: `/api/admin/results/${r.id}`,
                            })
                          }
                          aria-label={t('admin.delete')}
                          className="rounded border border-line p-1.5 text-ink-muted hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STAFF DIRECTORY MANAGER */}
          {activeTab === 'staff' && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <form
                onSubmit={handleCreateStaff}
                className="space-y-4 rounded-md border border-line bg-surface-elevated p-6 lg:col-span-5"
              >
                <h2 className="font-serif text-lg font-semibold text-ink">Add Staff Member</h2>
                <input
                  type="text"
                  required
                  placeholder="Full Name (EN)"
                  value={stfNameEn}
                  onChange={(e) => setStfNameEn(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <input
                  type="text"
                  placeholder="પૂરું નામ (GU)"
                  value={stfNameGu}
                  onChange={(e) => setStfNameGu(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <input
                  type="text"
                  required
                  placeholder="Official Role / Designation (EN)"
                  value={stfRoleEn}
                  onChange={(e) => setStfRoleEn(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <input
                  type="text"
                  placeholder="હોદ્દો (GU)"
                  value={stfRoleGu}
                  onChange={(e) => setStfRoleGu(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Department (EN)"
                    value={stfDeptEn}
                    onChange={(e) => setStfDeptEn(e.target.value)}
                    className="rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                  <input
                    type="text"
                    placeholder="વિભાગ (GU)"
                    value={stfDeptGu}
                    onChange={(e) => setStfDeptGu(e.target.value)}
                    className="rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Verified Qualifications (comma-separated, e.g. M.Sc., B.Ed.)"
                  value={stfQuals}
                  onChange={(e) => setStfQuals(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                {canPublish && (
                  <label className="flex items-center gap-2 text-xs text-ink">
                    <input
                      type="checkbox"
                      checked={stfQualsVerified}
                      onChange={(e) => setStfQualsVerified(e.target.checked)}
                    />
                    <span>Qualifications officially verified against school office records</span>
                  </label>
                )}
                <textarea
                  rows={2}
                  placeholder="Short Professional Biography (EN)"
                  value={stfBioEn}
                  onChange={(e) => setStfBioEn(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <textarea
                  rows={2}
                  placeholder="વ્યાવસાયિક પરિચય (GU)"
                  value={stfBioGu}
                  onChange={(e) => setStfBioGu(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-contrast hover:bg-accent-hover"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{t('admin.save')}</span>
                </button>
              </form>

              <div className="space-y-3 lg:col-span-7">
                {adminData.staff.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col justify-between gap-3 rounded-md border border-line bg-surface-elevated p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-xs text-ink-subtle">
                        {s.department.en} · {s.approvalStatus} · {s.status}
                      </p>
                      <p className="mt-0.5 font-medium text-ink">
                        {resolveBilingual(s.fullName, language).text}
                      </p>
                      <p className="text-xs text-ink-muted">{resolveBilingual(s.designation, language).text}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {canPublish && (s.approvalStatus !== 'approved' || s.status !== 'published') && (
                        <button
                          type="button"
                          onClick={() => void handleApproveStaff(s.id, true)}
                          className="rounded border border-accent px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-accent-soft"
                        >
                          {t('admin.approve')}
                        </button>
                      )}
                      {canPublish && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              title: s.fullName.en,
                              endpoint: `/api/admin/staff/${s.id}`,
                            })
                          }
                          aria-label={t('admin.delete')}
                          className="rounded border border-line p-1.5 text-ink-muted hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SCHOOL SETTINGS */}
          {activeTab === 'settings' && canPublish && (
            <form
              onSubmit={handleSaveSettings}
              className="max-w-3xl space-y-6 rounded-md border border-line bg-surface-elevated p-6"
            >
              <h2 className="font-serif text-xl font-semibold text-ink">
                Official Contact Details & Leadership Welcome Message
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-ink-subtle">
                    Official School Office Telephone
                  </label>
                  <input
                    type="text"
                    value={setPhone}
                    onChange={(e) => setSetPhone(e.target.value)}
                    placeholder="+91 2692 ..."
                    className="mt-1 w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-subtle">
                    Official School Email
                  </label>
                  <input
                    type="email"
                    value={setEmail}
                    onChange={(e) => setSetEmail(e.target.value)}
                    placeholder="office@school-domain.org"
                    className="mt-1 w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <input
                  type="text"
                  value={setHoursEn}
                  onChange={(e) => setSetHoursEn(e.target.value)}
                  placeholder="Office Hours (EN)"
                  className="rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <input
                  type="text"
                  value={setHoursGu}
                  onChange={(e) => setSetHoursGu(e.target.value)}
                  placeholder="કાર્યાલય સમય (GU)"
                  className="rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
              </div>

              <div className="space-y-3 border-t border-line pt-5">
                <label className="flex items-center gap-2 text-sm font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={setLeaderApproved}
                    onChange={(e) => setSetLeaderApproved(e.target.checked)}
                  />
                  <span>Publish approved Leadership Welcome Message on Homepage</span>
                </label>
                <textarea
                  rows={3}
                  value={setLeaderMsgEn}
                  onChange={(e) => setSetLeaderMsgEn(e.target.value)}
                  placeholder="Welcome Message (EN)"
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <textarea
                  rows={3}
                  value={setLeaderMsgGu}
                  onChange={(e) => setSetLeaderMsgGu(e.target.value)}
                  placeholder="સ્વાગત સંદેશ (GU)"
                  className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <input
                    type="text"
                    value={setLeaderAuthorEn}
                    onChange={(e) => setSetLeaderAuthorEn(e.target.value)}
                    placeholder="Author & Title (EN)"
                    className="rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                  <input
                    type="text"
                    value={setLeaderAuthorGu}
                    onChange={(e) => setSetLeaderAuthorGu(e.target.value)}
                    placeholder="લેખક અને હોદ્દો (GU)"
                    className="rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex min-h-[42px] items-center rounded-md bg-accent px-5 py-2 text-sm font-medium text-accent-contrast hover:bg-accent-hover"
              >
                {t('admin.save')}
              </button>
            </form>
          )}

          {/* USERS & AUDIT */}
          {activeTab === 'users' && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              {isSuperAdmin && (
                <form
                  onSubmit={handleCreateAdminUser}
                  className="space-y-4 rounded-md border border-line bg-surface-elevated p-6 lg:col-span-5"
                >
                  <h2 className="font-serif text-lg font-semibold text-ink">
                    Create Administrator / Editor Account
                  </h2>
                  <input
                    type="text"
                    required
                    placeholder="Display Name"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                  <input
                    type="email"
                    required
                    placeholder="Email"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                  <input
                    type="password"
                    required
                    minLength={10}
                    placeholder="Password (min 10 chars)"
                    value={newUserPass}
                    onChange={(e) => setNewUserPass(e.target.value)}
                    className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  />
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as AdminRole)}
                    className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                  >
                    <option value="editor">{t('admin.roles.editor')}</option>
                    <option value="content_admin">{t('admin.roles.content_admin')}</option>
                    <option value="super_admin">{t('admin.roles.super_admin')}</option>
                  </select>
                  <button
                    type="submit"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-contrast hover:bg-accent-hover"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Add Account</span>
                  </button>

                  <div className="border-t border-line pt-4">
                    <h3 className="text-xs font-semibold text-ink-subtle">Registered Accounts</h3>
                    <ul className="mt-2 divide-y divide-line text-xs">
                      {adminData.users.map((u) => (
                        <li key={u.id} className="flex items-center justify-between py-2">
                          <div>
                            <p className="font-medium text-ink">{u.displayName}</p>
                            <p className="text-ink-subtle">
                              {u.email} · {t(`admin.roles.${u.role}`)}
                            </p>
                          </div>
                          {u.id !== session.user?.id && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  title: u.email,
                                  endpoint: `/api/admin/users/${u.id}`,
                                })
                              }
                              aria-label={t('admin.delete')}
                              className="p-1 text-ink-muted hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </form>
              )}

              <div
                className={`rounded-md border border-line bg-surface-elevated p-6 ${
                  isSuperAdmin ? 'lg:col-span-7' : 'lg:col-span-12'
                }`}
              >
                <h2 className="font-serif text-lg font-semibold text-ink">Audit Log</h2>
                <ul className="mt-4 divide-y divide-line text-xs">
                  {adminData.auditLogs.map((log) => (
                    <li key={log.id} className="py-2.5">
                      <p className="font-medium text-ink">
                        {log.action} — {log.summary}
                      </p>
                      <p className="mt-0.5 font-mono tabular-nums text-ink-subtle">
                        {log.actorEmail} ({log.actorRole}) · {log.timestamp}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* INQUIRIES */}
          {activeTab === 'inquiries' && canPublish && (
            <div className="space-y-3">
              {adminData.contactSubmissions.length === 0 ? (
                <p className="rounded-md border border-line bg-surface-elevated p-8 text-center text-sm text-ink-muted">
                  No contact form inquiries received yet.
                </p>
              ) : (
                adminData.contactSubmissions.map((inq) => (
                  <div
                    key={inq.id}
                    className="rounded-md border border-line bg-surface-elevated p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-subtle tabular-nums">
                      <span>
                        {inq.senderName} ({inq.senderEmail}
                        {inq.senderPhone ? `, ${inq.senderPhone}` : ''}) · {inq.createdAt.slice(0, 10)}
                      </span>
                      <span className="font-semibold text-accent">{inq.status}</span>
                    </div>
                    <p className="mt-1.5 font-serif text-base font-semibold text-ink">
                      {inq.subject}
                    </p>
                    <p className="mt-1 text-sm text-ink-muted">{inq.message}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Bilingual Preview Modal */}
      {previewModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-2xl rounded-md border border-line bg-surface-elevated p-6">
            <h2 className="font-serif text-xl font-semibold text-ink">
              {t('admin.preview')}: {previewModal.title}
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded border border-line bg-canvas p-4">
                <p className="text-xs font-semibold text-ink-subtle">{t('admin.englishFields')}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-ink">{previewModal.enBody}</p>
              </div>
              <div className="rounded border border-line bg-canvas p-4" lang="gu">
                <p className="text-xs font-semibold text-ink-subtle">{t('admin.gujaratiFields')}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-ink">
                  {previewModal.guBody || t('site.fallbackLanguageNote')}
                </p>
              </div>
            </div>
            <div className="mt-6 text-right">
              <button
                type="button"
                onClick={() => setPreviewModal(null)}
                className="min-h-[40px] rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-contrast"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Destructive Action Confirmation Dialog */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-md rounded-md border border-line bg-surface-elevated p-6">
            <h2 className="font-serif text-lg font-semibold text-ink">
              {t('admin.confirmDeleteTitle')}
            </h2>
            <p className="mt-2 text-sm text-ink-muted">{t('admin.confirmDeleteBody')}</p>
            <p className="mt-2 font-mono text-xs text-ink">{confirmDelete.title}</p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="min-h-[40px] rounded-md border border-line-strong px-4 py-2 text-sm text-ink hover:bg-surface"
              >
                {t('admin.cancel')}
              </button>
              <button
                type="button"
                onClick={() => void executeConfirmedDelete()}
                className="min-h-[40px] rounded-md bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
              >
                {t('admin.delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
