import { lazy, Suspense, useCallback, useEffect, useState } from 'react';

const App = lazy(() => import('./App'));
const CityJobsPage = lazy(() =>
  import('./pages/CityJobsPage').then((m) => ({ default: m.CityJobsPage }))
);
const CompanyProfilePage = lazy(() =>
  import('./pages/CompanyProfilePage').then((m) => ({ default: m.CompanyProfilePage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
);
const TermsPage = lazy(() =>
  import('./pages/TermsPage').then((m) => ({ default: m.TermsPage }))
);

function RouteFallback() {
  return (
    <div className="flex min-h-[100dvh] w-full items-center justify-center bg-slate-100 text-xs font-semibold text-slate-500">
      Loading HireRadar...
    </div>
  );
}

export function Router() {
  const [pathname, setPathname] = useState(() => window.location.pathname);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path: string) => {
    window.history.pushState({}, '', path);
    const nextPath = path.split('?')[0] || '/';
    setPathname(nextPath);
    window.scrollTo(0, 0);
  }, []);

  let view = <App />;

  if (pathname === '/privacy') {
    view = <PrivacyPage onNavigate={navigate} />;
  } else if (pathname === '/terms') {
    view = <TermsPage onNavigate={navigate} />;
  } else {
    const cityMatch = pathname.match(/^\/jobs\/([^/]+)\/?$/i);
    const companyMatch = pathname.match(/^\/company\/([^/]+)\/?$/i);
    if (cityMatch) {
      view = <CityJobsPage citySlug={cityMatch[1]} onNavigate={navigate} />;
    } else if (companyMatch) {
      view = <CompanyProfilePage companySlug={companyMatch[1]} onNavigate={navigate} />;
    }
  }

  return <Suspense fallback={<RouteFallback />}>{view}</Suspense>;
}

export default Router;
