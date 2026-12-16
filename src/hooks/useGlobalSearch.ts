import { useCallback, useEffect, useState } from 'react';
import { cacheGlobalCompany, searchGlobalCompanies } from '../lib/globalDirectory';
import type { CompanyRecord } from '../types/company';

export function useGlobalSearch(searchQuery: string) {
  const [globalLookupMap, setGlobalLookupMap] = useState<Record<string, CompanyRecord>>({});
  const [globalResults, setGlobalResults] = useState<CompanyRecord[]>([]);
  const [isSearchingGlobal, setIsSearchingGlobal] = useState(false);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setGlobalResults([]);
      setIsSearchingGlobal(false);
      return;
    }
    let cancelled = false;
    setIsSearchingGlobal(true);
    const timer = window.setTimeout(() => {
      searchGlobalCompanies(q).then((res) => {
        if (!cancelled) {
          setGlobalResults(res);
          setIsSearchingGlobal(false);
        }
      });
    }, 380);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  const registerAndCacheGlobalCompany = useCallback(
    (company: CompanyRecord, onCached?: (updated: CompanyRecord) => void) => {
      setGlobalLookupMap((prev) => ({ ...prev, [company.id]: company }));
      cacheGlobalCompany(company).then((saved) => {
        if (saved && onCached) {
          onCached({ ...company, directorySource: 'crowd_cached' });
        }
      });
    },
    []
  );

  return {
    globalLookupMap,
    globalResults,
    isSearchingGlobal,
    registerAndCacheGlobalCompany,
  };
}
