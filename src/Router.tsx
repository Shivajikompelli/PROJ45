import { useCallback, useEffect, useState } from 'react';
import { App } from './App';
import { CityJobsPage } from './pages/CityJobsPage';
import { CompanyProfilePage } from './pages/CompanyProfilePage';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';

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

  if (pathname === '/privacy') {
    return <PrivacyPage onNavigate={navigate} />;
  }

  if (pathname === '/terms') {
    return <TermsPage onNavigate={navigate} />;
  }

  const cityMatch = pathname.match(/^\/jobs\/([^/]+)\/?$/i);
  if (cityMatch) {
    return <CityJobsPage citySlug={cityMatch[1]} onNavigate={navigate} />;
  }

  const companyMatch = pathname.match(/^\/company\/([^/]+)\/?$/i);
  if (companyMatch) {
    return <CompanyProfilePage companySlug={companyMatch[1]} onNavigate={navigate} />;
  }

  return <App />;
}

export default Router;
