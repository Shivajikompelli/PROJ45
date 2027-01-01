import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { LandingPage } from './pages/LandingPage';

const App = lazy(() => import('./App'));
const CityJobsPage = lazy(() =>
  import('./pages/CityJobsPage').then((m) => ({ default: m.CityJobsPage }))
);
const CompanyProfilePage = lazy(() =>
  import('./pages/CompanyProfilePage').then((m) => ({ default: m.CompanyProfilePage }))
);
const JobDetailPage = lazy(() =>
  import('./pages/JobDetailPage').then((m) => ({ default: m.JobDetailPage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
);
const TermsPage = lazy(() =>
  import('./pages/TermsPage').then((m) => ({ default: m.TermsPage }))
);

function RouteFallback() {
  return (
    <div className="flex min-h-[100dvh] w-full items-center justify-center bg-[#FAF9F6] text-xs font-semibold text-slate-500">
      Loading HireRadar...
    </div>
  );
}

function shouldOpenMapFromLocation(): boolean {
  const path = window.location.pathname;
  if (path === '/map' || path === '/map/') return true;
  if (path !== '/' && path !== '') return false;
  const search = new URLSearchParams(window.location.search);
  const hash = window.location.hash || '';
  return (
    search.has('city') ||
    search.has('company') ||
    search.has('q') ||
    search.has('auth') ||
    search.has('code') ||
    hash.includes('access_token=')
  );
}

export function Router() {
  const [routeKey, setRouteKey] = useState(
    () => `${window.location.pathname}${window.location.search}`
  );

  useEffect(() => {
    const onPopState = () =>
      setRouteKey(`${window.location.pathname}${window.location.search}`);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path: string) => {
    window.history.pushState({}, '', path);
    setRouteKey(path);
    window.scrollTo(0, 0);
  }, []);

  const pathname = routeKey.split('?')[0] || '/';

  if (pathname === '/privacy') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <PrivacyPage onNavigate={navigate} />
      </Suspense>
    );
  }

  if (pathname === '/terms') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <TermsPage onNavigate={navigate} />
      </Suspense>
    );
  }

  const jobMatch = pathname.match(/^\/job\/([^/]+)\/?$/i);
  if (jobMatch) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <JobDetailPage jobId={jobMatch[1]} onNavigate={navigate} />
      </Suspense>
    );
  }

  const cityMatch = pathname.match(/^\/jobs\/([^/]+)\/?$/i);
  if (cityMatch) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <CityJobsPage citySlug={cityMatch[1]} onNavigate={navigate} />
      </Suspense>
    );
  }

  const companyMatch = pathname.match(/^\/company\/([^/]+)\/?$/i);
  if (companyMatch) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <CompanyProfilePage companySlug={companyMatch[1]} onNavigate={navigate} />
      </Suspense>
    );
  }

  if (shouldOpenMapFromLocation()) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <App />
      </Suspense>
    );
  }

  return <LandingPage onNavigate={navigate} />;
}

export default Router;
