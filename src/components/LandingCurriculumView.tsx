import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Lock,
  Play,
  Search,
  Unlock,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { LessonMetadata } from '../types/course';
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
    hasCourseAccess,
    signInWithGoogle,
    authBusy,
  } = useAuth();

  const [selectedModule, setSelectedModule] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);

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
      {/* Hero Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 lg:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center py-2">
            <p className="text-xs sm:text-sm font-medium text-indigo-800 tracking-wide mb-4">
              {courseSettings.teacherName} · २२ क्रमबद्ध भिडियो पाठ
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold text-slate-900 leading-[1.18] tracking-tight text-balance mb-5">
              संस्कृत भाषा सहज, शुद्ध र क्रमबद्ध रूपमा सिक्नुहोस्
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mb-8">
              वर्णमालादेखि सन्धि, समास, कारक र श्लोक संभाषणसम्म २२ वटा व्यवस्थित भिडियो कक्षा। प्रत्येक पाठ पूरा गरेपछि मात्र अर्को पाठ खुल्ने वैज्ञानिक सिकाइ प्रणाली।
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
                  <p className="font-display text-2xl font-semibold">संस्कृत विद्यापीठ</p>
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
          <div className="md:col-span-3 flex justify-center md:justify-start">
            <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
              {!avatarImgFailed ? (
                <img
                  src="/src/assets/images/avatar_sanskrit_acharya_1796815164355.jpg"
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
            </div>
          </div>
          <div className="md:col-span-9 space-y-3">
            <p className="text-xs font-medium text-slate-500">
              मुख्य प्रशिक्षक · {courseSettings.teacherName}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 text-balance">
              सजिलो नेपाली माध्यमबाट संस्कृतको गहिरो र व्यावहारिक ज्ञान
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-3xl">
              प्रत्येक पाठ १८ देखि ३० मिनेटको छ र त्यसमा मुख्य संस्कृत शब्दावली तथा अभ्यास टिपोट संलग्न गरिएको छ। शुल्क भुक्तानी गरेपछि एडमिनबाट प्रमाणिकरण हुनेबित्तिकै तपाईंको खातामा क्रमबद्ध रूपमा सबै २२ पाठ खुल्दछन्।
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
              सम्पूर्ण २२ पाठको पाठ्यक्रम सूची
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              क्र.सं. १ देखि २२ सम्म क्रमिक अध्ययन · पाठ १ निःशुल्क नमूना उपलब्ध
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
