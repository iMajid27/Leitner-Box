import { NavLink, Outlet } from 'react-router-dom';
import { useApp } from '../context/appContext';

export function Layout() {
  const {
    activeSession,
    settings,
    storageWarnings,
    storageError,
    dismissWarnings,
  } = useApp();

  const hasOngoingSession =
    activeSession !== null && activeSession.phase !== 'completed';

  const getNavClass = ({ isActive }: { isActive: boolean }) =>
    isActive ? 'nav-link nav-link-active' : 'nav-link';

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <div className="row">
            <NavLink to="/" className="app-brand">
              <span className="app-brand-mark" aria-hidden="true">
                L
              </span>
              <span>جعبه لایتنر</span>
            </NavLink>
            {settings.intervalUnit === 'minute' && (
              <span className="badge badge-warning">حالت آزمایشی (دقیقه)</span>
            )}
          </div>

          <nav className="app-nav" aria-label="منوی اصلی">
            <NavLink to="/" end className={getNavClass}>
              مجموعه‌ها
            </NavLink>
            <NavLink to="/study" className={getNavClass}>
              جلسه مطالعه
              {hasOngoingSession && (
                <span className="badge badge-primary">فعال</span>
              )}
            </NavLink>
            <NavLink to="/cards" className={getNavClass}>
              همه کارت‌ها
            </NavLink>
            <NavLink to="/settings" className={getNavClass}>
              تنظیمات
            </NavLink>
          </nav>
        </div>
      </header>

      <main className="app-main">
        {storageWarnings.length > 0 && (
          <div
            className="alert alert-warning"
            role="status"
            style={{ marginBottom: 'var(--space-4)' }}
          >
            <div>
              <strong>بازیابی امن حافظه مرورگر:</strong>
              <ul className="alert-list">
                {storageWarnings.map((warning, index) => (
                  <li key={index}>{warning}</li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={dismissWarnings}
            >
              بستن
            </button>
          </div>
        )}

        {storageError && (
          <div
            className="alert alert-error"
            role="alert"
            style={{ marginBottom: 'var(--space-4)' }}
          >
            <span>{storageError}</span>
          </div>
        )}

        <Outlet />
      </main>
    </div>
  );
}