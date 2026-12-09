import { useEffect, useState } from 'react';
import { CheckCircle2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { getQuizForLesson } from '../data/sanskritQuizzes';
import { clampText, db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { LessonMetadata, LessonQuiz, QuizQuestion } from '../types/course';

interface QuizBuilderModalProps {
  lesson: LessonMetadata;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function createBlankQuestion(lessonOrder: number, index: number): QuizQuestion {
  return {
    id: `l${lessonOrder}-custom-${Date.now().toString(36)}-${index}`,
    prompt: '',
    options: ['', '', '', ''],
    correctIndex: 0,
  };
}

export function QuizBuilderModal({ lesson, onClose, onSaved }: QuizBuilderModalProps) {
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [hasCustomDoc, setHasCustomDoc] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadQuiz() {
      setLoading(true);
      setErrorMsg(null);
      const path = `lessonQuizzes/${lesson.id}`;
      try {
        const snap = await getDoc(doc(db, 'lessonQuizzes', lesson.id));
        if (!cancelled) {
          if (snap.exists()) {
            const data = snap.data() as LessonQuiz;
            setQuestions(data.questions.map((q) => ({ ...q, options: [...q.options] as [string, string, string, string] })));
            setHasCustomDoc(true);
          } else {
            setQuestions(
              getQuizForLesson(lesson).map((q) => ({
                ...q,
                options: [...q.options] as [string, string, string, string],
              })),
            );
            setHasCustomDoc(false);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setQuestions(getQuizForLesson(lesson));
          setHasCustomDoc(false);
          handleFirestoreError(err, OperationType.GET, path);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadQuiz();
    return () => {
      cancelled = true;
    };
  }, [lesson]);

  const handleAddQuestion = () => {
    if (questions.length >= 10) return;
    setQuestions((prev) => [...prev, createBlankQuestion(lesson.order, prev.length + 1)]);
  };

  const handleStartBlank = () => {
    setQuestions([createBlankQuestion(lesson.order, 1)]);
    setErrorMsg(null);
  };

  const handleRemoveQuestion = (idx: number) => {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handlePromptChange = (idx: number, val: string) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, prompt: val } : q)),
    );
  };

  const handleOptionChange = (qIdx: number, optIdx: number, val: string) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts = [...q.options] as [string, string, string, string];
        nextOpts[optIdx] = val;
        return { ...q, options: nextOpts };
      }),
    );
  };

  const handleCorrectChange = (qIdx: number, optIdx: 0 | 1 | 2 | 3) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === qIdx ? { ...q, correctIndex: optIdx } : q)),
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (questions.length < 1 || questions.length > 10) {
      setErrorMsg('प्रश्न सङ्ख्या १ देखि १० भित्र हुनुपर्दछ।');
      return;
    }

    const sanitized: QuizQuestion[] = [];
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const cleanPrompt = clampText(q.prompt, 500);
      const cleanOpts = q.options.map((o) => clampText(o, 200)) as [
        string,
        string,
        string,
        string,
      ];
      if (!cleanPrompt) {
        setErrorMsg(`प्रश्न ${i + 1} खाली छ। कृपया प्रश्न लेख्नुहोस्।`);
        return;
      }
      if (cleanOpts.some((o) => !o)) {
        setErrorMsg(`प्रश्न ${i + 1} का चारवटै विकल्प (क, ख, ग, घ) भर्नुहोस्।`);
        return;
      }
      sanitized.push({
        id: clampText(q.id || `l${lesson.order}-q${i + 1}`, 64),
        prompt: cleanPrompt,
        options: cleanOpts,
        correctIndex: q.correctIndex,
      });
    }

    setSaving(true);
    const path = `lessonQuizzes/${lesson.id}`;
    try {
      const ref = doc(db, 'lessonQuizzes', lesson.id);
      if (hasCustomDoc) {
        await updateDoc(ref, {
          questions: sanitized,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          lessonId: lesson.id,
          order: lesson.order,
          questions: sanitized,
          updatedAt: serverTimestamp(),
        });
      }
      onSaved(`पाठ ${lesson.order} का ${sanitized.length} वटा प्रश्न सफलतापूर्वक सुरक्षित गरियो।`);
      onClose();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      setSaving(false);
    }
  };

  const handleResetToDefault = async () => {
    setSaving(true);
    const path = `lessonQuizzes/${lesson.id}`;
    try {
      if (hasCustomDoc) {
        await deleteDoc(doc(db, 'lessonQuizzes', lesson.id));
      }
      onSaved(`पाठ ${lesson.order} मा डिफल्ट १० प्रश्न पुनःस्थापित गरियो।`);
      onClose();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-indigo-800">
              एडमिन प्रश्न निर्माण तथा सम्पादन स्टुडियो · पाठ {lesson.order}
            </p>
            <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
              {lesson.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
          >
            बन्द गर्नुहोस्
          </button>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">
            प्रश्नहरू लोड हुँदैछन्...
          </div>
        ) : (
          <form onSubmit={(e) => void handleSave(e)} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
              <div className="text-xs text-slate-600 tabular-nums">
                कुल प्रश्न: <strong className="text-slate-900">{questions.length} / १०</strong> ·{' '}
                पूर्णाङ्क १० (उत्तीर्णाङ्क ५) ·{' '}
                <span>{hasCustomDoc ? 'एडमिन कस्टम प्रश्न सक्रिय' : 'डिफल्ट प्रश्न टेम्प्लेट'}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleStartBlank}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md cursor-pointer"
                >
                  नयाँबाट सुरु गर्नुहोस्
                </button>
                {hasCustomDoc && (
                  <button
                    type="button"
                    onClick={() => void handleResetToDefault()}
                    disabled={saving}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-md cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>डिफल्टमा फर्काउनुहोस्</span>
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-4">
              {questions.map((q, qIdx) => (
                <div
                  key={q.id}
                  className="p-4 border border-slate-200 rounded-xl bg-white space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-indigo-800 font-mono-tabular">
                      प्रश्न {qIdx + 1}
                    </span>
                    {questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveQuestion(qIdx)}
                        className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-800 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>हटाउनुहोस्</span>
                      </button>
                    )}
                  </div>

                  <div>
                    <input
                      type="text"
                      required
                      maxLength={500}
                      value={q.prompt}
                      onChange={(e) => handlePromptChange(qIdx, e.target.value)}
                      placeholder="यहाँ संस्कृत/नेपाली प्रश्न लेख्नुहोस्..."
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-700"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {([0, 1, 2, 3] as const).map((optIdx) => {
                      const isCorrect = q.correctIndex === optIdx;
                      return (
                        <div
                          key={optIdx}
                          className={`flex items-center gap-2 p-2 rounded-lg border ${
                            isCorrect
                              ? 'border-emerald-500 bg-emerald-50/60'
                              : 'border-slate-200 bg-slate-50/50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleCorrectChange(qIdx, optIdx)}
                            title="सही उत्तर चिन्ह लगाउनुहोस्"
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium shrink-0 cursor-pointer transition-colors ${
                              isCorrect
                                ? 'bg-emerald-700 text-white'
                                : 'bg-white border border-slate-300 text-slate-600 hover:border-emerald-600'
                            }`}
                          >
                            {isCorrect ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              ['क', 'ख', 'ग', 'घ'][optIdx]
                            )}
                          </button>
                          <input
                            type="text"
                            required
                            maxLength={200}
                            value={q.options[optIdx]}
                            onChange={(e) => handleOptionChange(qIdx, optIdx, e.target.value)}
                            placeholder={`विकल्प ${['क', 'ख', 'ग', 'घ'][optIdx]}`}
                            className="flex-1 bg-transparent text-sm text-slate-900 focus:outline-none"
                          />
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    सही उत्तर छान्न बायाँपट्टिको अक्षर (क/ख/ग/घ) बटनमा क्लिक गर्नुहोस्।
                  </p>
                </div>
              ))}
            </div>

            {questions.length < 10 && (
              <button
                type="button"
                onClick={handleAddQuestion}
                className="w-full py-2.5 border border-dashed border-indigo-300 text-indigo-800 hover:bg-indigo-50 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>नयाँ प्रश्न थप्नुहोस् ({questions.length}/१०)</span>
              </button>
            )}

            {errorMsg && (
              <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
                {errorMsg}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                रद्द गर्नुहोस्
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg cursor-pointer disabled:opacity-50"
              >
                {saving ? 'सुरक्षित हुँदैछ...' : 'प्रश्नहरू सुरक्षित गर्नुहोस्'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
