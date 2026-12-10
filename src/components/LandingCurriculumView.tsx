import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  Edit3,
  Lock,
  Play,
  Save,
  Search,
  Unlock,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { compressImageFileToDataUrl } from '../lib/imageUpload';
import { SCHEMA_LIMITS, type LessonMetadata } from '../types/course';
import type { AppView } from './Navbar';

interface LandingCurriculumViewProps {
  onSelectLesson: (order: number) => void;
  onNavigate: (view: AppView) => void;
}

export function LandingCurriculumView({
  onSelectLesson,
  onNavigate,
}: LandingCurriculumViewProps) {
  const {
    firebaseUser,
    userProfile,
    lessons,
    courseSettings,
    siteConfig,
    siteMedia,
    isAdmin,
    hasCourseAccess,
    signInWithGoogle,
    authBusy,
    saveSiteConfig,
    saveSiteMedia,
  } = useAuth();

  const [selectedModule, setSelectedModule] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);

  // Admin inline teacher photo upload
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoMsg, setPhotoMsg] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Admin inline website text editor
  const [editingTexts, setEditingTexts] = useState(false);
  const [savingTexts, setSavingTexts] = useState(false);
  const [textMsg, setTextMsg] = useState<string | null>(null);
  const [draftConfig, setDraftConfig] = useState({
    adminWhatsapp: siteConfig.adminWhatsapp,
    heroEyebrow: siteConfig.heroEyebrow,
    heroHeadline: siteConfig.heroHeadline,
    heroSubtitle: siteConfig.heroSubtitle,
    teacherTitle: siteConfig.teacherTitle,
    teacherHeading: siteConfig.teacherHeading,
    teacherBio: siteConfig.teacherBio,
    curriculumHeading: siteConfig.curriculumHeading,
    curriculumSubheading: siteConfig.curriculumSubheading,
  });

  useEffect(() => {
    setDraftConfig({
      adminWhatsapp: siteConfig.adminWhatsapp,
      heroEyebrow: siteConfig.heroEyebrow,
      heroHeadline: siteConfig.heroHeadline,
      heroSubtitle: siteConfig.heroSubtitle,
      teacherTitle: siteConfig.teacherTitle,
      teacherHeading: siteConfig.teacherHeading,
      teacherBio: siteConfig.teacherBio,
      curriculumHeading: siteConfig.curriculumHeading,
      curriculumSubheading: siteConfig.curriculumSubheading,
    });
  }, [siteConfig]);

  useEffect(() => {
    setAvatarImgFailed(false);
  }, [siteMedia.teacher_photo]);

  const handleTeacherPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isAdmin) return;
    setUploadingPhoto(true);
    setPhotoMsg(null);
    setPhotoError(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 480);
      await saveSiteMedia('teacher_photo', dataUrl);
      setAvatarImgFailed(false);
      setPhotoMsg('प्रशिक्षकको फोटो सफलतापूर्वक अद्यावधिक भयो।');
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'फोटो अपलोड हुन सकेन।');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveInlineTexts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingTexts(true);
    setTextMsg(null);
    try {
      await saveSiteConfig(draftConfig);
      setTextMsg('वेबसाइटको टेक्स्ट अद्यावधिक भयो। अब सबै विद्यार्थीले नयाँ टेक्स्ट देख्न सक्छन्।');
      setEditingTexts(false);
    } catch {
      setTextMsg('टेक्स्ट सुरक्षित गर्न समस्या भयो। कृपया पुनः प्रयास गर्नुहोस्।');
    } finally {
      setSavingTexts(false);
    }
  };

  const teacherPhotoSrc =
    siteMedia.teacher_photo || '/src/assets/images/avatar_sanskrit_acharya_1796815164355.jpg';

  const completedSet = useMemo(
    () => new Set(userProfile?.completedLessonIds || []),
    [userProfile?.completedLessonIds],
  );
  const completedCount = completedSet.size;
  const totalLessons = lessons.length || 22;
  const progressPercent = Math.round((completedCount / totalLessons) * 100);

  const modules = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const l of lessons) {
      if (!seen.has(l.moduleTitle)) {
        seen.add(l.moduleTitle);
        list.push(l.moduleTitle);
      }
    }
    return list;
  }, [lessons]);

  const filteredLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lessons.filter((l) => {
      if (selectedModule !== 'all' && l.moduleTitle !== selectedModule) {
        return false;
      }
      if (!q) return true;
      return (
        l.title.toLowerCase().includes(q) ||
        l.sanskritTitle.toLowerCase().includes(q) ||
        l.description.toLowerCase().includes(q)
      );
    });
  }, [lessons, selectedModule, searchQuery]);

  const getLessonAccessState = (lesson: LessonMetadata) => {
    const isCompleted = completedSet.has(lesson.id);
    if (isCompleted) return 'completed' as const;
    if (lesson.isFreePreview) return 'unlocked' as const;
    if (!hasCourseAccess) return 'payment-locked' as const;
    if (userProfile?.role === 'admin' || userProfile?.role === 'instructor') {
      return 'unlocked' as const;
    }
    if (lesson.order <= completedCount + 1) return 'unlocked' as const;
    return 'sequence-locked' as const;
  };

  return (
    <div className="space-y-16 pb-20">
      {/* Admin Quick Live Text Bar */}
      {isAdmin && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 -mb-8">
          <div className="bg-indigo-50/80 border border-indigo-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-indigo-950 font-medium">
              एडमिन सुविधा: मुख्य पृष्ठका शीर्षक, प्रशिक्षक परिचय र फोटो यहीँबाट तुरुन्त परिवर्तन गर्न सकिन्छ।
            </p>
            <button
              type="button"
              onClick={() => {
                setTextMsg(null);
                setEditingTexts((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {editingTexts ? <X className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
              <span>{editingTexts ? 'सम्पादन बन्द गर्नुहोस्' : 'वेबसाइट टेक्स्ट सम्पादन गर्नुहोस्'}</span>
            </button>
          </div>

          {textMsg && !editingTexts && (
            <div className="mt-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm rounded-lg px-4 py-2.5 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{textMsg}</span>
            </div>
          )}

          {editingTexts && (
            <form
              onSubmit={(e) => void handleSaveInlineTexts(e)}
              className="mt-4 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4 shadow-sm"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h2 className="text-base font-semibold text-slate-900">
                  मुख्य पृष्ठ र प्रशिक्षक परिचय टेक्स्ट सम्पादन (सबै विद्यार्थीले देख्ने)
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingTexts(false)}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  रद्द गर्नुहोस्
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    माथिल्लो सानो शीर्षक (Hero Eyebrow)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.SITE_HEADLINE_MAX}
                    value={draftConfig.heroEyebrow}
                    onChange={(e) => setDraftConfig((p) => ({ ...p, heroEyebrow: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    प्रशिक्षक पद / उपशीर्षक
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.SITE_HEADLINE_MAX}
                    value={draftConfig.teacherTitle}
                    onChange={(e) => setDraftConfig((p) => ({ ...p, teacherTitle: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    मुख्य ब्यानर शीर्षक (Hero Headline)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.SITE_HEADLINE_MAX}
                    value={draftConfig.heroHeadline}
                    onChange={(e) => setDraftConfig((p) => ({ ...p, heroHeadline: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    मुख्य ब्यानर विवरण (Hero Subtitle)
                  </label>
                  <textarea
                    rows={2}
                    required
                    maxLength={SCHEMA_LIMITS.SITE_TEXT_MAX}
                    value={draftConfig.heroSubtitle}
                    onChange={(e) => setDraftConfig((p) => ({ ...p, heroSubtitle: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    प्रशिक्षक परिचय शीर्षक
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.SITE_HEADLINE_MAX}
                    value={draftConfig.teacherHeading}
                    onChange={(e) =>
                      setDraftConfig((p) => ({ ...p, teacherHeading: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    प्रशिक्षक परिचय विवरण
                  </label>
                  <textarea
                    rows={3}
                    required
                    maxLength={SCHEMA_LIMITS.SITE_TEXT_MAX}
                    value={draftConfig.teacherBio}
                    onChange={(e) => setDraftConfig((p) => ({ ...p, teacherBio: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    पाठ्यक्रम खण्ड शीर्षक
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.SITE_HEADLINE_MAX}
                    value={draftConfig.curriculumHeading}
                    onChange={(e) =>
                      setDraftConfig((p) => ({ ...p, curriculumHeading: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    पाठ्यक्रम खण्ड उपशीर्षक
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.SITE_HEADLINE_MAX}
                    value={draftConfig.curriculumSubheading}
                    onChange={(e) =>
                      setDraftConfig((p) => ({ ...p, curriculumSubheading: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="submit"
                  disabled={savingTexts}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingTexts ? 'सुरक्षित गरिँदैछ...' : 'सबै टेक्स्ट प्रकाशित गर्नुहोस्'}</span>
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Hero Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 lg:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center py-2">
            <p className="text-xs sm:text-sm font-medium text-indigo-800 tracking-wide mb-4">
              {siteConfig.heroEyebrow}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold text-slate-900 leading-[1.18] tracking-tight text-balance mb-5">
              {siteConfig.heroHeadline}
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mb-8">
              {siteConfig.heroSubtitle}
            </p>

            <div className="flex flex-wrap items-center gap-4">
              {!firebaseUser ? (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  disabled={authBusy}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <span>कक्षा सुरु गर्न लगइन गर्नुहोस्</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : hasCourseAccess ? (
                <button
                  type="button"
                  onClick={() => onSelectLesson(userProfile?.lastLessonOrder || 1)}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>
                    पाठ {userProfile?.lastLessonOrder || 1} बाट निरन्तरता दिनुहोस्
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('payment')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>शुल्क तिरी पहुँच लिनुहोस्</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => onSelectLesson(1)}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-slate-500" />
                <span>पाठ १ निःशुल्क हेर्नुहोस्</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-72 sm:h-96 lg:h-full min-h-[340px] rounded-xl overflow-hidden border border-slate-200 bg-slate-200 relative">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_sanskrit_academy_1796815162899.jpg"
                  alt="संस्कृत अध्ययन कक्ष र पाण्डुलिपि"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-slate-800 to-indigo-950 flex flex-col items-center justify-center p-8 text-center text-white">
                  <BookOpen className="w-10 h-10 text-amber-400 mb-3" />
                  <p className="font-display text-2xl font-semibold">संस्कृत भाषा</p>
                  <p className="text-sm text-slate-300 mt-1">२२ क्रमिक भिडियो पाठ</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Full-width 4-column summary strip directly below hero split */}
        <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-5 sm:p-6">
            <p className="text-xs text-slate-500 mb-1">कुल पाठ्यक्रम</p>
            <p className="text-xl sm:text-2xl font-semibold text-slate-900 tabular-nums">
              २२ भिडियो पाठ
            </p>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-xs text-slate-500 mb-1">अध्ययन ढाँचा</p>
            <p className="text-xl sm:text-2xl font-semibold text-slate-900 tabular-nums">
              ६ क्रमिक एकाइ
            </p>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-xs text-slate-500 mb-1">सम्पूर्ण कोर्स शुल्क</p>
            <p className="text-xl sm:text-2xl font-semibold text-slate-900 tabular-nums">
              NPR {courseSettings.feeNpr.toLocaleString('en-US')}
            </p>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-xs text-slate-500 mb-1">तपाईंको प्रगति</p>
            <p className="text-xl sm:text-2xl font-semibold text-indigo-800 tabular-nums">
              {firebaseUser ? `${completedCount} / ${totalLessons} (${progressPercent}%)` : 'लगइन आवश्यक'}
            </p>
          </div>
        </div>
      </section>

      {/* Teacher Introduction & Enrollment Callout */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-3 flex flex-col items-center md:items-start gap-2.5">
            <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 relative">
              {!avatarImgFailed ? (
                <img
                  src={teacherPhotoSrc}
                  alt={courseSettings.teacherName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-400">
                  <BookOpen className="w-8 h-8" />
                </div>
              )}

              {isAdmin && (
                <label className="absolute inset-x-0 bottom-0 bg-slate-950/75 hover:bg-slate-950/90 text-white text-[11px] font-medium py-1.5 px-2 flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  <span>{uploadingPhoto ? 'अपलोड हुँदै...' : 'फोटो परिवर्तन गर्नुहोस्'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingPhoto}
                    onChange={(e) => void handleTeacherPhotoChange(e)}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            {isAdmin && photoMsg && (
              <p className="text-[11px] font-medium text-emerald-700 text-center md:text-left">
                {photoMsg}
              </p>
            )}
            {isAdmin && photoError && (
              <p className="text-[11px] font-medium text-red-700 text-center md:text-left">
                {photoError}
              </p>
            )}
          </div>

          <div className="md:col-span-9 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-indigo-800">
                {siteConfig.teacherTitle} · {courseSettings.teacherName}
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setEditingTexts(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-800 hover:underline cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>परिचय सम्पादन</span>
                </button>
              )}
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 text-balance">
              {siteConfig.teacherHeading}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-3xl whitespace-pre-line">
              {siteConfig.teacherBio}
            </p>
            {firebaseUser && userProfile && (
              <div className="pt-2 flex flex-wrap items-center gap-4 text-sm text-slate-700">
                <span>
                  खाता स्थिति:{' '}
                  <strong className="font-semibold text-slate-900">
                    {userProfile.accessStatus === 'approved'
                      ? 'पहुँच स्वीकृत (Approved)'
                      : userProfile.accessStatus === 'pending'
                        ? 'पेमेन्ट प्रमाणीकरण बाँकी (Pending)'
                        : userProfile.accessStatus === 'revoked'
                          ? 'पहुँच स्थगित (Revoked)'
                          : 'भर्ना बाँकी (Not Enrolled)'}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="tabular-nums">
                  पूरा भएका पाठ: {completedCount} / {totalLessons}
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 22-Video Curriculum Directory */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
              {siteConfig.curriculumHeading}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {siteConfig.curriculumSubheading}
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="पाठ वा विषय खोज्नुहोस्..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-700"
            />
          </div>
        </div>

        {/* Module filter tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          <button
            type="button"
            onClick={() => setSelectedModule('all')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              selectedModule === 'all'
                ? 'bg-indigo-800 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            सबै २२ पाठ
          </button>
          {modules.map((mod) => (
            <button
              key={mod}
              type="button"
              onClick={() => setSelectedModule(mod)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                selectedModule === mod
                  ? 'bg-indigo-800 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {mod}
            </button>
          ))}
        </div>

        {/* Lesson Rows */}
        {filteredLessons.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-sm text-slate-600">
              तपाईंले खोज्नुभएको शीर्षकमा कुनै पाठ भेटिएन।
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
            {filteredLessons.map((lesson) => {
              const state = getLessonAccessState(lesson);
              return (
                <div
                  key={lesson.id}
                  className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="space-y-1.5 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono-tabular font-medium text-slate-700">
                        {String(lesson.order).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{lesson.moduleTitle}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        {lesson.durationMinutes} मिनेट
                      </span>
                      {lesson.isFreePreview && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-emerald-700">
                            निःशुल्क नमूना
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="text-base sm:text-lg font-semibold text-slate-900">
                      {lesson.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-indigo-800 font-medium">
                      {lesson.sanskritTitle}
                    </p>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {lesson.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {state === 'completed' && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 mr-2 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        पूरा भयो
                      </span>
                    )}
                    {state === 'payment-locked' && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 mr-2 whitespace-nowrap shrink-0">
                        <Lock className="w-4 h-4" />
                        शुल्क स्वीकृति आवश्यक
                      </span>
                    )}
                    {state === 'sequence-locked' && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 mr-2 whitespace-nowrap shrink-0">
                        <Lock className="w-4 h-4" />
                        पाठ {lesson.order - 1} पछि खुल्छ
                      </span>
                    )}
                    {state === 'unlocked' && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-800 mr-2 whitespace-nowrap shrink-0">
                        <Unlock className="w-4 h-4" />
                        हेर्न उपलब्ध
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => onSelectLesson(lesson.order)}
                      className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        state === 'unlocked' || state === 'completed'
                          ? 'bg-indigo-800 hover:bg-indigo-900 text-white'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      {state === 'completed'
                        ? 'पुनः हेर्नुहोस्'
                        : state === 'unlocked'
                          ? 'पाठ खोल्नुहोस्'
                          : 'विवरण हेर्नुहोस्'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
