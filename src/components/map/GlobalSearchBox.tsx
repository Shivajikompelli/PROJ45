import { useEffect, useRef, useState } from 'react';
import { Globe, Loader2, MapPin, Search, X } from 'lucide-react';
import type { CompanyRecord } from '../../types/company';

interface GlobalSearchBoxProps {
  query: string;
  globalResults: CompanyRecord[];
  isSearchingGlobal: boolean;
  embedded?: boolean;
  onChange: (value: string) => void;
  onSelectGlobalCompany: (company: CompanyRecord) => void;
}

export function GlobalSearchBox({
  query,
  globalResults,
  isSearchingGlobal,
  embedded = false,
  onChange,
  onSelectGlobalCompany,
}: GlobalSearchBoxProps) {
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const showGlobalDropdown =
    isSearchFocused &&
    query.trim().length >= 2 &&
    (isSearchingGlobal || globalResults.length > 0);

  return (
    <div
      ref={searchBoxRef}
      className={
        embedded
          ? 'relative flex h-full min-w-0 flex-1 items-center'
          : `bento-surface pointer-events-auto relative flex h-11 items-center rounded-2xl px-3.5 transition-all w-full sm:w-64 lg:w-72 ${
              isSearchFocused ? 'ring-2 ring-slate-900/15' : ''
            }`
      }
    >
      <Search className="h-4 w-4 text-slate-400 shrink-0" />
      <input
        id={embedded ? 'company-search-input-mobile' : 'company-search-input'}
        type="text"
        value={query}
        onFocus={() => setIsSearchFocused(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setIsSearchFocused(true);
        }}
        placeholder={embedded ? 'Search companies...' : 'Search any company worldwide...'}
        className="w-full min-w-0 bg-transparent px-2 py-1 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none"
      />
      {isSearchingGlobal && (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 shrink-0 mr-1" />
      )}
      {query && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}

      {showGlobalDropdown && (
        <div
          className={`absolute top-full mt-2.5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl z-50 ${
            embedded ? '-left-11 w-[calc(100vw-1.5rem)]' : 'left-0 w-80 max-w-[92vw]'
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3.5 py-2.5">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <Globe className="h-3.5 w-3.5 text-indigo-600" />
              Global Company Directory (World)
            </span>
            {isSearchingGlobal && (
              <span className="text-[10px] font-semibold text-indigo-600">Searching...</span>
            )}
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
            {globalResults.map((company) => (
              <button
                key={company.id}
                type="button"
                onClick={() => {
                  onSelectGlobalCompany(company);
                  setIsSearchFocused(false);
                }}
                className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-[11px] font-bold text-white">
                  {company.shortCode}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-slate-900">
                      {company.name}
                    </span>
                    <span className="inline-flex items-center gap-0.5 shrink-0 text-[10px] font-medium text-slate-400">
                      <MapPin className="h-2.5 w-2.5" />
                      {company.city}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-slate-500">{company.tagline}</p>
                  {company.websiteUrl && (
                    <p className="truncate text-[10px] font-medium text-blue-600 mt-0.5">
                      {company.websiteUrl.replace(/^https?:\/\//, '')}
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
