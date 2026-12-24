import { useState } from 'react';
import { ExternalLink, MessageCircle, Youtube } from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar, type AppView } from './components/Navbar';
import { LandingCurriculumView } from './components/LandingCurriculumView';
import { ClassroomView } from './components/ClassroomView';
import { FreeClassesView } from './components/FreeClassesView';
import { PaymentGatewayView } from './components/PaymentGatewayView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { ScreenProtectionGuard } from './components/ScreenProtectionGuard';
import type { FreeClassCategory } from './types/course';

function formatWhatsappHref(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  const normalized = !digits
    ? '9779845235126'
    : digits.length === 10 && digits.startsWith('9')
      ? `977${digits}`
      : digits;
  return `https://wa.me/${normalized}`;
}

function AppShell() {
  const { authReady, authError, courseSettings, siteConfig } = useAuth();
  const [activeView, setActiveView] = useState<AppView>('curriculum');
  const [selectedLessonOrder, setSelectedLessonOrder] = useState<number>(1);
  const [selectedFreeCategory, setSelectedFreeCategory] = useState<FreeClassCategory>('stotra');

  const handleSelectLesson = (order: number) => {
    setSelectedLessonOrder(order);
    setActiveView('classroom');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectFreeCategory = (category: FreeClassCategory) => {
    setSelectedFreeCategory(category);
    setActiveView('free-classes');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <ScreenProtectionGuard>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <Navbar
          activeView={activeView}
          selectedFreeCategory={selectedFreeCategory}
          onNavigate={handleNavigate}
          onSelectFreeCategory={handleSelectFreeCategory}
        />

        {authError && (
          <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-4">
            <div className="bg-red-50 border border-red-200 text-red-800 text-sm rounded-lg px-4 py-3">
              {authError}
            </div>
          </div>
        )}

        <main className="flex-1">
          {!authReady ? (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                संस्कृत भाषा लोड हुँदैछ...
              </div>
            </div>
          ) : activeView === 'curriculum' ? (
            <LandingCurriculumView
              onSelectLesson={handleSelectLesson}
              onNavigate={handleNavigate}
            />
          ) : activeView === 'classroom' ? (
            <ClassroomView
              selectedOrder={selectedLessonOrder}
              onSelectOrder={setSelectedLessonOrder}
              onNavigate={handleNavigate}
            />
          ) : activeView === 'free-classes' ? (
            <FreeClassesView
              selectedCategory={selectedFreeCategory}
              onSelectCategory={setSelectedFreeCategory}
            />
          ) : activeView === 'payment' ? (
            <PaymentGatewayView onNavigate={handleNavigate} />
          ) : (
            <AdminDashboardView />
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <p>
              © {new Date().getFullYear()} संस्कृत भाषा · {courseSettings.teacherName}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-5">
              <button
                type="button"
                onClick={() => handleNavigate('curriculum')}
                className="hover:text-slate-900 cursor-pointer"
              >
                होम
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('classroom')}
                className="hover:text-slate-900 cursor-pointer"
              >
                कक्षा कक्ष
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('free-classes')}
                className="hover:text-slate-900 cursor-pointer"
              >
                निःशुल्क कक्षा
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('payment')}
                className="hover:text-slate-900 cursor-pointer"
              >
                शुल्क र पहुँच
              </button>
              <span aria-hidden="true" className="text-slate-300 hidden sm:inline">
                |
              </span>
              {siteConfig.youtubeUrl && (
                <a
                  href={siteConfig.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-red-700 hover:underline font-medium"
                >
                  <Youtube className="w-3.5 h-3.5" />
                  <span>YouTube</span>
                </a>
              )}
              {siteConfig.facebookUrl && (
                <a
                  href={siteConfig.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-blue-700 hover:underline font-medium"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Facebook</span>
                </a>
              )}
              <a
                href={formatWhatsappHref(siteConfig.adminWhatsapp)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-medium"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>
        </footer>
      </div>
    </ScreenProtectionGuard>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
