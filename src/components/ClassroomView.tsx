import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  Lock,
  MessageSquarePlus,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { INITIAL_LESSON_MEDIA } from '../data/sanskritCurriculum';
import { getQuizForLesson } from '../data/sanskritQuizzes';
import { getDefaultStudyMaterial } from '../data/sanskritStudyMaterials';
import { clampText, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  SCHEMA_LIMITS,
  type LessonFeedback,
  type LessonFeedbackType,
  type LessonMedia,
  type LessonMetadata,
  type LessonQuiz,
  type LessonStudyMaterial,
  type QuizQuestion,
  type QuizResult,
} from '../types/course';
import type { AppView } from './Navbar';
import { SecurityWatermark } from './ScreenProtectionGuard';

interface ClassroomViewProps {
  selectedOrder: number;
  onSelectOrder: (order: number) => void;
  onNavigate: (view: AppView) => void;
}

function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${v}`;
      if (parsed.pathname.startsWith('/embed/')) return url;
    }
    if (parsed.hostname === 'youtu.be') {
      const id = parsed.pathname.slice(1);
      if (id) return `https://www.youtube.com/embed/${id}`;
    }
  } catch {
    return null;
  }
  return null;
}

export function ClassroomView({
  selectedOrder,
  onSelectOrder,
  onNavigate,
}: ClassroomViewProps) {
  const {
    firebaseUser,
    userProfile,
    lessons,
    isAdmin,
    isInstructor,
    signInWithGoogle,
    authBusy,
  } = useAuth();

  const [media, setMedia] = useState<LessonMedia | null>(null);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  // Built-in interactive lecture player state when no external videoUrl is configured yet
  const [isPlayingSlide, setIsPlayingSlide] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [posterImgFailed, setPosterImgFailed] = useState(false);

  // 10-Mark Exam state
  const [examOpen, setExamOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submittingExam, setSubmittingExam] = useState(false);
  const [examError, setExamError] = useState<string | null>(null);
  const [savedQuizResult, setSavedQuizResult] = useState<QuizResult | null>(null);
  const [lastAttemptScore, setLastAttemptScore] = useState<number | null>(null);
  const [lastAttemptSubmitted, setLastAttemptSubmitted] = useState(false);

  const currentLesson: LessonMetadata = useMemo(
    () => lessons.find((l) => l.order === selectedOrder) || lessons[0],
    [lessons, selectedOrder],
  );

  const [customQuestions, setCustomQuestions] = useState<QuizQuestion[] | null>(null);
  const [studyMaterial, setStudyMaterial] = useState<LessonStudyMaterial | null>(null);
  const [revealedExercises, setRevealedExercises] = useState<Record<number, boolean>>({});

  // Student doubts & error suggestions state
  const [allMyFeedback, setAllMyFeedback] = useState<LessonFeedback[]>([]);
  const [feedbackType, setFeedbackType] = useState<LessonFeedbackType>('doubt');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  const lessonQuestions = useMemo(() => {
    if (customQuestions && customQuestions.length > 0) {
      return customQuestions;
    }
    return currentLesson ? getQuizForLesson(currentLesson) : [];
  }, [customQuestions, currentLesson]);

  const completedSet = useMemo(
    () => new Set(userProfile?.completedLessonIds || []),
    [userProfile?.completedLessonIds],
  );
  const completedCount = completedSet.size;
  const totalLessons = lessons.length || 22;
  const progressPercent = Math.round((completedCount / totalLessons) * 100);

  const canWatchLesson = useMemo(() => {
    if (!currentLesson) return false;
    if (isAdmin || isInstructor) return true;
    if (currentLesson.isFreePreview) return true;
    if (!firebaseUser || userProfile?.accessStatus !== 'approved') return false;
    return (
      completedSet.has(currentLesson.id) ||
      currentLesson.order <= completedCount + 1
    );
  }, [
    currentLesson,
    isAdmin,
    isInstructor,
    firebaseUser,
    userProfile?.accessStatus,
    completedSet,
    completedCount,
  ]);

  useEffect(() => {
    setIsPlayingSlide(false);
    setElapsedSeconds(0);
    setExamOpen(false);
    setAnswers({});
    setExamError(null);
    setLastAttemptScore(null);
    setLastAttemptSubmitted(false);
    setRevealedExercises({});
    setFeedbackError(null);
    setFeedbackSuccess(null);
  }, [currentLesson?.id]);

  // Real-time listener for the signed-in student's submitted doubts & suggestions
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) {
      setAllMyFeedback([]);
      return;
    }
    const q = query(
      collection(db, 'lessonFeedback'),
      where('userId', '==', uid),
      limit(100),
    );
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          ...(d.data() as Omit<LessonFeedback, 'id'>),
          id: d.id,
        }));
        list.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setAllMyFeedback(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'lessonFeedback');
      },
    );
    return () => unsubscribe();
  }, [firebaseUser?.uid]);

  const myLessonFeedback = useMemo(
    () => allMyFeedback.filter((item) => item.lessonId === currentLesson?.id),
    [allMyFeedback, currentLesson?.id],
  );

  useEffect(() => {
    if (!isPlayingSlide) return;
    const totalSec = (currentLesson?.durationMinutes || 20) * 60;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        if (prev + 1 >= totalSec) {
          setIsPlayingSlide(false);
          return totalSec;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlayingSlide, currentLesson?.durationMinutes]);

  useEffect(() => {
    let cancelled = false;
    async function loadLessonContent() {
      if (!currentLesson) return;

      try {
        const customQuizSnap = await getDoc(doc(db, 'lessonQuizzes', currentLesson.id));
        if (!cancelled) {
          if (customQuizSnap.exists()) {
            const qData = customQuizSnap.data() as LessonQuiz;
            setCustomQuestions(Array.isArray(qData.questions) && qData.questions.length > 0 ? qData.questions : null);
          } else {
            setCustomQuestions(null);
          }
        }
      } catch {
        if (!cancelled) setCustomQuestions(null);
      }

      if (firebaseUser) {
        try {
          const quizSnap = await getDoc(
            doc(db, 'users', firebaseUser.uid, 'quizResults', currentLesson.id),
          );
          if (!cancelled) {
            setSavedQuizResult(quizSnap.exists() ? (quizSnap.data() as QuizResult) : null);
          }
        } catch {
          if (!cancelled) setSavedQuizResult(null);
        }
      } else {
        setSavedQuizResult(null);
      }

      if (!canWatchLesson) {
        setMedia(null);
        setMediaError(null);
        setStudyMaterial(null);
        return;
      }

      const fallbackMaterial = getDefaultStudyMaterial(currentLesson);
      if (firebaseUser) {
        try {
          const matSnap = await getDoc(doc(db, 'lessonMaterials', currentLesson.id));
          if (!cancelled) {
            setStudyMaterial(
              matSnap.exists() ? (matSnap.data() as LessonStudyMaterial) : fallbackMaterial,
            );
          }
        } catch {
          if (!cancelled) setStudyMaterial(fallbackMaterial);
        }
      } else if (!cancelled) {
        setStudyMaterial(fallbackMaterial);
      }

      const fallbackMedia =
        INITIAL_LESSON_MEDIA.find((m) => m.id === currentLesson.id) || null;

      if (!firebaseUser) {
        setMedia(fallbackMedia);
        return;
      }

      setMediaLoading(true);
      setMediaError(null);
      const path = `lessonMedia/${currentLesson.id}`;
      try {
        const snap = await getDoc(doc(db, 'lessonMedia', currentLesson.id));
        if (!cancelled) {
          if (snap.exists()) {
            setMedia({ ...(snap.data() as Omit<LessonMedia, 'id'>), id: snap.id });
          } else {
            setMedia(fallbackMedia);
          }
        }
      } catch (err) {
        if (!cancelled) {
          if (currentLesson.isFreePreview) {
            setMedia(fallbackMedia);
          } else {
            setMediaError('भिडियो सामग्री लोड गर्न अनुमति वा नेटवर्क समस्या देखियो।');
            handleFirestoreError(err, OperationType.GET, path);
          }
        }
      } finally {
        if (!cancelled) {
          setMediaLoading(false);
        }
      }
    }
    void loadLessonContent();
    return () => {
      cancelled = true;
    };
  }, [currentLesson, canWatchLesson, firebaseUser]);

  const handleSelectOption = (questionId: string, optionIndex: number) => {
    if (lastAttemptSubmitted) return;
    setAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
    setExamError(null);
  };

  const handleRetakeExam = () => {
    setAnswers({});
    setExamError(null);
    setLastAttemptScore(null);
    setLastAttemptSubmitted(false);
  };

  const handleSubmitExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentLesson) return;

    const unansweredCount = lessonQuestions.filter(
      (q) => answers[q.id] === undefined,
    ).length;

    if (unansweredCount > 0) {
      setExamError(
        `कृपया सबै ${lessonQuestions.length} वटै प्रश्नको उत्तर छान्नुहोस् (${unansweredCount} प्रश्न बाँकी छन्)।`,
      );
      return;
    }

    let correctCount = 0;
    for (const q of lessonQuestions) {
      if (answers[q.id] === q.correctIndex) {
        correctCount += 1;
      }
    }

    const score = Math.round((correctCount / lessonQuestions.length) * 10);
    const passed = score >= 5;
    setLastAttemptScore(score);
    setLastAttemptSubmitted(true);
    setExamError(null);

    if (!firebaseUser || !userProfile) {
      return;
    }

    setSubmittingExam(true);
    const quizPath = `users/${firebaseUser.uid}/quizResults/${currentLesson.id}`;
    try {
      const batch = writeBatch(db);
      const quizRef = doc(db, 'users', firebaseUser.uid, 'quizResults', currentLesson.id);
      const nextAttempts = (savedQuizResult?.attempts || 0) + 1;

      if (savedQuizResult) {
        batch.update(quizRef, {
          score: Math.max(savedQuizResult.score, score),
          passed: savedQuizResult.passed || passed,
          attempts: nextAttempts,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(quizRef, {
          uid: firebaseUser.uid,
          lessonId: currentLesson.id,
          order: currentLesson.order,
          score,
          totalMarks: 10,
          passed,
          attempts: 1,
          updatedAt: serverTimestamp(),
        });
      }

      if (passed && (userProfile.accessStatus === 'approved' || isAdmin)) {
        const nextOrder = Math.min(totalLessons, currentLesson.order + 1);
        batch.update(doc(db, 'users', firebaseUser.uid), {
          completedLessonIds: arrayUnion(currentLesson.id),
          lastLessonOrder: Math.max(userProfile.lastLessonOrder || 1, nextOrder),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setSavedQuizResult({
        uid: firebaseUser.uid,
        lessonId: currentLesson.id,
        order: currentLesson.order,
        score: savedQuizResult ? Math.max(savedQuizResult.score, score) : score,
        totalMarks: 10,
        passed: (savedQuizResult?.passed || false) || passed,
        attempts: nextAttempts,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, quizPath);
    } finally {
      setSubmittingExam(false);
    }
  };

  const handleSubmitLessonFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !userProfile || !currentLesson) return;

    const cleanMessage = clampText(feedbackMessage, SCHEMA_LIMITS.FEEDBACK_MESSAGE_MAX);
    if (cleanMessage.length < 3) {
      setFeedbackError('कृपया कम्तीमा ३ अक्षरको प्रश्न, त्रुटि वा सुझाव लेख्नुहोस्।');
      return;
    }

    setSubmittingFeedback(true);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      await addDoc(collection(db, 'lessonFeedback'), {
        userId: firebaseUser.uid,
        userName: clampText(
          userProfile.displayName || firebaseUser.displayName || 'विद्यार्थी',
          SCHEMA_LIMITS.DISPLAY_NAME_MAX,
        ),
        lessonId: currentLesson.id,
        lessonOrder: currentLesson.order,
        lessonTitle: clampText(currentLesson.title, SCHEMA_LIMITS.LESSON_TITLE_MAX),
        type: feedbackType,
        message: cleanMessage,
        status: 'open',
        adminReply: '',
        resolvedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setFeedbackMessage('');
      setFeedbackSuccess(
        feedbackType === 'doubt'
          ? 'तपाईंको नबुझेको प्रश्न एडमिनसमक्ष पठाइयो।'
          : 'तपाईंको पाठ त्रुटि तथा सुझाव एडमिनसमक्ष पठाइयो।',
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'lessonFeedback');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const youtubeEmbed = media?.videoUrl ? getYouTubeEmbedUrl(media.videoUrl) : null;
  const totalDurationSec = (currentLesson?.durationMinutes || 20) * 60;
  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const isLessonPassed =
    completedSet.has(currentLesson?.id) ||
    Boolean(savedQuizResult?.passed) ||
    (lastAttemptSubmitted && (lastAttemptScore ?? 0) >= 5);

  const canAdvanceToNext =
    currentLesson.order < totalLessons &&
    (isAdmin || isInstructor || (isLessonPassed && userProfile?.accessStatus === 'approved'));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      {/* Top Progress Overview Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            पाठ्यक्रम प्रगति · क्रमिक सिकाइ र १० अंकको परीक्षा
          </p>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 mt-0.5">
            {currentLesson?.title}
          </h1>
        </div>
        <div className="w-full sm:w-72 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-700 tabular-nums">
            <span>
              {completedCount} / {totalLessons} पाठ पूरा
            </span>
            <span>{progressPercent}%</span>
          </div>
          <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-800 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Completion Certificate Banner when 22/22 completed */}
      {completedCount >= totalLessons && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <Award className="w-8 h-8 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-emerald-950">
                हार्दिक बधाई! तपाईंले २२ वटै संस्कृत पाठ र परीक्षा उत्तीर्ण गर्नुभयो
              </h2>
              <p className="text-sm text-emerald-800 mt-1">
                विद्यार्थी: {userProfile?.displayName || firebaseUser?.displayName} · १००% पाठ्यक्रम सम्पन्न
              </p>
            </div>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              प्रगति प्रमाणपत्र प्रिन्ट
            </button>
          )}
        </div>
      )}

      {/* Two-Zone Classroom Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Zone: Video Stage + 10-Mark Exam + Notes */}
        <div className="lg:col-span-8 space-y-6">
          <div
            onContextMenu={(e) => {
              if (!isAdmin) e.preventDefault();
            }}
            className="bg-slate-900 border border-slate-200 rounded-xl overflow-hidden aspect-video relative"
          >
            {canWatchLesson && <SecurityWatermark />}

            {!canWatchLesson ? (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-white bg-slate-900">
                <Lock className="w-10 h-10 text-amber-400 mb-4" />
                {!firebaseUser ? (
                  <>
                    <h2 className="font-display text-xl sm:text-2xl font-semibold mb-2">
                      यो पाठ हेर्न कृपया लगइन गर्नुहोस्
                    </h2>
                    <p className="text-sm text-slate-300 max-w-md mb-6">
                      पाठ १ निःशुल्क नमूनाको रूपमा उपलब्ध छ। बाँकी २१ पाठ हेर्न लगइन गरी शुल्क भुक्तानी र एडमिन स्वीकृति लिनुपर्दछ।
                    </p>
                    <button
                      type="button"
                      onClick={() => void signInWithGoogle()}
                      disabled={authBusy}
                      className="px-5 py-2.5 text-sm font-medium bg-indigo-700 hover:bg-indigo-600 text-white rounded-lg transition-colors cursor-pointer"
                    >
                      Google बाट लगइन गर्नुहोस्
                    </button>
                  </>
                ) : userProfile?.accessStatus !== 'approved' ? (
                  <>
                    <h2 className="font-display text-xl sm:text-2xl font-semibold mb-2">
                      {userProfile?.accessStatus === 'pending'
                        ? 'तपाईंको पेमेन्ट एडमिन स्वीकृतिको प्रतीक्षामा छ'
                        : 'यो भिडियो हेर्न भुक्तानी र एडमिन स्वीकृति आवश्यक छ'}
                    </h2>
                    <p className="text-sm text-slate-300 max-w-md mb-6">
                      {userProfile?.accessStatus === 'pending'
                        ? 'तपाईंले पठाउनुभएको पेमेन्ट विवरण एडमिनले रूजु गरेपछि तुरुन्तै सबै २२ पाठ खुल्नेछन्।'
                        : 'अनलाइन पेमेन्ट गेटवेमार्फत शुल्क बुझाई एडमिनबाट Access प्राप्त गर्नुहोस्।'}
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('payment')}
                      className="px-5 py-2.5 text-sm font-medium bg-amber-600 hover:bg-amber-500 text-white rounded-lg transition-colors cursor-pointer"
                    >
                      शुल्क र पहुँच पृष्ठमा जानुहोस्
                    </button>
                  </>
                ) : (
                  <>
                    <h2 className="font-display text-xl sm:text-2xl font-semibold mb-2">
                      पहिले पाठ {currentLesson.order - 1} को परीक्षामा कम्तीमा ५/१० अंक ल्याउनुहोस्
                    </h2>
                    <p className="text-sm text-slate-300 max-w-md mb-6">
                      प्रत्येक पाठको भिडियो हेरेपछि १० अंकको परीक्षामा कम्तीमा ५ अंक प्राप्त गरेपछि मात्र अर्को पाठ स्वतः खुल्दछ।
                    </p>
                    <button
                      type="button"
                      onClick={() => onSelectOrder(Math.max(1, completedCount + 1))}
                      className="px-5 py-2.5 text-sm font-medium bg-indigo-700 hover:bg-indigo-600 text-white rounded-lg transition-colors cursor-pointer"
                    >
                      खुला पाठ {Math.max(1, completedCount + 1)} मा जानुहोस्
                    </button>
                  </>
                )}
              </div>
            ) : mediaLoading ? (
              <div className="w-full h-full flex items-center justify-center text-slate-300 text-sm">
                भिडियो पाठ लोड हुँदैछ...
              </div>
            ) : mediaError ? (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-amber-300 text-sm">
                <ShieldAlert className="w-8 h-8 mb-2" />
                <p>{mediaError}</p>
              </div>
            ) : youtubeEmbed ? (
              <iframe
                src={youtubeEmbed}
                title={currentLesson.title}
                className="w-full h-full border-0 relative z-10"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : media?.videoUrl ? (
              <video
                src={media.videoUrl}
                controls
                controlsList={isAdmin ? undefined : 'nodownload noplaybackrate'}
                disablePictureInPicture={!isAdmin}
                onContextMenu={(e) => {
                  if (!isAdmin) e.preventDefault();
                }}
                className="w-full h-full bg-black relative z-10"
              />
            ) : (
              /* Interactive Sanskrit Video Lesson Stage when no external URL is pasted yet */
              <div className="w-full h-full relative flex flex-col justify-between p-6 sm:p-8 text-white">
                {!posterImgFailed && (
                  <img
                    src="/src/assets/images/lesson_manuscript_stilllife_1796815165183.jpg"
                    alt={currentLesson.title}
                    referrerPolicy="no-referrer"
                    onError={() => setPosterImgFailed(true)}
                    className="absolute inset-0 w-full h-full object-cover opacity-35"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/80 to-slate-950/70" />

                <div className="relative z-10 flex items-center justify-between text-xs text-slate-300">
                  <span>
                    पाठ {String(currentLesson.order).padStart(2, '0')} · {currentLesson.moduleTitle}
                  </span>
                  <span className="font-mono-tabular">
                    {formatTime(elapsedSeconds)} / {formatTime(totalDurationSec)}
                  </span>
                </div>

                <div className="relative z-10 my-auto space-y-3 max-w-2xl">
                  <p className="text-sm sm:text-base font-medium text-amber-300">
                    {currentLesson.sanskritTitle}
                  </p>
                  <h2 className="font-display text-xl sm:text-3xl font-semibold leading-snug">
                    {currentLesson.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed line-clamp-3">
                    {media?.studyNotes || currentLesson.description}
                  </p>
                </div>

                <div className="relative z-30 space-y-3">
                  <input
                    type="range"
                    min={0}
                    max={totalDurationSec}
                    value={elapsedSeconds}
                    onChange={(e) => setElapsedSeconds(Number(e.target.value))}
                    aria-label="भिडियो समय"
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsPlayingSlide((p) => !p)}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium bg-indigo-700 hover:bg-indigo-600 text-white rounded-lg transition-colors cursor-pointer"
                      >
                        {isPlayingSlide ? (
                          <>
                            <Pause className="w-4 h-4" />
                            <span>रोक्नुहोस्</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4" />
                            <span>अध्ययन प्ले गर्नुहोस्</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlayingSlide(false);
                          setElapsedSeconds(0);
                        }}
                        className="p-2 text-slate-300 hover:text-white bg-slate-800/80 rounded-lg cursor-pointer"
                        title="पुनः सुरु"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    </div>
                    {!isAdmin && (
                      <span className="text-xs text-slate-400 hidden sm:inline">
                        स्क्रिनसट र रेकर्डिङ सुरक्षित प्रणाली सक्रिय
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 10-Mark Exam Card directly below the Video */}
          {canWatchLesson && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-medium text-indigo-800">
                    <ClipboardCheck className="w-4 h-4" />
                    <span>पाठ {currentLesson.order} मूल्याङ्कन परीक्षा · पूर्णाङ्क १० · उत्तीर्णाङ्क ५</span>
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    भिडियो हेरिसक्नुभयो? अब १० अंकको परीक्षा दिनुहोस्
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    {isLessonPassed
                      ? `तपाईंले यो पाठको परीक्षा उत्तीर्ण गरिसक्नुभएको छ (${savedQuizResult ? `${savedQuizResult.score}/10` : `${lastAttemptScore ?? 10}/10`})।`
                      : 'अर्को पाठ खोल्न र प्रगति सुरक्षित गर्न कम्तीमा ५ अंक प्राप्त गर्नु अनिवार्य छ।'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  {canAdvanceToNext && (
                    <button
                      type="button"
                      onClick={() => onSelectOrder(currentLesson.order + 1)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>अर्को पाठ {currentLesson.order + 1} मा जानुहोस्</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setExamOpen((prev) => !prev)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ClipboardCheck className="w-4 h-4" />
                    <span>
                      {examOpen
                        ? 'परीक्षा लुकाउनुहोस्'
                        : isLessonPassed
                          ? 'पुनः अभ्यास परीक्षा दिनुहोस्'
                          : 'परीक्षा दिनुहोस्'}
                    </span>
                  </button>
                </div>
              </div>

              {examOpen && (
                <form
                  onSubmit={(e) => void handleSubmitExam(e)}
                  className="pt-5 border-t border-slate-200 space-y-6"
                >
                  {lastAttemptSubmitted && lastAttemptScore !== null && (
                    <div
                      className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                        lastAttemptScore >= 5
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                          : 'bg-red-50 border-red-200 text-red-950'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {lastAttemptScore >= 5 ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <p className="text-sm font-semibold tabular-nums">
                            तपाईंको प्राप्ताङ्क: {lastAttemptScore} / १० अंक (
                            {lastAttemptScore >= 5 ? 'उत्तीर्ण — Passed' : 'अनुत्तीर्ण — Failed'})
                          </p>
                          <p className="text-xs mt-1">
                            {lastAttemptScore >= 5
                              ? !firebaseUser
                                ? 'बधाई छ! अर्को पाठमा प्रगति सेभ गर्न कृपया लगइन गर्नुहोस्।'
                                : userProfile?.accessStatus !== 'approved' && !isAdmin
                                  ? 'तपाईंले नमूना परीक्षा पास गर्नुभयो! पाठ २ देखि २२ खोल्न शुल्क भुक्तानी स्वीकृत हुनुपर्दछ।'
                                  : currentLesson.order < totalLessons
                                    ? `बधाई छ! अब पाठ ${currentLesson.order + 1} खुलेको छ।`
                                    : 'बधाई छ! तपाईंले २२ वटै पाठ सफलतापूर्वक सम्पन्न गर्नुभयो!'
                              : 'अघि बढ्न कम्तीमा ५ अंक आवश्यक छ। गलत भएका उत्तर समीक्षा गरी पुनः परीक्षा दिनुहोस्।'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleRetakeExam}
                        className="px-4 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        पुनः परीक्षा दिनुहोस्
                      </button>
                    </div>
                  )}

                  <div className="space-y-5">
                    {lessonQuestions.map((q, qIdx) => {
                      const chosen = answers[q.id];
                      return (
                        <div
                          key={q.id}
                          className="p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
                        >
                          <p className="text-sm font-semibold text-slate-900">
                            <span className="font-mono-tabular text-indigo-800 mr-2">
                              {qIdx + 1}.
                            </span>
                            {q.prompt}
                            <span className="text-xs font-normal text-slate-500 ml-2">
                              ({(10 / lessonQuestions.length).toFixed(1).replace(/\.0$/, '')} अंक)
                            </span>
                          </p>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {q.options.map((opt, optIdx) => {
                              const isSelected = chosen === optIdx;
                              const isCorrect = q.correctIndex === optIdx;

                              let optionStyle =
                                'bg-white border-slate-200 text-slate-800 hover:bg-slate-100';
                              if (lastAttemptSubmitted) {
                                if (isCorrect) {
                                  optionStyle =
                                    'bg-emerald-50 border-emerald-500 text-emerald-950 font-medium';
                                } else if (isSelected && !isCorrect) {
                                  optionStyle =
                                    'bg-red-50 border-red-400 text-red-900';
                                }
                              } else if (isSelected) {
                                optionStyle =
                                  'bg-indigo-50 border-indigo-700 text-indigo-950 font-medium';
                              }

                              return (
                                <button
                                  key={`${q.id}-${optIdx}`}
                                  type="button"
                                  disabled={lastAttemptSubmitted}
                                  onClick={() => handleSelectOption(q.id, optIdx)}
                                  className={`text-left px-3.5 py-2.5 text-sm border rounded-lg transition-colors flex items-center gap-2.5 cursor-pointer disabled:cursor-default ${optionStyle}`}
                                >
                                  <span className="w-5 h-5 rounded-full border border-current flex items-center justify-center text-xs font-mono-tabular shrink-0">
                                    {['क', 'ख', 'ग', 'घ'][optIdx]}
                                  </span>
                                  <span>{opt}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {examError && (
                    <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
                      {examError}
                    </p>
                  )}

                  {!lastAttemptSubmitted && (
                    <div className="flex items-center justify-between gap-4 pt-2">
                      <p className="text-xs text-slate-500 tabular-nums">
                        उत्तर छानिएका: {Object.keys(answers).length} / {lessonQuestions.length}
                      </p>
                      <button
                        type="submit"
                        disabled={submittingExam}
                        className="px-6 py-2.5 text-sm font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {submittingExam ? 'जाँच गरिँदैछ...' : 'परीक्षा पेस गर्नुहोस्'}
                      </button>
                    </div>
                  )}
                </form>
              )}
            </div>
          )}

          {/* Lesson Description & Vocabulary */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div className="border-b border-slate-200 pb-4">
              <p className="text-xs text-slate-500 tabular-nums">
                {currentLesson.moduleTitle} · {currentLesson.durationMinutes} मिनेट
              </p>
              <h2 className="text-lg sm:text-xl font-semibold text-slate-900 mt-1">
                {currentLesson.sanskritTitle}
              </h2>
            </div>

            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                  पाठको विवरण
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {currentLesson.description}
                </p>
              </div>

              {canWatchLesson && media?.studyNotes && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                    अध्ययन टिपोट (Study Notes)
                  </h3>
                  <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-4">
                    {media.studyNotes}
                  </p>
                </div>
              )}

              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2.5">
                  मुख्य संस्कृत शब्दावली
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {currentLesson.keyVocabulary.map((vocab) => (
                    <div
                      key={vocab}
                      className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 flex items-center gap-2"
                    >
                      <BookOpen className="w-4 h-4 text-indigo-700 shrink-0" />
                      <span>{vocab}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* पाठ्यसामग्री (Structured Study Materials & Extra Practice) */}
          {canWatchLesson && studyMaterial && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="border-b border-slate-200 pb-4">
                <p className="text-xs font-medium text-indigo-800 inline-flex items-center gap-1.5">
                  <BookOpenCheck className="w-4 h-4" />
                  <span>पाठ {currentLesson.order} · थप सन्दर्भ तथा अभ्यास</span>
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 mt-1">
                  पाठ्यसामग्री
                </h2>
              </div>

              {studyMaterial.summary && (
                <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                  {studyMaterial.summary}
                </p>
              )}

              {studyMaterial.sections.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {studyMaterial.sections.map((section, sIdx) => (
                    <div
                      key={`${section.heading}-${sIdx}`}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3"
                    >
                      <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-2">
                        {section.heading}
                      </h3>
                      <ul className="space-y-2 text-sm text-slate-800">
                        {section.items.map((item, iIdx) => (
                          <li key={iIdx} className="leading-snug flex items-start gap-2">
                            <span className="text-indigo-700 font-mono-tabular text-xs mt-0.5">
                              {iIdx + 1}.
                            </span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}

              {studyMaterial.practiceExercises.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">
                    थप अभ्यास (Extra Practice)
                  </h3>
                  <div className="space-y-3">
                    {studyMaterial.practiceExercises.map((ex, idx) => {
                      const isRevealed = Boolean(revealedExercises[idx]);
                      return (
                        <div
                          key={idx}
                          className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <p className="text-sm font-medium text-slate-900">
                              <span className="font-mono-tabular text-indigo-800 mr-2">
                                अभ्यास {idx + 1}:
                              </span>
                              {ex.prompt}
                            </p>
                            {ex.answer && (
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedExercises((prev) => ({
                                    ...prev,
                                    [idx]: !prev[idx],
                                  }))
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {isRevealed ? (
                                  <>
                                    <EyeOff className="w-3.5 h-3.5" />
                                    <span>उत्तर लुकाउनुहोस्</span>
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>उत्तर हेर्नुहोस्</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                          {isRevealed && ex.answer && (
                            <p className="text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5">
                              उत्तर: {ex.answer}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Student Doubts & Lesson Error Reporting / Suggestions */}
          {canWatchLesson && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="border-b border-slate-200 pb-4">
                <p className="text-xs font-medium text-indigo-800 inline-flex items-center gap-1.5">
                  <MessageSquarePlus className="w-4 h-4" />
                  <span>पाठ {currentLesson.order} · अस्पष्टता तथा पाठ सुधार सुझाव</span>
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 mt-1">
                  नबुझेको कुरा सोध्नुहोस् वा पाठको त्रुटि जानकारी दिनुहोस्
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  यस पाठमा नबुझिएका विषय सोध्न वा भिडियो, पाठ्यसामग्री र प्रश्नमा कुनै त्रुटि देखिएमा सिधै एडमिनलाई पठाउनुहोस्।
                </p>
              </div>

              {!firebaseUser ? (
                <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <p className="text-sm text-slate-700">
                    प्रश्न सोध्न वा पाठ त्रुटि/सुझाव पठाउन र समाधानको स्थिति हेर्न कृपया Google बाट लगइन गर्नुहोस्।
                  </p>
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    disabled={authBusy}
                    className="px-4 py-2 text-xs font-medium bg-indigo-800 hover:bg-indigo-900 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Google बाट लगइन गर्नुहोस्
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => void handleSubmitLessonFeedback(e)}
                  className="space-y-4"
                >
                  <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg w-fit">
                    <button
                      type="button"
                      onClick={() => {
                        setFeedbackType('doubt');
                        setFeedbackError(null);
                      }}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        feedbackType === 'doubt'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      नबुझेको कुरा / प्रश्न सोध्नुहोस्
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFeedbackType('error_suggestion');
                        setFeedbackError(null);
                      }}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        feedbackType === 'error_suggestion'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      पाठ त्रुटि / सुझाव दिनुहोस्
                    </button>
                  </div>

                  <div>
                    <textarea
                      rows={3}
                      maxLength={SCHEMA_LIMITS.FEEDBACK_MESSAGE_MAX}
                      value={feedbackMessage}
                      onChange={(e) => {
                        setFeedbackMessage(e.target.value);
                        setFeedbackError(null);
                      }}
                      placeholder={
                        feedbackType === 'doubt'
                          ? 'यस पाठमा नबुझिएको श्लोक, शब्द वा व्याकरणको भाग यहाँ लेखेर सोध्नुहोस्...'
                          : 'यस पाठको भिडियो, पाठ्यसामग्री वा प्रश्नमा देखिएको त्रुटि वा सुधारको सुझाव यहाँ लेख्नुहोस्...'
                      }
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-700"
                    />
                  </div>

                  {feedbackError && (
                    <p className="text-xs sm:text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2">
                      {feedbackError}
                    </p>
                  )}
                  {feedbackSuccess && (
                    <p className="text-xs sm:text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2">
                      {feedbackSuccess}
                    </p>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={submittingFeedback}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" />
                      <span>
                        {submittingFeedback ? 'पठाइँदैछ...' : 'एडमिनलाई पठाउनुहोस्'}
                      </span>
                    </button>
                  </div>
                </form>
              )}

              {/* Student's Submitted Doubts / Suggestions for this Lesson */}
              {firebaseUser && myLessonFeedback.length > 0 && (
                <div className="pt-5 border-t border-slate-200 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    यस पाठमा तपाईंले पठाउनुभएका प्रश्न र सुझावहरू ({myLessonFeedback.length})
                  </h3>
                  <div className="space-y-3">
                    {myLessonFeedback.map((item) => (
                      <div
                        key={item.id}
                        className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <span>
                            {item.type === 'doubt'
                              ? 'अस्पष्टता / प्रश्न'
                              : 'पाठ त्रुटि / सुझाव'}
                            {item.createdAt
                              ? ` · ${item.createdAt.toDate().toLocaleDateString('ne-NP')}`
                              : ''}
                          </span>
                          {item.status === 'resolved' ? (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>समस्या सुधार गरिएको छ</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-medium text-amber-700">
                              <Clock className="w-3.5 h-3.5" />
                              <span>समीक्षाको प्रतीक्षामा</span>
                            </span>
                          )}
                        </div>

                        <p className="text-sm text-slate-900 leading-relaxed whitespace-pre-wrap">
                          {item.message}
                        </p>

                        {item.status === 'resolved' && (
                          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-950 space-y-1">
                            <p className="font-semibold text-emerald-800 flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>समस्या सुधार गरिएको छ</span>
                            </p>
                            {item.adminReply && (
                              <p className="text-xs sm:text-sm text-emerald-900 leading-relaxed">
                                एडमिनको जवाफ: {item.adminReply}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Zone: 22-Video Sequential Playlist */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              २२ क्रमिक भिडियो पाठ
            </h2>
            <span className="text-xs font-mono-tabular text-slate-500">
              {completedCount}/{totalLessons}
            </span>
          </div>
          <div className="divide-y divide-slate-100 max-h-[720px] overflow-y-auto">
            {lessons.map((lesson) => {
              const isSelected = lesson.order === currentLesson.order;
              const isCompleted = completedSet.has(lesson.id);
              const unlocked =
                isAdmin ||
                isInstructor ||
                lesson.isFreePreview ||
                (userProfile?.accessStatus === 'approved' &&
                  (isCompleted || lesson.order <= completedCount + 1));

              return (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => onSelectOrder(lesson.order)}
                  className={`w-full text-left px-4 py-3.5 flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                    isSelected ? 'bg-indigo-50/90' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="mt-0.5 shrink-0">
                      {isCompleted ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : unlocked ? (
                        <Play
                          className={`w-4 h-4 ${
                            isSelected ? 'text-indigo-800' : 'text-slate-500'
                          }`}
                        />
                      ) : (
                        <Lock className="w-4 h-4 text-slate-400" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium leading-snug ${
                          isSelected
                            ? 'text-indigo-900'
                            : unlocked
                              ? 'text-slate-900'
                              : 'text-slate-500'
                        }`}
                      >
                        {String(lesson.order).padStart(2, '0')}. {lesson.title}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-slate-500 mt-1 tabular-nums">
                        <Clock className="w-3 h-3" />
                        <span>{lesson.durationMinutes} मिनेट</span>
                        {lesson.isFreePreview && <span>· निःशुल्क</span>}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
