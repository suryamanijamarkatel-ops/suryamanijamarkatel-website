import { useState } from 'react';
import { LogIn, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export type AppView = 'curriculum' | 'classroom' | 'payment' | 'admin';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
}

export function Navbar({ activeView, onNavigate }: NavbarProps) {
  const { firebaseUser, userProfile, isAdmin, isInstructor, authBusy, signInWithGoogle, signOutUser } =
    useAuth();
  const [logoFailed, setLogoFailed] = useState(false);

  const canManage = isAdmin || isInstructor;

  const navItems: { id: AppView; label: string }[] = [
    { id: 'curriculum', label: 'पाठ्यक्रम' },
    { id: 'classroom', label: 'कक्षा कक्ष' },
    { id: 'payment', label: 'शुल्क र पहुँच' },
    ...(canManage ? [{ id: 'admin' as AppView, label: 'व्यवस्थापन' }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand logo + wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('curriculum')}
          className="inline-flex items-center gap-2.5 font-display text-lg sm:text-xl font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-700 rounded"
        >
          {!logoFailed && (
            <img
              src="/src/assets/images/youtube_channel_logo.jpg"
              alt="संस्कृतभाषा लोगो"
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="w-9 h-9 rounded-md object-contain bg-white shrink-0"
            />
          )}
          <span>संस्कृत विद्यापीठ</span>
        </button>

        {/* Zone 2: 3–4 clean single-line text nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  isActive
                    ? 'text-indigo-800 border-indigo-800 font-semibold'
                    : 'border-transparent hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {firebaseUser ? (
            <button
              type="button"
              onClick={() => void signOutUser()}
              disabled={authBusy}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              title={userProfile?.displayName || firebaseUser.email || 'लगआउट'}
            >
              <span className="max-w-[130px] truncate">
                {userProfile?.displayName || firebaseUser.displayName || 'मेरो खाता'}
              </span>
              <LogOut className="w-4 h-4 text-slate-500 shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={authBusy}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>लगइन गर्नुहोस्</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-4 overflow-x-auto">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                isActive ? 'bg-indigo-50 text-indigo-800' : 'text-slate-600'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </header>
  );
}
