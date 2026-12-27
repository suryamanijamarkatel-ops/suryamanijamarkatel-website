import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Edit3,
  Headphones,
  Plus,
  Search,
  Trash2,
  Video,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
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

type StotraViewTab = 'listen' | 'learn';

function resolveVideoSource(rawUrl: string): { kind: 'iframe' | 'video'; src: string } | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) return { kind: 'iframe', src: `https://www.youtube.com/embed/${v}` };
      if (parsed.pathname.startsWith('/embed/')) return { kind: 'iframe', src: trimmed };
      const shortsMatch = parsed.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]+)/);
      if (shortsMatch) {
        return { kind: 'iframe', src: `https://www.youtube.com/embed/${shortsMatch[1]}` };
      }
      const liveMatch = parsed.pathname.match(/^\/live\/([a-zA-Z0-9_-]+)/);
      if (liveMatch) {
        return { kind: 'iframe', src: `https://www.youtube.com/embed/${liveMatch[1]}` };
      }
    }
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      if (id) return { kind: 'iframe', src: `https://www.youtube.com/embed/${id}` };
    }
    if (host.includes('drive.google.com')) {
      const driveMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      if (driveMatch) {
        return { kind: 'iframe', src: `https://drive.google.com/file/d/${driveMatch[1]}/preview` };
      }
    }
    return { kind: 'video', src: trimmed };
  } catch {
    return null;
  }
}

function VideoPlayerBox({
  url,
  title,
  emptyTitle,
  emptySubtitle,
}: {
  url: string;
  title: string;
  emptyTitle: string;
  emptySubtitle: string;
}) {
  const source = resolveVideoSource(url);
  if (!source) {
    return (
      <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-8 text-center space-y-2">
        <Video className="w-8 h-8 text-slate-400 mx-auto" />
        <p className="text-sm font-medium text-slate-800">{emptyTitle}</p>
        <p className="text-xs text-slate-500 max-w-md mx-auto">{emptySubtitle}</p>
      </div>
    );
  }
  return (
    <div className="aspect-video rounded-xl overflow-hidden bg-slate-900 border border-slate-200">
      {source.kind === 'iframe' ? (
        <iframe
          src={source.src}
          title={title}
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <video src={source.src} controls playsInline className="w-full h-full bg-black" />
      )}
    </div>
  );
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

  // Stotra browser state: selectable list -> detail view with Listen & Learn tabs
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [stotraTab, setStotraTab] = useState<StotraViewTab>('listen');
  const [searchQuery, setSearchQuery] = useState('');

  // Add / Edit Modal State (Admin & Instructor only)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [formCategory, setFormCategory] = useState<FreeClassCategory>(selectedCategory);
  const [formTitle, setFormTitle] = useState('');
  const [formListenVideoUrl, setFormListenVideoUrl] = useState('');
  const [formLearnVideoUrl, setFormLearnVideoUrl] = useState('');
  const [formSanskrit, setFormSanskrit] = useState('');
  const [formMeaning, setFormMeaning] = useState('');
  const [formOrder, setFormOrder] = useState(1);
  const [saving, setSaving] = useState(false);

  // In-app delete confirmation state (Admin only)
  const [pendingDelete, setPendingDelete] = useState<{
    item: FreeClassItem;
    isDefault: boolean;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Reset detail selection when switching category
  useEffect(() => {
    setSelectedItemId(null);
    setStotraTab('listen');
    setSearchQuery('');
  }, [selectedCategory]);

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

  // Merge Firestore items with curated defaults (respecting hidden tombstones & overrides)
  const categoryItems = useMemo(() => {
    const hiddenIds = new Set(
      customItems.filter((item) => item.hidden === true).map((item) => item.id),
    );
    const fromDb = customItems.filter(
      (item) => item.hidden !== true && item.category === selectedCategory,
    );
    const defaults = DEFAULT_FREE_CLASSES.filter(
      (item) => item.category === selectedCategory && !hiddenIds.has(item.id),
    );
    if (fromDb.length === 0) {
      return defaults.map((item) => ({ item, isDefault: true }));
    }
    const dbIds = new Set(fromDb.map((i) => i.id));
    const dbTitles = new Set(fromDb.map((i) => i.title.trim().toLowerCase()));
    const merged: { item: FreeClassItem; isDefault: boolean }[] = [
      ...fromDb.map((item) => ({ item, isDefault: false })),
      ...defaults
        .filter((d) => !dbIds.has(d.id) && !dbTitles.has(d.title.trim().toLowerCase()))
        .map((item) => ({ item, isDefault: true })),
    ];
    merged.sort((a, b) => a.item.order - b.item.order);
    return merged;
  }, [customItems, selectedCategory]);

  const filteredCategoryItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return categoryItems;
    return categoryItems.filter(
      ({ item }) =>
        item.title.toLowerCase().includes(q) ||
        item.sanskritText.toLowerCase().includes(q) ||
        item.meaningNepali.toLowerCase().includes(q),
    );
  }, [categoryItems, searchQuery]);

  const activeEntry = useMemo(() => {
    if (!selectedItemId) return null;
    return categoryItems.find((entry) => entry.item.id === selectedItemId) || null;
  }, [categoryItems, selectedItemId]);

  const openAddModal = () => {
    setEditingDocId(null);
    setFormCategory(selectedCategory);
    setFormTitle('');
    setFormListenVideoUrl('');
    setFormLearnVideoUrl('');
    setFormSanskrit('');
    setFormMeaning('');
    setFormOrder(categoryItems.length + 1);
    setModalOpen(true);
  };

  const openEditModal = (item: FreeClassItem, isDefaultFallback: boolean) => {
    setEditingDocId(isDefaultFallback ? null : item.id);
    setFormCategory(item.category);
    setFormTitle(item.title);
    setFormListenVideoUrl(item.listenVideoUrl || item.videoUrl || '');
    setFormLearnVideoUrl(item.learnVideoUrl || '');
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
    const cleanListenUrl = clampText(formListenVideoUrl, SCHEMA_LIMITS.VIDEO_URL_MAX);
    const cleanLearnUrl = clampText(formLearnVideoUrl, SCHEMA_LIMITS.VIDEO_URL_MAX);
    const payload = {
      category: formCategory,
      title: clampText(formTitle, SCHEMA_LIMITS.LESSON_TITLE_MAX),
      sanskritText: clampText(formSanskrit, SCHEMA_LIMITS.FREE_CLASS_SANSKRIT_MAX),
      meaningNepali: clampText(formMeaning, SCHEMA_LIMITS.FREE_CLASS_MEANING_MAX),
      videoUrl: cleanListenUrl || cleanLearnUrl,
      listenVideoUrl: cleanListenUrl,
      learnVideoUrl: cleanLearnUrl,
      order: Math.max(1, Math.min(200, Number(formOrder) || 1)),
      updatedAt: serverTimestamp(),
    };
    try {
      if (editingDocId) {
        await updateDoc(doc(db, 'freeClasses', editingDocId), payload);
        setStatusMsg('सामग्री सफलतापूर्वक अद्यावधिक गरियो।');
      } else {
        const ref = await addDoc(collection(db, 'freeClasses'), payload);
        setStatusMsg('नयाँ सामग्री सफलतापूर्वक थपियो।');
        if (selectedItemId && selectedCategory === formCategory) {
          setSelectedItemId(ref.id);
        }
      }
      setModalOpen(false);
      await loadFreeClasses();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'freeClasses');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!isAdmin || !pendingDelete) return;
    const { item, isDefault } = pendingDelete;
    setDeleting(true);
    setStatusMsg(null);
    const buildTombstone = (target: FreeClassItem) => ({
      category: target.category,
      title: clampText(target.title, SCHEMA_LIMITS.LESSON_TITLE_MAX) || target.id,
      sanskritText: '',
      meaningNepali: '',
      videoUrl: '',
      listenVideoUrl: '',
      learnVideoUrl: '',
      order: Math.max(1, Math.min(200, Math.round(target.order) || 1)),
      hidden: true,
      updatedAt: serverTimestamp(),
    });
    try {
      if (isDefault) {
        await setDoc(doc(db, 'freeClasses', item.id), buildTombstone(item));
      } else {
        await deleteDoc(doc(db, 'freeClasses', item.id));
        const normalizedTitle = item.title.trim().toLowerCase();
        const matchingDefault = DEFAULT_FREE_CLASSES.find(
          (d) =>
            d.category === item.category &&
            d.title.trim().toLowerCase() === normalizedTitle,
        );
        if (matchingDefault) {
          await setDoc(
            doc(db, 'freeClasses', matchingDefault.id),
            buildTombstone(matchingDefault),
          );
        }
      }
      setStatusMsg(`"${item.title}" सफलतापूर्वक हटाइयो।`);
      if (selectedItemId === item.id) {
        setSelectedItemId(null);
      }
      setPendingDelete(null);
      await loadFreeClasses();
    } catch (error) {
      handleFirestoreError(
        error,
        isDefault ? OperationType.WRITE : OperationType.DELETE,
        `freeClasses/${item.id}`,
      );
    } finally {
      setDeleting(false);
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
            <p className="text-sm text-slate-600 mt-1">{activeCategoryInfo.subtitle}</p>
          </div>

          {canManage && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>नयाँ {activeCategoryInfo.singular} थप्नुहोस्</span>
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

      {/* Main Content: All 5 categories share Catalog Grid -> Detail View with Listen & Learn */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          निःशुल्क कक्षा सामग्री लोड हुँदैछ...
        </div>
      ) : activeEntry ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedItemId(null);
                setStotraTab('listen');
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>सबै {activeCategoryInfo.label}मा फर्कनुहोस्</span>
            </button>

            {canManage && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEditModal(activeEntry.item, activeEntry.isDefault)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>
                    {activeEntry.isDefault
                      ? 'भिडियो/पाठ सम्पादन गरी सेभ'
                      : `${activeCategoryInfo.singular} सम्पादन गर्नुहोस्`}
                  </span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingDelete({
                        item: activeEntry.item,
                        isDefault: activeEntry.isDefault,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>हटाउनुहोस्</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <article className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="border-b border-slate-200 pb-5 space-y-1">
              <p className="text-xs font-medium text-indigo-800 tabular-nums">
                {activeCategoryInfo.label} · क्र.सं. {activeEntry.item.order}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
                {activeEntry.item.title}
              </h2>
            </div>

            {/* Two Core Options: सुन्नुहोस् | पढ्नुहोस् */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setStotraTab('listen')}
                className={`flex items-center gap-3.5 p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  stotraTab === 'listen'
                    ? 'bg-indigo-800 border-indigo-800 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    stotraTab === 'listen'
                      ? 'bg-white/15 text-white'
                      : 'bg-indigo-100 text-indigo-800'
                  }`}
                >
                  <Headphones className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm sm:text-base font-semibold">
                    {activeCategoryInfo.listenLabel}
                  </p>
                  <p
                    className={`text-xs mt-0.5 ${
                      stotraTab === 'listen' ? 'text-indigo-100' : 'text-slate-500'
                    }`}
                  >
                    {activeCategoryInfo.listenHint}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setStotraTab('learn')}
                className={`flex items-center gap-3.5 p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  stotraTab === 'learn'
                    ? 'bg-indigo-800 border-indigo-800 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    stotraTab === 'learn'
                      ? 'bg-white/15 text-white'
                      : 'bg-indigo-100 text-indigo-800'
                  }`}
                >
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm sm:text-base font-semibold">
                    {activeCategoryInfo.learnLabel}
                  </p>
                  <p
                    className={`text-xs mt-0.5 ${
                      stotraTab === 'learn' ? 'text-indigo-100' : 'text-slate-500'
                    }`}
                  >
                    {activeCategoryInfo.learnHint}
                  </p>
                </div>
              </button>
            </div>

            {stotraTab === 'listen' ? (
              <div className="space-y-6">
                <VideoPlayerBox
                  url={activeEntry.item.listenVideoUrl || activeEntry.item.videoUrl || ''}
                  title={`${activeEntry.item.title} — ${activeCategoryInfo.listenLabel}`}
                  emptyTitle={`यस ${activeCategoryInfo.singular}को सुन्ने भिडियो छिट्टै थपिनेछ`}
                  emptySubtitle={
                    canManage
                      ? `माथिको सम्पादन बटन थिचेर "${activeCategoryInfo.listenLabel} भिडियो URL" राख्नुहोस्।`
                      : 'अहिलेका लागि तपाईं तल लेखिएको मूल संस्कृत पाठ पढ्न सक्नुहुन्छ।'
                  }
                />

                {activeEntry.item.sanskritText && (
                  <div className="bg-amber-50/50 border border-amber-200/80 rounded-xl p-6 sm:p-8 space-y-3">
                    <p className="text-xs font-semibold text-indigo-800 inline-flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4" />
                      <span>मूल संस्कृत पाठ (सुन्दै सँगै पढ्नुहोस्)</span>
                    </p>
                    <p className="font-display text-lg sm:text-xl text-slate-900 leading-loose whitespace-pre-wrap">
                      {activeEntry.item.sanskritText}
                    </p>
                  </div>
                )}

                {activeEntry.item.meaningNepali && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 sm:p-6 space-y-1.5">
                    <h3 className="text-sm font-semibold text-slate-900">नेपाली भावार्थ</h3>
                    <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {activeEntry.item.meaningNepali}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-6">
                <VideoPlayerBox
                  url={activeEntry.item.learnVideoUrl || ''}
                  title={`${activeEntry.item.title} — ${activeCategoryInfo.learnLabel}`}
                  emptyTitle={`यस ${activeCategoryInfo.singular}को पढाइएको कक्षा भिडियो छिट्टै थपिनेछ`}
                  emptySubtitle={
                    canManage
                      ? `माथिको सम्पादन बटन थिचेर "${activeCategoryInfo.learnLabel} भिडियो URL" राख्नुहोस्।`
                      : 'अहिलेका लागि तपाईं तलको नेपाली भावार्थ र मूल पाठबाट अभ्यास गर्न सक्नुहुन्छ।'
                  }
                />

                {activeEntry.item.meaningNepali && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 sm:p-6 space-y-1.5">
                    <h3 className="text-sm font-semibold text-slate-900">
                      अर्थ र अध्ययन मार्गदर्शन
                    </h3>
                    <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {activeEntry.item.meaningNepali}
                    </p>
                  </div>
                )}

                {activeEntry.item.sanskritText && (
                  <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-2">
                    <p className="text-xs font-semibold text-slate-600">
                      अभ्यासका लागि मूल संस्कृत सन्दर्भ
                    </p>
                    <p className="font-display text-base sm:text-lg text-slate-900 leading-loose whitespace-pre-wrap">
                      {activeEntry.item.sanskritText}
                    </p>
                  </div>
                )}
              </div>
            )}
          </article>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              जुन {activeCategoryInfo.singular} सुन्न वा पढ्न मन लाग्छ, त्यसमा क्लिक गर्नुहोस्। (
              {categoryItems.length} उपलब्ध)
            </p>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`${activeCategoryInfo.singular} खोज्नुहोस्...`}
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-700"
              />
            </div>
          </div>

          {filteredCategoryItems.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
              खोजिएको नाममा कुनै सामग्री भेटिएन।
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredCategoryItems.map(({ item, isDefault }) => {
                const previewLine = item.sanskritText.split('\n')[0] || item.meaningNepali;
                const hasListenVideo = Boolean(
                  (item.listenVideoUrl || item.videoUrl || '').trim(),
                );
                const hasLearnVideo = Boolean((item.learnVideoUrl || '').trim());
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      setSelectedItemId(item.id);
                      setStotraTab('listen');
                    }}
                    className="group bg-white border border-slate-200 hover:border-indigo-300 rounded-xl p-6 flex flex-col justify-between gap-4 cursor-pointer transition-colors"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-mono-tabular font-medium text-indigo-800">
                          {String(item.order).padStart(2, '0')} · {activeCategoryInfo.singular}
                        </span>
                        {canManage && (
                          <div className="flex items-center gap-2.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditModal(item, isDefault);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-indigo-800 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>सम्पादन</span>
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPendingDelete({ item, isDefault });
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 hover:text-red-800 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>हटाउनुहोस्</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      <h2 className="font-display text-lg font-semibold text-slate-900 group-hover:text-indigo-900 transition-colors leading-snug">
                        {item.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 line-clamp-2 leading-relaxed">
                        {previewLine}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Headphones
                            className={`w-3.5 h-3.5 ${
                              hasListenVideo ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          />
                          <span>सुन्ने</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <BookOpen
                            className={`w-3.5 h-3.5 ${
                              hasLearnVideo ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          />
                          <span>पढ्ने</span>
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-800 group-hover:translate-x-0.5 transition-transform">
                        <span>खोल्नुहोस्</span>
                        <ChevronRight className="w-4 h-4" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Admin / Instructor Add or Edit Modal */}
      {modalOpen && canManage && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h3 className="text-lg font-semibold text-slate-900 inline-flex items-center gap-2">
                <Video className="w-5 h-5 text-indigo-800" />
                <span>
                  {editingDocId
                    ? formCategory === 'stotra'
                      ? 'स्तोत्र सम्पादन'
                      : 'निःशुल्क पाठ सम्पादन'
                    : formCategory === 'stotra'
                      ? 'नयाँ स्तोत्र थप्नुहोस्'
                      : 'नयाँ निःशुल्क पाठ थप्नुहोस्'}
                </span>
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
                <label className="block text-xs font-medium text-slate-700 mb-1">शीर्षक</label>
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

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <p className="text-xs font-semibold text-slate-900">
                  भिडियो लिङ्कहरू (YouTube, Google Drive वा MP4)
                </p>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    सुन्नुहोस् भिडियो URL (गायन / पाठ सुन्ने भिडियो)
                  </label>
                  <input
                    type="url"
                    maxLength={SCHEMA_LIMITS.VIDEO_URL_MAX}
                    value={formListenVideoUrl}
                    onChange={(e) => setFormListenVideoUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    पढ्नुहोस् भिडियो URL (पढाएको / उच्चारण सिकाइएको भिडियो)
                  </label>
                  <input
                    type="url"
                    maxLength={SCHEMA_LIMITS.VIDEO_URL_MAX}
                    value={formLearnVideoUrl}
                    onChange={(e) => setFormLearnVideoUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  मूल संस्कृत श्लोक / मन्त्र / पाठ
                </label>
                <textarea
                  rows={5}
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

      {/* Admin Delete Confirmation Modal */}
      {pendingDelete && isAdmin && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="free-class-delete-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-red-50 text-red-700 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3
                  id="free-class-delete-title"
                  className="text-base font-semibold text-slate-900"
                >
                  के यो सामग्री हटाउने हो?
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  &ldquo;{pendingDelete.item.title}&rdquo; ({activeCategoryInfo.label}) वेबसाइटबाट
                  हट्नेछ।
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer disabled:opacity-50"
              >
                रद्द गर्नुहोस्
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 text-sm font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer disabled:opacity-50"
              >
                {deleting ? 'हटाउँदै...' : 'पक्का हटाउनुहोस्'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
