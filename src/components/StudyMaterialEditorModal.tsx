import { useEffect, useState } from 'react';
import { BookOpenCheck, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { getDefaultStudyMaterial } from '../data/sanskritStudyMaterials';
import { clampText, db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  LessonMetadata,
  LessonStudyMaterial,
  PracticeExercise,
  StudyMaterialSection,
} from '../types/course';

interface StudyMaterialEditorModalProps {
  lesson: LessonMetadata;
  isAdmin: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function StudyMaterialEditorModal({
  lesson,
  isAdmin,
  onClose,
  onSaved,
}: StudyMaterialEditorModalProps) {
  const [summary, setSummary] = useState('');
  const [sections, setSections] = useState<StudyMaterialSection[]>([]);
  const [exercises, setExercises] = useState<PracticeExercise[]>([]);
  const [hasCustomDoc, setHasCustomDoc] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadMaterial() {
      setLoading(true);
      setErrorMsg(null);
      const path = `lessonMaterials/${lesson.id}`;
      try {
        const snap = await getDoc(doc(db, 'lessonMaterials', lesson.id));
        if (!cancelled) {
          if (snap.exists()) {
            const data = snap.data() as LessonStudyMaterial;
            setSummary(data.summary || '');
            setSections(data.sections.map((s) => ({ heading: s.heading, items: [...s.items] })));
            setExercises(data.practiceExercises.map((ex) => ({ ...ex })));
            setHasCustomDoc(true);
          } else {
            const fallback = getDefaultStudyMaterial(lesson);
            setSummary(fallback.summary);
            setSections(fallback.sections.map((s) => ({ heading: s.heading, items: [...s.items] })));
            setExercises(fallback.practiceExercises.map((ex) => ({ ...ex })));
            setHasCustomDoc(false);
          }
        }
      } catch (err) {
        if (!cancelled) {
          const fallback = getDefaultStudyMaterial(lesson);
          setSummary(fallback.summary);
          setSections(fallback.sections);
          setExercises(fallback.practiceExercises);
          setHasCustomDoc(false);
          handleFirestoreError(err, OperationType.GET, path);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadMaterial();
    return () => {
      cancelled = true;
    };
  }, [lesson]);

  const handleAddSection = () => {
    if (sections.length >= 8) return;
    setSections((prev) => [...prev, { heading: '', items: [] }]);
  };

  const handleRemoveSection = (idx: number) => {
    setSections((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSectionHeading = (idx: number, heading: string) => {
    setSections((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, heading } : s)),
    );
  };

  const handleSectionItemsText = (idx: number, rawText: string) => {
    const items = rawText.split('\n');
    setSections((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, items } : s)),
    );
  };

  const handleAddExercise = () => {
    if (exercises.length >= 12) return;
    setExercises((prev) => [...prev, { prompt: '', answer: '' }]);
  };

  const handleRemoveExercise = (idx: number) => {
    setExercises((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleExerciseChange = (idx: number, field: 'prompt' | 'answer', value: string) => {
    setExercises((prev) =>
      prev.map((ex, i) => (i === idx ? { ...ex, [field]: value } : ex)),
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanSummary = clampText(summary, 2000);
    const cleanSections: StudyMaterialSection[] = [];
    for (let i = 0; i < sections.length; i++) {
      const heading = clampText(sections[i].heading, 160);
      const items = sections[i].items
        .map((it) => clampText(it, 300))
        .filter((it) => it.length > 0)
        .slice(0, 30);

      if (!heading) {
        setErrorMsg(`खण्ड ${i + 1} को शीर्षक खाली छ (जस्तै: पुल्लिङ्ग शब्दहरू)।`);
        return;
      }
      cleanSections.push({ heading, items });
    }

    const cleanExercises: PracticeExercise[] = [];
    for (let i = 0; i < exercises.length; i++) {
      const prompt = clampText(exercises[i].prompt, 400);
      const answer = clampText(exercises[i].answer, 400);
      if (!prompt) {
        setErrorMsg(`थप अभ्यास ${i + 1} को प्रश्न खाली छ।`);
        return;
      }
      cleanExercises.push({ prompt, answer });
    }

    setSaving(true);
    const path = `lessonMaterials/${lesson.id}`;
    try {
      const ref = doc(db, 'lessonMaterials', lesson.id);
      if (hasCustomDoc) {
        await updateDoc(ref, {
          summary: cleanSummary,
          sections: cleanSections,
          practiceExercises: cleanExercises,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          lessonId: lesson.id,
          order: lesson.order,
          summary: cleanSummary,
          sections: cleanSections,
          practiceExercises: cleanExercises,
          updatedAt: serverTimestamp(),
        });
      }
      onSaved(`पाठ ${lesson.order} को पाठ्यसामग्री सफलतापूर्वक सुरक्षित गरियो।`);
      onClose();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = async () => {
    if (!isAdmin) return;
    setSaving(true);
    const path = `lessonMaterials/${lesson.id}`;
    try {
      if (hasCustomDoc) {
        await deleteDoc(doc(db, 'lessonMaterials', lesson.id));
      }
      onSaved(`पाठ ${lesson.order} को पाठ्यसामग्री डिफल्टमा फर्काइयो।`);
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
            <p className="text-xs font-medium text-indigo-800 inline-flex items-center gap-1.5">
              <BookOpenCheck className="w-4 h-4" />
              <span>पाठ्यसामग्री र थप अभ्यास सम्पादन · पाठ {lesson.order}</span>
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
            पाठ्यसामग्री लोड हुँदैछ...
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleSave(e)}
            className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6"
          >
            {/* Overview Summary */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-800">
                  पाठ्यसामग्रीको मुख्य सारांश र नियम
                </label>
                {hasCustomDoc && isAdmin && (
                  <button
                    type="button"
                    onClick={() => void handleResetDefault()}
                    disabled={saving}
                    className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>डिफल्टमा फर्काउनुहोस्</span>
                  </button>
                )}
              </div>
              <textarea
                rows={3}
                maxLength={2000}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="यस पाठका प्रमुख व्याकरण नियम र अतिरिक्त जानकारी यहाँ लेख्नुहोस्..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-700"
              />
            </div>

            {/* Grouped Word Lists / Reference Sections */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    वर्गीकृत शब्द/उदाहरण खण्डहरू ({sections.length}/८)
                  </h4>
                  <p className="text-xs text-slate-500">
                    जस्तै: पुल्लिङ्ग शब्दहरू, स्त्रीलिङ्ग शब्दहरू, नपुंसकलिङ्ग शब्दहरू (प्रत्येक लाइनमा १ शब्द)
                  </p>
                </div>
                {sections.length < 8 && (
                  <button
                    type="button"
                    onClick={handleAddSection}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>खण्ड थप्नुहोस्</span>
                  </button>
                )}
              </div>

              {sections.map((sec, idx) => (
                <div
                  key={idx}
                  className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <input
                      type="text"
                      required
                      maxLength={160}
                      value={sec.heading}
                      onChange={(e) => handleSectionHeading(idx, e.target.value)}
                      placeholder="खण्ड शीर्षक (जस्तै: पुल्लिङ्ग शब्दहरू)"
                      className="flex-1 px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-700"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveSection(idx)}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                      title="खण्ड हटाउनुहोस्"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={sec.items.join('\n')}
                    onChange={(e) => handleSectionItemsText(idx, e.target.value)}
                    placeholder="प्रत्येक लाइनमा एक-एक शब्द वा उदाहरण लेख्नुहोस्&#10;जस्तै: रामः (राम)&#10;बालकः (केटा)"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-700"
                  />
                </div>
              ))}
            </div>

            {/* Extra Practice Exercises */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    थप अभ्यास प्रश्नोत्तर ({exercises.length}/१२)
                  </h4>
                  <p className="text-xs text-slate-500">
                    विद्यार्थीले स्व-अभ्यास गर्न र उत्तर हेरेर मिलाउन मिल्ने अभ्यासहरू
                  </p>
                </div>
                {exercises.length < 12 && (
                  <button
                    type="button"
                    onClick={handleAddExercise}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>अभ्यास थप्नुहोस्</span>
                  </button>
                )}
              </div>

              {exercises.map((ex, idx) => (
                <div
                  key={idx}
                  className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      अभ्यास {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveExercise(idx)}
                      className="text-xs text-red-600 hover:underline cursor-pointer"
                    >
                      हटाउनुहोस्
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={400}
                    value={ex.prompt}
                    onChange={(e) => handleExerciseChange(idx, 'prompt', e.target.value)}
                    placeholder="अभ्यास प्रश्न वा कार्य..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    maxLength={400}
                    value={ex.answer}
                    onChange={(e) => handleExerciseChange(idx, 'answer', e.target.value)}
                    placeholder="सही उत्तर वा समाधान..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              ))}
            </div>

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
                {saving ? 'सुरक्षित हुँदैछ...' : 'पाठ्यसामग्री सुरक्षित गर्नुहोस्'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
