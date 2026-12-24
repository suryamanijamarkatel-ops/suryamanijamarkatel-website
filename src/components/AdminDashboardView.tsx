import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  CheckCircle2,
  ClipboardEdit,
  Clock,
  Edit3,
  MessageSquare,
  Search,
  Settings,
  Shield,
  Upload,
  Users,
  Video,
  XCircle,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { INITIAL_LESSON_MEDIA } from '../data/sanskritCurriculum';
import { clampText, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { compressImageFileToDataUrl } from '../lib/imageUpload';
import { QuizBuilderModal } from './QuizBuilderModal';
import { StudyMaterialEditorModal } from './StudyMaterialEditorModal';
import {
  SCHEMA_LIMITS,
  type AccessStatus,
  type LessonFeedback,
  type LessonMetadata,
  type PaymentSubmission,
  type SiteMediaId,
  type UserAccount,
  type UserRole,
} from '../types/course';

type AdminTab = 'payments' | 'users' | 'lessons' | 'feedback' | 'settings';

export function AdminDashboardView() {
  const {
    firebaseUser,
    isAdmin,
    isInstructor,
    lessons,
    courseSettings,
    siteConfig,
    siteMedia,
    reloadCurriculum,
    saveSiteConfig,
    saveSiteMedia,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>(isAdmin ? 'payments' : 'users');
  const [payments, setPayments] = useState<PaymentSubmission[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [lessonFeedbackList, setLessonFeedbackList] = useState<LessonFeedback[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [feedbackFilter, setFeedbackFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [resolvingFeedbackId, setResolvingFeedbackId] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');

  // Lesson Editor Modal State
  const [editingLesson, setEditingLesson] = useState<LessonMetadata | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSanskritTitle, setEditSanskritTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editDuration, setEditDuration] = useState(20);
  const [editFreePreview, setEditFreePreview] = useState(false);
  const [editVideoUrl, setEditVideoUrl] = useState('');
  const [editStudyNotes, setEditStudyNotes] = useState('');
  const [savingLesson, setSavingLesson] = useState(false);
  const [editingQuizLesson, setEditingQuizLesson] = useState<LessonMetadata | null>(null);
  const [editingMaterialLesson, setEditingMaterialLesson] = useState<LessonMetadata | null>(null);

  // Settings Editor State
  const [courseTitle, setCourseTitle] = useState(courseSettings.courseTitle);
  const [teacherName, setTeacherName] = useState(courseSettings.teacherName);
  const [feeNpr, setFeeNpr] = useState(courseSettings.feeNpr);
  const [feeUsd, setFeeUsd] = useState(courseSettings.feeUsd);
  const [esewaId, setEsewaId] = useState(courseSettings.esewaId);
  const [khaltiId, setKhaltiId] = useState(courseSettings.khaltiId);
  const [bankAccount, setBankAccount] = useState(courseSettings.bankAccount);
  const [adminWhatsapp, setAdminWhatsapp] = useState(siteConfig.adminWhatsapp);
  const [youtubeUrl, setYoutubeUrl] = useState(siteConfig.youtubeUrl || '');
  const [facebookUrl, setFacebookUrl] = useState(siteConfig.facebookUrl || '');
  const [heroEyebrow, setHeroEyebrow] = useState(siteConfig.heroEyebrow);
  const [heroHeadline, setHeroHeadline] = useState(siteConfig.heroHeadline);
  const [heroSubtitle, setHeroSubtitle] = useState(siteConfig.heroSubtitle);
  const [heroShowcaseMode, setHeroShowcaseMode] = useState(siteConfig.heroShowcaseMode);
  const [heroVideoUrl, setHeroVideoUrl] = useState(siteConfig.heroVideoUrl);
  const [heroNoticeTitle, setHeroNoticeTitle] = useState(siteConfig.heroNoticeTitle);
  const [heroNoticeBody, setHeroNoticeBody] = useState(siteConfig.heroNoticeBody);
  const [teacherTitle, setTeacherTitle] = useState(siteConfig.teacherTitle);
  const [teacherHeading, setTeacherHeading] = useState(siteConfig.teacherHeading);
  const [teacherBio, setTeacherBio] = useState(siteConfig.teacherBio);
  const [curriculumHeading, setCurriculumHeading] = useState(siteConfig.curriculumHeading);
  const [curriculumSubheading, setCurriculumSubheading] = useState(siteConfig.curriculumSubheading);
  const [uploadingMediaId, setUploadingMediaId] = useState<SiteMediaId | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setCourseTitle(courseSettings.courseTitle);
    setTeacherName(courseSettings.teacherName);
    setFeeNpr(courseSettings.feeNpr);
    setFeeUsd(courseSettings.feeUsd);
    setEsewaId(courseSettings.esewaId);
    setKhaltiId(courseSettings.khaltiId);
    setBankAccount(courseSettings.bankAccount);
  }, [courseSettings]);

  useEffect(() => {
    setAdminWhatsapp(siteConfig.adminWhatsapp);
    setYoutubeUrl(siteConfig.youtubeUrl || '');
    setFacebookUrl(siteConfig.facebookUrl || '');
    setHeroEyebrow(siteConfig.heroEyebrow);
    setHeroHeadline(siteConfig.heroHeadline);
    setHeroSubtitle(siteConfig.heroSubtitle);
    setHeroShowcaseMode(siteConfig.heroShowcaseMode);
    setHeroVideoUrl(siteConfig.heroVideoUrl);
    setHeroNoticeTitle(siteConfig.heroNoticeTitle);
    setHeroNoticeBody(siteConfig.heroNoticeBody);
    setTeacherTitle(siteConfig.teacherTitle);
    setTeacherHeading(siteConfig.teacherHeading);
    setTeacherBio(siteConfig.teacherBio);
    setCurriculumHeading(siteConfig.curriculumHeading);
    setCurriculumSubheading(siteConfig.curriculumSubheading);
  }, [siteConfig]);

  const loadDashboardData = useCallback(async () => {
    if (!isAdmin && !isInstructor) return;
    setLoading(true);
    try {
      const usersSnap = await getDocs(query(collection(db, 'users'), limit(100)));
      const loadedUsers = usersSnap.docs.map((d) => d.data() as UserAccount);
      loadedUsers.sort((a, b) => a.displayName.localeCompare(b.displayName));
      setUsers(loadedUsers);

      const fbSnap = await getDocs(query(collection(db, 'lessonFeedback'), limit(100)));
      const loadedFeedback = fbSnap.docs.map((d) => ({
        ...(d.data() as Omit<LessonFeedback, 'id'>),
        id: d.id,
      }));
      loadedFeedback.sort((a, b) => {
        if (a.status === 'open' && b.status !== 'open') return -1;
        if (a.status !== 'open' && b.status === 'open') return 1;
        return (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0);
      });
      setLessonFeedbackList(loadedFeedback);

      if (isAdmin) {
        const paySnap = await getDocs(query(collection(db, 'payments'), limit(100)));
        const loadedPayments = paySnap.docs.map((d) => ({
          ...(d.data() as Omit<PaymentSubmission, 'id'>),
          id: d.id,
        }));
        loadedPayments.sort((a, b) => {
          if (a.status === 'pending' && b.status !== 'pending') return -1;
          if (a.status !== 'pending' && b.status === 'pending') return 1;
          return (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0);
        });
        setPayments(loadedPayments);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'admin-dashboard');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isInstructor]);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  const handlePaymentDecision = async (
    payment: PaymentSubmission,
    decision: 'approved' | 'rejected',
  ) => {
    if (!firebaseUser || !isAdmin) return;
    setFeedback(null);
    const path = `payments/${payment.id}`;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'payments', payment.id), {
        status: decision,
        reviewedBy: firebaseUser.uid,
        reviewNote:
          decision === 'approved'
            ? 'पेमेन्ट रूजु भई २२ पाठको पहुँच स्वीकृत गरियो।'
            : 'पेमेन्ट विवरण रूजु हुन सकेन। कृपया पुनः जाँच गर्नुहोस्।',
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', payment.userId), {
        accessStatus: decision === 'approved' ? 'approved' : 'none',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setFeedback(
        decision === 'approved'
          ? `${payment.userName} को पेमेन्ट स्वीकृत गरी कक्षा पहुँच प्रदान गरियो।`
          : `${payment.userName} को पेमेन्ट अस्वीकार गरियो।`,
      );
      await loadDashboardData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleRoleChange = async (targetUser: UserAccount, newRole: UserRole) => {
    if (!firebaseUser || !isAdmin) return;
    setFeedback(null);
    const path = `users/${targetUser.uid}`;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', targetUser.uid), {
        role: newRole,
        updatedAt: serverTimestamp(),
      });

      const adminRef = doc(db, 'admins', targetUser.uid);
      if (newRole === 'admin') {
        let email = 'admin@sanskritvidyapeeth.edu';
        try {
          const privSnap = await getDoc(doc(db, 'users', targetUser.uid, 'private', 'info'));
          if (privSnap.exists() && typeof privSnap.data().email === 'string') {
            email = privSnap.data().email;
          }
        } catch {
          // Use fallback email string if private doc absent
        }
        batch.set(adminRef, {
          uid: targetUser.uid,
          email: clampText(email, SCHEMA_LIMITS.EMAIL_MAX),
          addedBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      } else {
        const existingAdmin = await getDoc(adminRef);
        if (existingAdmin.exists()) {
          batch.delete(adminRef);
        }
      }

      await batch.commit();
      setFeedback(`${targetUser.displayName} को रोल "${newRole}" मा अद्यावधिक गरियो।`);
      await loadDashboardData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleAccessChange = async (targetUser: UserAccount, newStatus: AccessStatus) => {
    if (!isAdmin) return;
    setFeedback(null);
    const path = `users/${targetUser.uid}`;
    try {
      await updateDoc(doc(db, 'users', targetUser.uid), {
        accessStatus: newStatus,
        updatedAt: serverTimestamp(),
      });
      setFeedback(`${targetUser.displayName} को पहुँच स्थिति "${newStatus}" गरियो।`);
      await loadDashboardData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleResolveFeedback = async (item: LessonFeedback) => {
    if (!firebaseUser || (!isAdmin && !isInstructor)) return;
    setResolvingFeedbackId(item.id);
    setFeedback(null);
    const path = `lessonFeedback/${item.id}`;
    const replyText = clampText(
      replyDrafts[item.id] ?? item.adminReply ?? '',
      SCHEMA_LIMITS.FEEDBACK_REPLY_MAX,
    );
    try {
      await updateDoc(doc(db, 'lessonFeedback', item.id), {
        status: 'resolved',
        adminReply: replyText,
        resolvedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });
      setFeedback(
        `पाठ ${item.lessonOrder} सम्बन्धी ${item.userName} को अस्पष्टता/सुझाव "समस्या सुधार गरिएको छ" भनी अद्यावधिक गरियो।`,
      );
      await loadDashboardData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } finally {
      setResolvingFeedbackId(null);
    }
  };

  const openLessonEditor = async (lesson: LessonMetadata) => {
    setEditingLesson(lesson);
    setEditTitle(lesson.title);
    setEditSanskritTitle(lesson.sanskritTitle);
    setEditDescription(lesson.description);
    setEditDuration(lesson.durationMinutes);
    setEditFreePreview(lesson.isFreePreview);

    const fallback = INITIAL_LESSON_MEDIA.find((m) => m.id === lesson.id);
    setEditVideoUrl(fallback?.videoUrl || '');
    setEditStudyNotes(fallback?.studyNotes || '');

    try {
      const mediaSnap = await getDoc(doc(db, 'lessonMedia', lesson.id));
      if (mediaSnap.exists()) {
        const data = mediaSnap.data();
        setEditVideoUrl(typeof data.videoUrl === 'string' ? data.videoUrl : '');
        setEditStudyNotes(typeof data.studyNotes === 'string' ? data.studyNotes : '');
      }
    } catch {
      // Keep fallback media values if doc not yet seeded
    }
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLesson) return;
    setSavingLesson(true);
    setFeedback(null);
    const path = `lessons/${editingLesson.id}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'lessons', editingLesson.id), {
        order: editingLesson.order,
        moduleTitle: clampText(editingLesson.moduleTitle, SCHEMA_LIMITS.MODULE_TITLE_MAX),
        title: clampText(editTitle, SCHEMA_LIMITS.LESSON_TITLE_MAX),
        sanskritTitle: clampText(editSanskritTitle, SCHEMA_LIMITS.LESSON_TITLE_MAX),
        description: clampText(editDescription, SCHEMA_LIMITS.DESCRIPTION_MAX),
        durationMinutes: Math.max(1, Math.min(300, Number(editDuration) || 20)),
        keyVocabulary: editingLesson.keyVocabulary.slice(0, SCHEMA_LIMITS.VOCAB_MAX_ITEMS),
        isFreePreview: editFreePreview,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'lessonMedia', editingLesson.id), {
        order: editingLesson.order,
        videoUrl: clampText(editVideoUrl, SCHEMA_LIMITS.VIDEO_URL_MAX),
        studyNotes: clampText(editStudyNotes, SCHEMA_LIMITS.STUDY_NOTES_MAX),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setFeedback(`पाठ ${editingLesson.order} सफलतापूर्वक सुरक्षित गरियो।`);
      setEditingLesson(null);
      await reloadCurriculum();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      setSavingLesson(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingSettings(true);
    setFeedback(null);
    try {
      await updateDoc(doc(db, 'courseSettings', 'main'), {
        courseTitle: clampText(courseTitle, 160),
        teacherName: clampText(teacherName, 120),
        feeNpr: Math.max(0, Number(feeNpr) || 0),
        feeUsd: Math.max(0, Number(feeUsd) || 0),
        esewaId: clampText(esewaId, 80),
        khaltiId: clampText(khaltiId, 80),
        bankAccount: clampText(bankAccount, 200),
        seeded: true,
        updatedAt: serverTimestamp(),
      });
      await saveSiteConfig({
        adminWhatsapp,
        youtubeUrl,
        facebookUrl,
        heroEyebrow,
        heroHeadline,
        heroSubtitle,
        heroShowcaseMode,
        heroVideoUrl,
        heroNoticeTitle,
        heroNoticeBody,
        teacherTitle,
        teacherHeading,
        teacherBio,
        curriculumHeading,
        curriculumSubheading,
      });
      setFeedback('शुल्क, WhatsApp, QR तथा वेबसाइटका सम्पूर्ण टेक्स्ट सेटिङ सुरक्षित गरियो।');
      await reloadCurriculum();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'courseSettings/main');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAdminMediaUpload = async (
    mediaId: SiteMediaId,
    label: string,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isAdmin) return;
    setUploadingMediaId(mediaId);
    setFeedback(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 480);
      await saveSiteMedia(mediaId, dataUrl);
      setFeedback(`${label} सफलतापूर्वक अपलोड गरी वेबसाइटमा राखियो।`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : `${label} अपलोड हुन सकेन।`);
    } finally {
      setUploadingMediaId(null);
    }
  };

  const filteredPayments = useMemo(() => {
    if (paymentFilter === 'all') return payments;
    return payments.filter((p) => p.status === paymentFilter);
  }, [payments, paymentFilter]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return u.displayName.toLowerCase().includes(q) || u.uid.toLowerCase().includes(q);
    });
  }, [users, userSearch, roleFilter]);

  const filteredFeedbackList = useMemo(() => {
    if (feedbackFilter === 'all') return lessonFeedbackList;
    return lessonFeedbackList.filter((item) => item.status === feedbackFilter);
  }, [lessonFeedbackList, feedbackFilter]);

  if (!isAdmin && !isInstructor) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-slate-200 rounded-xl p-10">
          <Shield className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <h1 className="text-xl font-semibold text-slate-900">
            पहुँच निषेधित क्षेत्र
          </h1>
          <p className="text-sm text-slate-600 mt-2">
            यो व्यवस्थापन ड्यासबोर्ड एडमिन वा प्रशिक्षक रोल भएका प्रयोगकर्ताका लागि मात्र उपलब्ध छ।
          </p>
        </div>
      </div>
    );
  }

  const pendingPaymentsCount = payments.filter((p) => p.status === 'pending').length;
  const openFeedbackCount = lessonFeedbackList.filter((f) => f.status === 'open').length;
  const approvedStudentsCount = users.filter((u) => u.accessStatus === 'approved').length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      {/* Header & Summary KPIs */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-indigo-800">
              {isAdmin ? 'पूर्ण प्रशासकीय अधिकार (Admin)' : 'प्रशिक्षक अधिकार (Instructor)'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 mt-0.5">
              व्यवस्थापन, रोल र पहुँच नियन्त्रण ड्यासबोर्ड
            </h1>
          </div>
          <button
            type="button"
            onClick={() => void loadDashboardData()}
            disabled={loading}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? 'ताजा गरिँदैछ...' : 'डाटा ताजा पार्नुहोस्'}
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-4 sm:p-5">
            <p className="text-xs text-slate-500">दर्ता भएका प्रयोगकर्ता</p>
            <p className="text-xl font-semibold text-slate-900 tabular-nums mt-1">
              {users.length}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-xs text-slate-500">पहुँच प्राप्त विद्यार्थी</p>
            <p className="text-xl font-semibold text-emerald-700 tabular-nums mt-1">
              {approvedStudentsCount}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-xs text-slate-500">स्वीकृति बाँकी पेमेन्ट</p>
            <p className="text-xl font-semibold text-amber-700 tabular-nums mt-1">
              {isAdmin ? pendingPaymentsCount : '—'}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-xs text-slate-500">प्रकाशित भिडियो पाठ</p>
            <p className="text-xl font-semibold text-slate-900 tabular-nums mt-1">
              {lessons.length}
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm rounded-xl px-5 py-3 flex items-center justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-medium text-emerald-800 hover:underline cursor-pointer"
          >
            बन्द गर्नुहोस्
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {isAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('payments')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeTab === 'payments'
                ? 'bg-indigo-800 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>पेमेन्ट स्वीकृति ({pendingPaymentsCount})</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'users'
              ? 'bg-indigo-800 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>प्रयोगकर्ता, रोल र प्रगति</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('lessons')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'lessons'
              ? 'bg-indigo-800 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Video className="w-4 h-4" />
          <span>२२ भिडियो पाठ व्यवस्थापन</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('feedback')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'feedback'
              ? 'bg-indigo-800 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>अस्पष्ट/सुझाव ({openFeedbackCount})</span>
        </button>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeTab === 'settings'
                ? 'bg-indigo-800 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>शुल्क र गेटवे सेटिङ</span>
          </button>
        )}
      </div>

      {/* TAB 1: Payments Queue */}
      {activeTab === 'payments' && isAdmin && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900">
              विद्यार्थी पेमेन्ट प्रमाणिकरण सूची
            </h2>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setPaymentFilter(status)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    paymentFilter === status
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status === 'all'
                    ? 'सबै'
                    : status === 'pending'
                      ? 'बाँकी'
                      : status === 'approved'
                        ? 'स्वीकृत'
                        : 'अस्वीकृत'}
                </button>
              ))}
            </div>
          </div>

          {filteredPayments.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              यस श्रेणीमा कुनै पेमेन्ट अनुरोध छैन।
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="py-3 px-4">विद्यार्थी</th>
                    <th className="py-3 px-4">गेटवे / ट्रान्जेक्सन ID</th>
                    <th className="py-3 px-4 text-right">रकम (NPR)</th>
                    <th className="py-3 px-4">सम्पर्क</th>
                    <th className="py-3 px-4">स्थिति</th>
                    <th className="py-3 px-4 text-right">कारबाही</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredPayments.map((pay) => (
                    <tr key={pay.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{pay.userName}</p>
                        <p className="text-xs text-slate-500">{pay.payerEmail}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-mono-tabular font-medium text-slate-900">
                          {pay.transactionRef}
                        </p>
                        <p className="text-xs text-slate-500 uppercase">{pay.gateway}</p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-900">
                        {pay.amountNpr.toLocaleString('en-US')}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 font-mono-tabular">
                        {pay.payerPhone}
                      </td>
                      <td className="py-3.5 px-4">
                        {pay.status === 'approved' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            स्वीकृत
                          </span>
                        ) : pay.status === 'rejected' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                            <XCircle className="w-3.5 h-3.5" />
                            अस्वीकृत
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                            <Clock className="w-3.5 h-3.5" />
                            प्रतीक्षारत
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {pay.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => void handlePaymentDecision(pay, 'approved')}
                              className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                            >
                              स्वीकृत गरी Access दिनुहोस्
                            </button>
                          )}
                          {pay.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => void handlePaymentDecision(pay, 'rejected')}
                              className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                            >
                              अस्वीकार
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: User Role & Progress Management */}
      {activeTab === 'users' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900">
              प्रयोगकर्ता रोल, पहुँच र पाठ्यक्रम प्रगति
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="नाम वा ID खोज्नुहोस्..."
                  className="pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-700"
                />
              </div>
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                {(['all', 'student', 'instructor', 'admin'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRoleFilter(r)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                      roleFilter === r ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {r === 'all' ? 'सबै' : r}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">प्रयोगकर्ता</th>
                  <th className="py-3 px-4">रोल (Role)</th>
                  <th className="py-3 px-4">कक्षा पहुँच</th>
                  <th className="py-3 px-4">पाठ प्रगति</th>
                  {isAdmin && <th className="py-3 px-4 text-right">पहुँच नियन्त्रण</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredUsers.map((u) => {
                  const completed = u.completedLessonIds?.length || 0;
                  const pct = Math.round((completed / 22) * 100);
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{u.displayName}</p>
                        <p className="text-xs text-slate-500 font-mono-tabular">
                          {u.uid.slice(0, 12)}...
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        {isAdmin ? (
                          <select
                            value={u.role}
                            onChange={(e) =>
                              void handleRoleChange(u, e.target.value as UserRole)
                            }
                            aria-label={`${u.displayName} रोल`}
                            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-700"
                          >
                            <option value="student">Student (विद्यार्थी)</option>
                            <option value="instructor">Instructor (सहायक आचार्य)</option>
                            <option value="admin">Admin (प्रशासक)</option>
                          </select>
                        ) : (
                          <span className="text-xs font-medium text-slate-700 uppercase">
                            {u.role}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium">
                        {u.accessStatus === 'approved' ? (
                          <span className="text-emerald-700">स्वीकृत (Approved)</span>
                        ) : u.accessStatus === 'pending' ? (
                          <span className="text-amber-700">प्रतीक्षारत (Pending)</span>
                        ) : u.accessStatus === 'revoked' ? (
                          <span className="text-red-700">स्थगित (Revoked)</span>
                        ) : (
                          <span className="text-slate-500">बाँकी (None)</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3 min-w-[140px]">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-indigo-800"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-xs font-mono-tabular text-slate-700">
                            {completed}/22 ({pct}%)
                          </span>
                        </div>
                      </td>
                      {isAdmin && (
                        <td className="py-3.5 px-4 text-right">
                          {u.accessStatus === 'approved' ? (
                            <button
                              type="button"
                              onClick={() => void handleAccessChange(u, 'revoked')}
                              className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Access रोक्नुहोस्
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleAccessChange(u, 'approved')}
                              className="px-3 py-1.5 text-xs font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Access दिनुहोस्
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: 22-Video Curriculum Manager */}
      {activeTab === 'lessons' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              २२ वटा भिडियो लिङ्क र पाठ सामग्री व्यवस्थापन
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              प्रत्येक पाठमा तपाईंको वास्तविक YouTube वा MP4 भिडियो URL तथा अध्ययन टिपोट अद्यावधिक गर्नुहोस्।
            </p>
          </div>
          <div className="divide-y divide-slate-200">
            {lessons.map((l) => (
              <div
                key={l.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50"
              >
                <div>
                  <p className="text-xs text-slate-500 tabular-nums">
                    पाठ {String(l.order).padStart(2, '0')} · {l.moduleTitle} · {l.durationMinutes} मिनेट
                    {l.isFreePreview ? ' · निःशुल्क नमूना' : ''}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">{l.title}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditingMaterialLesson(l)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <BookOpenCheck className="w-3.5 h-3.5" />
                    <span>पाठ्यसामग्री सम्पादन</span>
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setEditingQuizLesson(l)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ClipboardEdit className="w-3.5 h-3.5" />
                      <span>प्रश्न निर्माण / सम्पादन</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void openLessonEditor(l)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>भिडियो / विवरण सम्पादन</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: Student Doubts & Error Reports / Suggestions ("अस्पष्ट/सुझाव") */}
      {activeTab === 'feedback' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                विद्यार्थीका अस्पष्टता, प्रश्न तथा पाठ त्रुटि/सुझाव
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                विद्यार्थीले पाठभित्र सोधेका प्रश्न र त्रुटि सुधार गरी समाधान चिन्ह लगाएपछि विद्यार्थीले आफ्नो पाठमा "समस्या सुधार गरिएको छ" भनी देख्न सक्नेछन्।
              </p>
            </div>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg shrink-0">
              {(['all', 'open', 'resolved'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFeedbackFilter(st)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    feedbackFilter === st
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'all'
                    ? 'सबै'
                    : st === 'open'
                      ? 'बाँकी'
                      : 'सुधार गरिएको'}
                </button>
              ))}
            </div>
          </div>

          {filteredFeedbackList.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              यस श्रेणीमा कुनै अस्पष्टता वा सुझाव प्राप्त भएको छैन।
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredFeedbackList.map((item) => {
                const draftReply = replyDrafts[item.id] ?? item.adminReply ?? '';
                const isResolved = item.status === 'resolved';
                const canUpdate = !isResolved || isAdmin;
                return (
                  <div key={item.id} className="p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="text-xs text-slate-600 space-y-0.5">
                        <p className="font-medium text-slate-900 text-sm">
                          पाठ {String(item.lessonOrder).padStart(2, '0')} · {item.lessonTitle}
                        </p>
                        <p className="text-slate-500">
                          {item.type === 'doubt'
                            ? 'नबुझेको कुरा / प्रश्न'
                            : 'पाठ त्रुटि / सुझाव'}
                          {' · '}विद्यार्थी: {item.userName}
                          {item.createdAt
                            ? ` · ${item.createdAt.toDate().toLocaleDateString('ne-NP')}`
                            : ''}
                        </p>
                      </div>

                      {isResolved ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>समस्या सुधार गरिएको छ</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 shrink-0">
                          <Clock className="w-3.5 h-3.5" />
                          <span>समाधान बाँकी</span>
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg p-3.5 leading-relaxed whitespace-pre-wrap">
                      {item.message}
                    </p>

                    {canUpdate ? (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        <input
                          type="text"
                          maxLength={SCHEMA_LIMITS.FEEDBACK_REPLY_MAX}
                          value={draftReply}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          placeholder="विद्यार्थीलाई देखिने समाधान जवाफ वा टिपोट लेख्नुहोस् (वैकल्पिक)..."
                          className="flex-1 px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-700"
                        />
                        <button
                          type="button"
                          disabled={resolvingFeedbackId === item.id}
                          onClick={() => void handleResolveFeedback(item)}
                          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                            isResolved
                              ? 'bg-slate-800 hover:bg-slate-900 text-white'
                              : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            {resolvingFeedbackId === item.id
                              ? 'सुरक्षित हुँदैछ...'
                              : isResolved
                                ? 'जवाफ अद्यावधिक गर्नुहोस्'
                                : 'समस्या सुधार गरियो चिन्ह लगाउनुहोस्'}
                          </span>
                        </button>
                      </div>
                    ) : (
                      item.adminReply && (
                        <p className="text-xs sm:text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5">
                          एडमिनको जवाफ: {item.adminReply}
                        </p>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: Course & Website Settings */}
      {activeTab === 'settings' && isAdmin && (
        <div className="space-y-6 max-w-4xl">
          <form
            onSubmit={(e) => void handleSaveSettings(e)}
            className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6"
          >
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                पाठ्यक्रम शुल्क, WhatsApp र पेमेन्ट गेटवे सेटिङ
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                यहाँ गरिएको परिवर्तन सबै विद्यार्थीको वेबसाइटमा तुरुन्त देखिनेछ।
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  कोर्सको शीर्षक
                </label>
                <input
                  type="text"
                  required
                  value={courseTitle}
                  onChange={(e) => setCourseTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  प्रशिक्षकको नाम
                </label>
                <input
                  type="text"
                  required
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  शुल्क (NPR)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={feeNpr}
                  onChange={(e) => setFeeNpr(Number(e.target.value))}
                  className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  शुल्क (USD)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={feeUsd}
                  onChange={(e) => setFeeUsd(Number(e.target.value))}
                  className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  eSewa ID / फोन
                </label>
                <input
                  type="text"
                  value={esewaId}
                  onChange={(e) => setEsewaId(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Khalti ID / फोन
                </label>
                <input
                  type="text"
                  value={khaltiId}
                  onChange={(e) => setKhaltiId(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  एडमिन WhatsApp नम्बर (देश कोड सहित — जस्तै: 97798XXXXXXXX)
                </label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.WHATSAPP_MAX}
                  value={adminWhatsapp}
                  onChange={(e) => setAdminWhatsapp(e.target.value)}
                  placeholder="9779845235126"
                  className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  बैंक खाता विवरण
                </label>
                <input
                  type="text"
                  value={bankAccount}
                  onChange={(e) => setBankAccount(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  YouTube च्यानल लिंक
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://www.youtube.com/channel/..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Facebook पेज/प्रोफाइल लिंक
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={facebookUrl}
                  onChange={(e) => setFacebookUrl(e.target.value)}
                  placeholder="https://www.facebook.com/..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="border-t border-slate-200 pt-5 space-y-4">
              <h3 className="text-base font-semibold text-slate-900">
                वेबसाइटका टेक्स्ट र प्रशिक्षक परिचय सम्पादन
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    माथिल्लो सानो शीर्षक (Hero Eyebrow)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.SITE_HEADLINE_MAX}
                    value={heroEyebrow}
                    onChange={(e) => setHeroEyebrow(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    प्रशिक्षक पद / उपशीर्षक
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.SITE_HEADLINE_MAX}
                    value={teacherTitle}
                    onChange={(e) => setTeacherTitle(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    मुख्य ब्यानर शीर्षक (Hero Headline)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.SITE_HEADLINE_MAX}
                    value={heroHeadline}
                    onChange={(e) => setHeroHeadline(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    मुख्य ब्यानर विवरण (Hero Subtitle)
                  </label>
                  <textarea
                    rows={2}
                    required
                    maxLength={SCHEMA_LIMITS.SITE_TEXT_MAX}
                    value={heroSubtitle}
                    onChange={(e) => setHeroSubtitle(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-900">
                      होमपेजको दायाँ बक्समा के देखाउने? (फोटो / भिडियो / सूचना)
                    </label>
                    <div className="flex items-center gap-2">
                      {(
                        [
                          { id: 'photo', label: 'फोटो देखाउनुहोस्' },
                          { id: 'video', label: 'भिडियो देखाउनुहोस्' },
                          { id: 'notice', label: 'सूचना देखाउनुहोस्' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setHeroShowcaseMode(opt.id)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer transition-colors ${
                            heroShowcaseMode === opt.id
                              ? 'bg-indigo-800 text-white'
                              : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      मुख्य पृष्ठ भिडियो लिंक (YouTube / Google Drive / MP4)
                    </label>
                    <input
                      type="url"
                      maxLength={SCHEMA_LIMITS.VIDEO_URL_MAX}
                      value={heroVideoUrl}
                      onChange={(e) => setHeroVideoUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        सूचना पाटी शीर्षक
                      </label>
                      <input
                        type="text"
                        maxLength={SCHEMA_LIMITS.SITE_HEADLINE_MAX}
                        value={heroNoticeTitle}
                        onChange={(e) => setHeroNoticeTitle(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        सूचना पाटी विवरण
                      </label>
                      <textarea
                        rows={2}
                        maxLength={SCHEMA_LIMITS.SITE_TEXT_MAX}
                        value={heroNoticeBody}
                        onChange={(e) => setHeroNoticeBody(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    प्रशिक्षक परिचय शीर्षक
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.SITE_HEADLINE_MAX}
                    value={teacherHeading}
                    onChange={(e) => setTeacherHeading(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    प्रशिक्षक परिचय विवरण
                  </label>
                  <textarea
                    rows={3}
                    required
                    maxLength={SCHEMA_LIMITS.SITE_TEXT_MAX}
                    value={teacherBio}
                    onChange={(e) => setTeacherBio(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    पाठ्यक्रम खण्ड शीर्षक
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.SITE_HEADLINE_MAX}
                    value={curriculumHeading}
                    onChange={(e) => setCurriculumHeading(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    पाठ्यक्रम खण्ड उपशीर्षक
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.SITE_HEADLINE_MAX}
                    value={curriculumSubheading}
                    onChange={(e) => setCurriculumSubheading(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-2.5 text-sm font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {savingSettings ? 'सुरक्षित गरिँदैछ...' : 'सबै सेटिङ सुरक्षित गर्नुहोस्'}
            </button>
          </form>

          {/* QR, Hero Banner & Teacher Photo Upload Cards */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                पेमेन्ट QR कोड, मुख्य ब्यानर र प्रशिक्षक फोटो अपलोड
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                यहाँ अपलोड गरिएका फोटो तथा QR कोड वेबसाइटमा सबै विद्यार्थीका लागि तुरुन्त अद्यावधिक हुन्छन्।
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {(
                [
                  { id: 'esewa_qr', label: 'eSewa QR कोड' },
                  { id: 'khalti_qr', label: 'Khalti QR कोड' },
                  { id: 'bank_qr', label: 'बैंक / ConnectIPS QR' },
                  { id: 'hero_photo', label: 'मुख्य ब्यानर फोटो' },
                  { id: 'teacher_photo', label: 'प्रशिक्षकको फोटो' },
                ] as { id: SiteMediaId; label: string }[]
              ).map((item) => {
                const imgUrl = siteMedia[item.id];
                const isBusy = uploadingMediaId === item.id;
                return (
                  <div
                    key={item.id}
                    className="border border-slate-200 rounded-xl p-4 flex flex-col items-center gap-3 bg-slate-50"
                  >
                    <p className="text-xs font-semibold text-slate-900 text-center">{item.label}</p>
                    <div className="w-28 h-28 rounded-lg border border-slate-200 bg-white overflow-hidden flex items-center justify-center">
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={item.label}
                          className="w-full h-full object-contain p-1"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-400 text-center px-2">
                          फोटो राखिएको छैन
                        </span>
                      )}
                    </div>
                    <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-800 bg-white border border-indigo-200 hover:bg-indigo-50 rounded-lg cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{isBusy ? 'अपलोड हुँदै...' : imgUrl ? 'परिवर्तन गर्नुहोस्' : 'अपलोड गर्नुहोस्'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isBusy}
                        onChange={(e) => void handleAdminMediaUpload(item.id, item.label, e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Lesson Editor Modal */}
      {editingLesson && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h3 className="text-lg font-semibold text-slate-900">
                पाठ {editingLesson.order} सम्पादन
              </h3>
              <button
                type="button"
                onClick={() => setEditingLesson(null)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                बन्द गर्नुहोस्
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveLesson(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  भिडियो URL (YouTube लिङ्क वा MP4 लिङ्क)
                </label>
                <input
                  type="url"
                  maxLength={SCHEMA_LIMITS.VIDEO_URL_MAX}
                  value={editVideoUrl}
                  onChange={(e) => setEditVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... वा https://.../video.mp4"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    नेपाली शीर्षक
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.LESSON_TITLE_MAX}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    संस्कृत शीर्षक
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.LESSON_TITLE_MAX}
                    value={editSanskritTitle}
                    onChange={(e) => setEditSanskritTitle(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  पाठको विवरण
                </label>
                <textarea
                  rows={2}
                  required
                  maxLength={SCHEMA_LIMITS.DESCRIPTION_MAX}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  अध्ययन टिपोट (Study Notes)
                </label>
                <textarea
                  rows={3}
                  maxLength={SCHEMA_LIMITS.STUDY_NOTES_MAX}
                  value={editStudyNotes}
                  onChange={(e) => setEditStudyNotes(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <label className="text-xs font-medium text-slate-700">अवधि (मिनेट):</label>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={editDuration}
                    onChange={(e) => setEditDuration(Number(e.target.value))}
                    className="w-24 px-3 py-1.5 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editFreePreview}
                    onChange={(e) => setEditFreePreview(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-800"
                  />
                  निःशुल्क नमूना (Free Preview)
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingLesson(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  रद्द गर्नुहोस्
                </button>
                <button
                  type="submit"
                  disabled={savingLesson}
                  className="px-5 py-2 text-sm font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {savingLesson ? 'सुरक्षित हुँदैछ...' : 'परिवर्तन सुरक्षित गर्नुहोस्'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingQuizLesson && (
        <QuizBuilderModal
          lesson={editingQuizLesson}
          onClose={() => setEditingQuizLesson(null)}
          onSaved={(msg) => setFeedback(msg)}
        />
      )}

      {editingMaterialLesson && (
        <StudyMaterialEditorModal
          lesson={editingMaterialLesson}
          isAdmin={isAdmin}
          onClose={() => setEditingMaterialLesson(null)}
          onSaved={(msg) => setFeedback(msg)}
        />
      )}
    </div>
  );
}
