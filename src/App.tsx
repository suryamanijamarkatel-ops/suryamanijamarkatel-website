import { useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar, type AppView } from './components/Navbar';
import { LandingCurriculumView } from './components/LandingCurriculumView';
import { ClassroomView } from './components/ClassroomView';
import { PaymentGatewayView } from './components/PaymentGatewayView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { ScreenProtectionGuard } from './components/ScreenProtectionGuard';

function AppShell() {
  const { authReady, authError, courseSettings } = useAuth();
  const [activeView, setActiveView] = useState<AppView>('curriculum');
  const [selectedLessonOrder, setSelectedLessonOrder] = useState<number>(1);

  const handleSelectLesson = (order: number) => {
    setSelectedLessonOrder(order);
    setActiveView('classroom');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <ScreenProtectionGuard>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <Navbar activeView={activeView} onNavigate={handleNavigate} />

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
                संस्कृत विद्यापीठ लोड हुँदैछ...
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
          ) : activeView === 'payment' ? (
            <PaymentGatewayView onNavigate={handleNavigate} />
          ) : (
            <AdminDashboardView />
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <p>
              © {new Date().getFullYear()} संस्कृत विद्यापीठ · {courseSettings.teacherName}
            </p>
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => handleNavigate('curriculum')}
                className="hover:text-slate-900 cursor-pointer"
              >
                पाठ्यक्रम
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
                onClick={() => handleNavigate('payment')}
                className="hover:text-slate-900 cursor-pointer"
              >
                शुल्क र पहुँच
              </button>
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
