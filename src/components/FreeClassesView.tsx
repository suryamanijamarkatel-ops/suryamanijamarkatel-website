import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Edit3, Plus, Trash2, Video } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import {
  DEFAULT_FREE_CLASSES,
  FREE_CLASS_CATEGORIES,
} from '../data/sanskritFreeClasses';
import { clampText, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  SCHEMA_LIMITS,
  type FreeClassCategory,
  type FreeClassItem,
} from '../types/course';

interface FreeClassesViewProps {
  selectedCategory: FreeClassCategory;
  onSelectCategory: (cat: FreeClassCategory) => void;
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

export function FreeClassesView({
  selectedCategory,
  onSelectCategory,
}: FreeClassesViewProps) {
  const { isAdmin, isInstructor } = useAuth();
  const canManage = isAdmin || isInstructor;

  const [customItems, setCustomItems] = useState<FreeClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Add / Edit Modal State (Admin & Instructor only)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [formCategory, setFormCategory] = useState<FreeClassCategory>(selectedCategory);
  const [formTitle, setFormTitle] = useState('');
  const [formVideoUrl, setFormVideoUrl] = useState('');
  const [formSanskrit, setFormSanskrit] = useState('');
  const [formMeaning, setFormMeaning] = useState('');
  const [formOrder, setFormOrder] = useState(1);
  const [saving, setSaving] = useState(false);

  const loadFreeClasses = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'freeClasses'), limit(150)));
      const loaded = snap.docs.map((d) => ({
        ...(d.data() as Omit<FreeClassItem, 'id'>),
        id: d.id,
      }));
      loaded.sort((a, b) => a.order - b.order);
      setCustomItems(loaded);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('offline') || msg.includes('unavailable')) {
        console.warn('Free classes offline fallback active:', msg);
      } else {
        handleFirestoreError(error, OperationType.LIST, 'freeClasses');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFreeClasses();
  }, [loadFreeClasses]);

  const activeCategoryInfo = useMemo(
    () =>
      FREE_CLASS_CATEGORIES.find((c) => c.id === selectedCategory) ||
      FREE_CLASS_CATEGORIES[0],
    [selectedCategory],
  );

  // Combine Firestore items with curated defaults per category (if Firestore has items for a category, show them; otherwise show defaults)
  const categoryItems = useMemo(() => {
    const fromDb = customItems.filter((item) => item.category === selectedCategory);
    if (fromDb.length > 0) {
      return fromDb;
    }
    return DEFAULT_FREE_CLASSES.filter((item) => item.category === selectedCategory);
  }, [customItems, selectedCategory]);

  const hasCustomInCategory = useMemo(
    () => customItems.some((item) => item.category === selectedCategory),
    [customItems, selectedCategory],
  );

  const openAddModal = () => {
    setEditingDocId(null);
    setFormCategory(selectedCategory);
    setFormTitle('');
    setFormVideoUrl('');
    setFormSanskrit('');
    setFormMeaning('');
    setFormOrder(categoryItems.length + 1);
    setModalOpen(true);
  };

  const openEditModal = (item: FreeClassItem, isDefaultFallback: boolean) => {
    setEditingDocId(isDefaultFallback ? null : item.id);
    setFormCategory(item.category);
    setFormTitle(item.title);
    setFormVideoUrl(item.videoUrl);
    setFormSanskrit(item.sanskritText);
    setFormMeaning(item.meaningNepali);
    setFormOrder(item.order);
    setModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSaving(true);
    setStatusMsg(null);
    const payload = {
      category: formCategory,
      title: clampText(formTitle, SCHEMA_LIMITS.LESSON_TITLE_MAX),
      sanskritText: clampText(formSanskrit, SCHEMA_LIMITS.FREE_CLASS_SANSKRIT_MAX),
      meaningNepali: clampText(formMeaning, SCHEMA_LIMITS.FREE_CLASS_MEANING_MAX),
      videoUrl: clampText(formVideoUrl, SCHEMA_LIMITS.VIDEO_URL_MAX),
      order: Math.max(1, Math.min(200, Number(formOrder) || 1)),
      updatedAt: serverTimestamp(),
    };
    try {
      if (editingDocId) {
        await updateDoc(doc(db, 'freeClasses', editingDocId), payload);
        setStatusMsg('निःशुल्क पाठ सफलतापूर्वक अद्यावधिक गरियो।');
      } else {
        await addDoc(collection(db, 'freeClasses'), payload);
        setStatusMsg('नयाँ निःशुल्क पाठ सफलतापूर्वक थपियो।');
      }
      setModalOpen(false);
      await loadFreeClasses();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'freeClasses');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'freeClasses', itemId));
      setStatusMsg('निःशुल्क पाठ हटाइयो।');
      await loadFreeClasses();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `freeClasses/${itemId}`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      {/* Page Header & Category Selector */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-indigo-800">
              संस्कृत भाषा · सबैका लागि खुला अध्ययन सामग्री
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 mt-1">
              निःशुल्क कक्षा — {activeCategoryInfo.label}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {activeCategoryInfo.subtitle}
            </p>
          </div>

          {canManage && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>नयाँ पाठ थप्नुहोस्</span>
            </button>
          )}
        </div>

        {/* 5 Category Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          {FREE_CLASS_CATEGORIES.map((cat) => {
            const isActive = cat.id === selectedCategory;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-indigo-800 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {statusMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm rounded-xl px-5 py-3 flex items-center justify-between">
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-xs font-medium text-emerald-800 hover:underline cursor-pointer"
          >
            बन्द गर्नुहोस्
          </button>
        </div>
      )}

      {/* Content Cards for Active Category */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          निःशुल्क कक्षा सामग्री लोड हुँदैछ...
        </div>
      ) : (
        <div className="space-y-6">
          {categoryItems.map((item, idx) => {
            const isDefaultFallback = !hasCustomInCategory;
            const ytEmbed = item.videoUrl ? getYouTubeEmbedUrl(item.videoUrl) : null;
            return (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <p className="text-xs font-medium text-slate-500 tabular-nums">
                      {activeCategoryInfo.label} · पाठ {idx + 1}
                    </p>
                    <h2 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 mt-1">
                      {item.title}
                    </h2>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(item, isDefaultFallback)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded-lg whitespace-nowrap cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{isDefaultFallback ? 'अनुकूलन गरी सेभ' : 'सम्पादन'}</span>
                      </button>
                      {!isDefaultFallback && isAdmin && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteItem(item.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg whitespace-nowrap cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>हटाउनुहोस्</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Optional Video Embed */}
                {ytEmbed ? (
                  <div className="aspect-video rounded-xl overflow-hidden bg-slate-900 border border-slate-200">
                    <iframe
                      src={ytEmbed}
                      title={item.title}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                ) : item.videoUrl ? (
                  <div className="aspect-video rounded-xl overflow-hidden bg-slate-900 border border-slate-200">
                    <video src={item.videoUrl} controls className="w-full h-full" />
                  </div>
                ) : null}

                {/* Sanskrit Verse / Text */}
                {item.sanskritText && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 sm:p-6">
                    <p className="text-xs font-semibold text-indigo-800 mb-2 inline-flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4" />
                      <span>मूल संस्कृत पाठ</span>
                    </p>
                    <p className="font-display text-base sm:text-lg text-slate-900 leading-loose whitespace-pre-wrap">
                      {item.sanskritText}
                    </p>
                  </div>
                )}

                {/* Nepali Explanation */}
                {item.meaningNepali && (
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-slate-900">
                      नेपाली भावार्थ तथा विवरण
                    </h3>
                    <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {item.meaningNepali}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Admin / Instructor Add or Edit Free Class Modal */}
      {modalOpen && canManage && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h3 className="text-lg font-semibold text-slate-900 inline-flex items-center gap-2">
                <Video className="w-5 h-5 text-indigo-800" />
                <span>{editingDocId ? 'निःशुल्क पाठ सम्पादन' : 'नयाँ निःशुल्क पाठ थप्नुहोस्'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                बन्द गर्नुहोस्
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveItem(e)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    उपशीर्षक (Category)
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as FreeClassCategory)}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    {FREE_CLASS_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    क्रम संख्या
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    required
                    value={formOrder}
                    onChange={(e) => setFormOrder(Number(e.target.value))}
                    className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  शीर्षक
                </label>
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.LESSON_TITLE_MAX}
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="जस्तै: शिव ताण्डव स्तोत्रम्"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  भिडियो URL (वैकल्पिक — YouTube वा MP4 लिङ्क)
                </label>
                <input
                  type="url"
                  maxLength={SCHEMA_LIMITS.VIDEO_URL_MAX}
                  value={formVideoUrl}
                  onChange={(e) => setFormVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  मूल संस्कृत श्लोक / मन्त्र / पाठ
                </label>
                <textarea
                  rows={4}
                  maxLength={SCHEMA_LIMITS.FREE_CLASS_SANSKRIT_MAX}
                  value={formSanskrit}
                  onChange={(e) => setFormSanskrit(e.target.value)}
                  placeholder="यहाँ संस्कृत श्लोक वा मन्त्र लेख्नुहोस्..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  नेपाली भावार्थ तथा व्याख्या
                </label>
                <textarea
                  rows={3}
                  maxLength={SCHEMA_LIMITS.FREE_CLASS_MEANING_MAX}
                  value={formMeaning}
                  onChange={(e) => setFormMeaning(e.target.value)}
                  placeholder="यस पाठको नेपाली अर्थ र विधि यहाँ लेख्नुहोस्..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  रद्द गर्नुहोस्
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'सुरक्षित हुँदैछ...' : 'सुरक्षित गर्नुहोस्'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
