import { useMemo, useState } from 'react';
import { ArrowUpRight, Radar, Search } from 'lucide-react';
import type { CityKey } from '../types/company';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

interface HubCompanyRow {
  name: string;
  area: string;
  roles: number;
  fresher: boolean;
  intern: boolean;
  source: string;
  status: string;
  x: number;
  y: number;
}

const HUBS: Record<
  CityKey,
  { corridor: string; seoSlug: string; rows: HubCompanyRow[] }
> = {
  Hyderabad: {
    corridor: 'Hyderabad · HITEC City & Gachibowli',
    seoSlug: 'hyderabad',
    rows: [
      {
        name: 'Amazon India',
        area: 'Financial District',
        roles: 100,
        fresher: true,
        intern: true,
        source: 'Amazon Jobs',
        status: 'Active Hiring',
        x: 54,
        y: 48,
      },
      {
        name: 'HighRadius',
        area: 'HITEC City',
        roles: 28,
        fresher: true,
        intern: true,
        source: 'Greenhouse',
        status: 'Active Hiring',
        x: 36,
        y: 38,
      },
      {
        name: 'Microsoft IDC',
        area: 'Gachibowli',
        roles: 45,
        fresher: true,
        intern: false,
        source: 'Workday',
        status: 'Active Hiring',
        x: 66,
        y: 62,
      },
      {
        name: 'Zenoti',
        area: 'Madhapur',
        roles: 14,
        fresher: true,
        intern: true,
        source: 'Greenhouse',
        status: 'Active Hiring',
        x: 43,
        y: 66,
      },
      {
        name: 'Deloitte USI',
        area: 'Gachibowli',
        roles: 19,
        fresher: true,
        intern: false,
        source: 'Career Portal',
        status: 'Selective',
        x: 75,
        y: 36,
      },
    ],
  },
  Bengaluru: {
    corridor: 'Bengaluru · ORR & Whitefield',
    seoSlug: 'bengaluru',
    rows: [
      {
        name: 'Meesho',
        area: 'Bellandur ORR',
        roles: 32,
        fresher: true,
        intern: true,
        source: 'Lever',
        status: 'Active Hiring',
        x: 52,
        y: 54,
      },
      {
        name: 'CRED',
        area: 'Indiranagar',
        roles: 19,
        fresher: false,
        intern: true,
        source: 'Lever',
        status: 'Selective',
        x: 38,
        y: 42,
      },
      {
        name: 'Zscaler',
        area: 'Whitefield',
        roles: 26,
        fresher: true,
        intern: true,
        source: 'Greenhouse',
        status: 'Active Hiring',
        x: 70,
        y: 44,
      },
      {
        name: 'Gainsight',
        area: 'Outer Ring Road',
        roles: 12,
        fresher: true,
        intern: false,
        source: 'Ashby',
        status: 'Active Hiring',
        x: 60,
        y: 68,
      },
    ],
  },
  Pune: {
    corridor: 'Pune · Hinjewadi & Kharadi',
    seoSlug: 'pune',
    rows: [
      {
        name: 'Bosch Global',
        area: 'Hinjewadi Phase 2',
        roles: 24,
        fresher: true,
        intern: true,
        source: 'SmartRecruiters',
        status: 'Active Hiring',
        x: 34,
        y: 44,
      },
      {
        name: 'Barclays Tech',
        area: 'Kharadi EON',
        roles: 18,
        fresher: true,
        intern: false,
        source: 'Workday',
        status: 'Active Hiring',
        x: 68,
        y: 48,
      },
      {
        name: 'Persistent Systems',
        area: 'Hinjewadi',
        roles: 21,
        fresher: true,
        intern: true,
        source: 'Career Portal',
        status: 'Active Hiring',
        x: 48,
        y: 62,
      },
    ],
  },
  Chennai: {
    corridor: 'Chennai · OMR & Tidel Park',
    seoSlug: 'chennai',
    rows: [
      {
        name: 'Zoho Corp',
        area: 'Estancia IT Park',
        roles: 16,
        fresher: true,
        intern: true,
        source: 'Career Portal',
        status: 'Active Hiring',
        x: 44,
        y: 56,
      },
      {
        name: 'Freshworks',
        area: 'Perungudi OMR',
        roles: 22,
        fresher: true,
        intern: false,
        source: 'SmartRecruiters',
        status: 'Active Hiring',
        x: 62,
        y: 44,
      },
      {
        name: 'PayPal India',
        area: 'Sholinganallur',
        roles: 17,
        fresher: false,
        intern: true,
        source: 'Workday',
        status: 'Selective',
        x: 54,
        y: 68,
      },
    ],
  },
  NCR: {
    corridor: 'Delhi NCR · Gurugram & Noida',
    seoSlug: 'delhi-ncr',
    rows: [
      {
        name: 'Adobe India',
        area: 'Noida Sector 132',
        roles: 31,
        fresher: true,
        intern: true,
        source: 'Workday',
        status: 'Active Hiring',
        x: 66,
        y: 50,
      },
      {
        name: 'Zomato',
        area: 'Gurugram Cyber City',
        roles: 16,
        fresher: true,
        intern: false,
        source: 'Career Portal',
        status: 'Active Hiring',
        x: 40,
        y: 46,
      },
      {
        name: 'Atlassian',
        area: 'NCR / Remote',
        roles: 29,
        fresher: true,
        intern: true,
        source: 'Workday',
        status: 'Active Hiring',
        x: 55,
        y: 64,
      },
    ],
  },
  Global: {
    corridor: 'Global · 12 Tech Economies',
    seoSlug: 'hyderabad',
    rows: [
      {
        name: 'MongoDB',
        area: 'New York · Dublin · India',
        roles: 41,
        fresher: true,
        intern: true,
        source: 'Greenhouse',
        status: 'Active Hiring',
        x: 38,
        y: 44,
      },
      {
        name: 'Notion',
        area: 'San Francisco · Tokyo',
        roles: 34,
        fresher: false,
        intern: true,
        source: 'Ashby',
        status: 'Active Hiring',
        x: 62,
        y: 48,
      },
      {
        name: 'Stripe',
        area: 'San Francisco · Bengaluru',
        roles: 52,
        fresher: true,
        intern: true,
        source: 'Greenhouse',
        status: 'Active Hiring',
        x: 52,
        y: 64,
      },
    ],
  },
};

const CITY_KEYS: CityKey[] = ['Hyderabad', 'Bengaluru', 'Pune', 'Chennai', 'NCR', 'Global'];

const FOUNDER_SKILLS = [
  'Java',
  'Spring Boot',
  'Microservices',
  'REST APIs',
  'Apache Kafka',
  'Spring Security & JWT',
  'OAuth 2.0',
  'PayPal APIs',
  'Python',
  'Generative AI',
  'AI Agents',
  'RAG & LangChain',
  'Gemini API',
  'React',
  'TypeScript',
  'Tailwind CSS',
  'PostgreSQL & PostGIS',
  'MySQL',
  'MongoDB',
  'Docker',
  'AWS (EC2 · RDS)',
  'CI/CD',
  'System Design',
];

export function LandingPage({ onNavigate }: LandingPageProps) {
  const [currentCity, setCurrentCity] = useState<CityKey>('Hyderabad');
  const [roleFilter, setRoleFilter] = useState<'all' | 'fresher' | 'intern'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPinIdx, setSelectedPinIdx] = useState(0);

  const hub = HUBS[currentCity];
  const activePin = hub.rows[selectedPinIdx] ?? hub.rows[0];

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return hub.rows.filter((r) => {
      if (roleFilter === 'fresher' && !r.fresher) return false;
      if (roleFilter === 'intern' && !r.intern) return false;
      if (q && !`${r.name} ${r.area} ${r.source}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [hub, roleFilter, searchQuery]);

  const openMap = (opts?: { city?: CityKey; q?: string; auth?: boolean }) => {
    const params = new URLSearchParams();
    const targetCity = opts?.city ?? currentCity;
    if (targetCity) params.set('city', targetCity);
    const targetQ = opts?.q !== undefined ? opts.q : searchQuery.trim();
    if (targetQ) params.set('q', targetQ);
    if (opts?.auth) params.set('auth', '1');
    const qs = params.toString();
    onNavigate(qs ? `/map?${qs}` : '/map');
  };

  const handleCitySelect = (city: CityKey) => {
    setCurrentCity(city);
    setSelectedPinIdx(0);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-slate-900 antialiased">
      <style>{`
        @keyframes hrSkillsMarquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .hr-marquee-wrap {
          overflow: hidden;
          mask-image: linear-gradient(to right, transparent, black 8%, black 92%, transparent);
          -webkit-mask-image: linear-gradient(to right, transparent, black 8%, black 92%, transparent);
        }
        .hr-marquee-track {
          display: flex;
          width: max-content;
          gap: 0.6rem;
          animation: hrSkillsMarquee 34s linear infinite;
        }
        .hr-marquee-wrap:hover .hr-marquee-track {
          animation-play-state: paused;
        }
      `}</style>

      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[#FAF9F6]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 text-slate-950"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-950 text-white">
              <Radar className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold tracking-tight">HireRadar</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-slate-500">
            {(['Hyderabad', 'Bengaluru', 'Pune', 'Global'] as CityKey[]).map((city) => (
              <button
                key={city}
                type="button"
                onClick={() => {
                  handleCitySelect(city);
                  document.getElementById('ledger')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="hover:text-slate-950 transition-colors cursor-pointer"
              >
                {city}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onNavigate(`/jobs/${hub.seoSlug}`)}
              className="hover:text-slate-950 transition-colors cursor-pointer"
            >
              Job Directory
            </button>
          </nav>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => openMap({ auth: true })}
              className="text-xs font-semibold text-slate-600 hover:text-slate-950 transition-colors cursor-pointer px-2 py-1.5"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => openMap()}
              style={{ backgroundColor: '#020617', color: '#ffffff' }}
              className="rounded-full px-4 py-2 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              Open Map
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5">
        {/* Hero: Pure Editorial Typography + Tactile Command Bar */}
        <section className="pt-10 pb-8 sm:pt-14 sm:pb-10">
          <div className="max-w-3xl">
            <h1 className="text-4xl sm:text-6xl font-bold tracking-[-0.035em] leading-[1.04] text-slate-950">
              See who is actually hiring, street by street.
            </h1>
            <p className="mt-4 max-w-xl text-sm sm:text-base leading-relaxed text-slate-600">
              Direct career portals for 3,727 companies across India and 12 global tech hubs. Fresher
              intakes, internships, hackathons, and layoff signals—verified every six hours.
            </p>
          </div>

          {/* Unified Command Search Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              openMap();
            }}
            className="mt-7 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-0 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm max-w-3xl"
          >
            <label className="flex flex-1 items-center gap-2.5 px-3 py-2 min-w-0">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Amazon, Deloitte, HighRadius, SDE..."
                className="w-full min-w-0 bg-transparent text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </label>

            <div className="hidden sm:block h-6 w-px bg-slate-200" />

            <label className="flex items-center gap-2 px-3 py-2 sm:w-44">
              <span className="text-xs text-slate-400">Hub</span>
              <select
                value={currentCity}
                onChange={(e) => handleCitySelect(e.target.value as CityKey)}
                className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none cursor-pointer"
              >
                {CITY_KEYS.map((c) => (
                  <option key={c} value={c}>
                    {c === 'NCR' ? 'Delhi NCR' : c}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="submit"
              style={{ backgroundColor: '#020617', color: '#ffffff' }}
              className="rounded-xl px-5 py-2.5 text-xs sm:text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
            >
              Explore Map →
            </button>
          </form>
        </section>

        {/* Full-Bleed Framed Cartographic Preview (Zero WebGL on Initial Load) */}
        <section className="pb-12">
          <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 shadow-sm bg-[#efeee9]">
            <div className="relative h-[360px] sm:h-[440px] w-full">
              <img
                src="/hero-map.webp"
                alt="HireRadar daylight street network map of tech hiring corridors"
                fetchPriority="high"
                width={1280}
                height={720}
                className="absolute inset-0 h-full w-full object-cover select-none"
              />

              {/* Subtle top-left location indicator */}
              <div className="absolute top-4 left-4 z-10 flex items-center gap-2 rounded-full border border-slate-900/10 bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-slate-900 shadow-xs backdrop-blur-sm">
                <span>{hub.corridor}</span>
              </div>

              {/* Top-right Launch Button */}
              <button
                type="button"
                onClick={() => openMap()}
                style={{ backgroundColor: '#020617', color: '#ffffff' }}
                className="absolute top-4 right-4 z-10 inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-xs font-semibold shadow-sm hover:opacity-90 transition-opacity cursor-pointer"
              >
                <span>Enter Full Map</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>

              {/* Interactive Floating Company Pins */}
              <div className="absolute inset-0">
                {hub.rows.map((r, i) => {
                  const isSelected = i === selectedPinIdx;
                  return (
                    <button
                      key={r.name}
                      type="button"
                      onClick={() => setSelectedPinIdx(i)}
                      style={{
                        left: `${r.x}%`,
                        top: `${r.y}%`,
                        transform: `translate(-50%, -50%) scale(${isSelected ? 1.08 : 1})`,
                      }}
                      className={`absolute flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold shadow-md transition-transform duration-150 cursor-pointer whitespace-nowrap ${
                        isSelected
                          ? 'z-20 bg-slate-950 text-white ring-4 ring-blue-600/25'
                          : 'z-10 bg-white text-slate-900 border border-black/15 hover:z-20'
                      }`}
                    >
                      <span>{r.name}</span>
                      <span
                        className={`font-mono-data rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                          isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {r.roles}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Floating Selected Company Snapshot */}
              {activePin && (
                <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:w-80 z-20 rounded-xl border border-slate-900/10 bg-white/95 p-4 text-slate-900 shadow-lg backdrop-blur-md">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-950">{activePin.name}</div>
                      <div className="text-xs text-slate-500">
                        {activePin.area} · {activePin.source}
                      </div>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {activePin.status}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                    <span className="font-mono-data font-semibold text-slate-700">
                      {activePin.roles} verified openings
                    </span>
                    <button
                      type="button"
                      onClick={() => openMap({ city: currentCity, q: activePin.name })}
                      className="font-bold text-blue-700 hover:underline cursor-pointer"
                    >
                      Inspect roles →
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Live Hiring Ledger */}
        <section id="ledger" className="border-t border-slate-200 py-10 sm:py-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-[-0.025em] text-slate-950">
                Active hiring in {currentCity === 'NCR' ? 'Delhi NCR' : currentCity}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Direct career links verified against Greenhouse, Lever, Ashby, Workday, and Amazon
                portals.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'fresher', label: 'Fresher' },
                  { id: 'intern', label: 'Internships' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleFilter(tab.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    roleFilter === tab.id
                      ? 'bg-slate-950 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* City Switcher Strip */}
          <div className="no-scrollbar flex items-center gap-5 overflow-x-auto border-b border-slate-200 pb-3 text-xs font-semibold">
            {CITY_KEYS.map((c) => {
              const on = c === currentCity;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => handleCitySelect(c)}
                  className={`whitespace-nowrap pb-1 transition-colors cursor-pointer ${
                    on
                      ? 'text-slate-950 border-b-2 border-slate-950 -mb-[13px] pb-3'
                      : 'text-slate-500 hover:text-slate-950'
                  }`}
                >
                  {c === 'NCR' ? 'Delhi NCR' : c}
                </button>
              );
            })}
          </div>

          {/* Ledger Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 pr-4">Company &amp; Corridor</th>
                  <th className="py-3 px-4">Openings</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Source</th>
                  <th className="py-3 px-4 hidden md:table-cell">Status</th>
                  <th className="py-3 pl-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-xs sm:text-sm">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                      No companies match &ldquo;{searchQuery}&rdquo; in {currentCity}. Click{' '}
                      <button
                        type="button"
                        onClick={() => openMap()}
                        className="font-semibold text-blue-700 underline cursor-pointer"
                      >
                        Explore Map
                      </button>{' '}
                      for worldwide search.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((r) => (
                    <tr key={r.name} className="hover:bg-white transition-colors">
                      <td className="py-3.5 pr-4">
                        <div className="font-semibold text-slate-950">{r.name}</div>
                        <div className="text-xs text-slate-500">{r.area}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono-data font-semibold text-slate-900">
                        {r.roles} roles
                      </td>
                      <td className="py-3.5 px-4 hidden sm:table-cell text-xs text-slate-500">
                        {r.source}
                      </td>
                      <td className="py-3.5 px-4 hidden md:table-cell text-xs font-semibold text-emerald-700">
                        {r.status}
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        <button
                          type="button"
                          onClick={() => openMap({ city: currentCity, q: r.name })}
                          className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          View on map ↗
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => onNavigate(`/jobs/${hub.seoSlug}`)}
              className="text-xs font-semibold text-slate-700 hover:text-slate-950 underline underline-offset-4 cursor-pointer"
            >
              Browse full {currentCity === 'NCR' ? 'Delhi NCR' : currentCity} job directory →
            </button>
          </div>
        </section>

        {/* Editorial Proof Strip */}
        <section className="border-t border-slate-200 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 space-y-3">
            <h2 className="text-xl sm:text-2xl font-bold tracking-[-0.025em] text-slate-950">
              Built for signal, not job-board noise.
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-slate-600">
              Most job sites make money by keeping expired listings alive. HireRadar probes every
              link every six hours and removes filled positions automatically.
            </p>

            <div className="grid grid-cols-2 gap-6 pt-5 border-t border-slate-200">
              <div>
                <div className="font-mono-data text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
                  3,727
                </div>
                <div className="mt-0.5 text-xs text-slate-500">Companies mapped</div>
              </div>
              <div>
                <div className="font-mono-data text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
                  6 hrs
                </div>
                <div className="mt-0.5 text-xs text-slate-500">Automated sync cycle</div>
              </div>
              <div>
                <div className="font-mono-data text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
                  12
                </div>
                <div className="mt-0.5 text-xs text-slate-500">Global economies</div>
              </div>
              <div>
                <div className="font-mono-data text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
                  100%
                </div>
                <div className="mt-0.5 text-xs text-slate-500">Direct portal links</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 divide-y divide-slate-200 border-t lg:border-t-0 border-slate-200">
            <div className="py-5 first:pt-0">
              <h3 className="text-sm font-bold text-slate-950">Direct ATS ingestion</h3>
              <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-600">
                Pulls directly from company Greenhouse, Lever, Ashby, Workday, and Amazon
                boards—never redirecting you through third-party spam forms.
              </p>
            </div>
            <div className="py-5">
              <h3 className="text-sm font-bold text-slate-950">
                Live hackathons &amp; stability signals
              </h3>
              <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-600">
                Tracks open hiring challenges from Devpost, Unstop, HackerEarth, and Devfolio
                alongside verified layoff and hiring-freeze alerts.
              </p>
            </div>
            <div className="py-5">
              <h3 className="text-sm font-bold text-slate-950">
                Private watchlist &amp; job tracker
              </h3>
              <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-600">
                Browse freely without signing up. Sign in with Google only when you want to sync
                saved companies and track your application stages.
              </p>
            </div>
          </div>
        </section>

        {/* Founder & Builder Section */}
        <section id="maker" className="border-t border-slate-200 py-12 sm:py-16">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Circular Portrait Card */}
            <div className="md:col-span-4 flex flex-col items-center text-center">
              <div className="rounded-full bg-white p-2 border border-slate-200 shadow-md">
                <img
                  src="/founder-shivaji.webp"
                  alt="K Shivaji Raghavendra Reddy — Creator of HireRadar"
                  loading="lazy"
                  width={224}
                  height={224}
                  className="h-48 w-48 sm:h-56 sm:w-56 rounded-full object-cover"
                />
              </div>
              <div className="mt-3.5 text-xs font-medium text-slate-500">
                Java · Backend · AI &amp; Full-Stack Engineer · Hyderabad
              </div>
            </div>

            {/* Editorial Bio, Track Record & Scrolling Skills */}
            <div className="md:col-span-8 min-w-0 space-y-5">
              <div>
                <div className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                  Designed &amp; Built By
                </div>
                <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-slate-950">
                  K Shivaji Raghavendra Reddy
                </h2>
                <p className="mt-3 max-w-2xl text-sm sm:text-base leading-relaxed text-slate-600">
                  Java &amp; AI developer who built HireRadar so students and engineers stop losing
                  hours to expired listings and broken links. From microservices and payment
                  integrations to geospatial maps and AI pipelines, I love turning real-world
                  bottlenecks into live software.
                </p>
              </div>

              {/* Clean Tabular Track Record */}
              <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-y border-slate-200 py-4">
                <div>
                  <div className="font-mono-data text-xl sm:text-2xl font-bold text-slate-950">
                    45+
                  </div>
                  <div className="text-xs text-slate-500">Projects built</div>
                </div>
                <div className="h-8 w-px bg-slate-200" />
                <div>
                  <div className="font-mono-data text-xl sm:text-2xl font-bold text-slate-950">
                    5+
                  </div>
                  <div className="text-xs text-slate-500">Live real-world apps</div>
                </div>
                <div className="h-8 w-px bg-slate-200" />
                <div>
                  <div className="text-xl sm:text-2xl font-bold text-slate-950">
                    Java · AI · Cloud
                  </div>
                  <div className="text-xs text-slate-500">Backend to Production</div>
                </div>
              </div>

              {/* Infinite Scrolling Skills Line */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-500">
                  Skills &amp; Technologies
                </div>
                <div className="hr-marquee-wrap py-1">
                  <div className="hr-marquee-track">
                    {[...FOUNDER_SKILLS, ...FOUNDER_SKILLS].map((skill, idx) => (
                      <span
                        key={`${skill}-${idx}`}
                        className="shrink-0 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 shadow-2xs"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1 text-xs font-semibold">
                <a
                  href="https://www.linkedin.com/in/kompelllishivajiraghavendrareddy/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-700 underline underline-offset-4 hover:text-slate-950 transition-colors"
                >
                  LinkedIn ↗
                </a>
                <a
                  href="https://github.com/Shivajikompelli"
                  target="_blank"
                  rel="noreferrer"
                  className="text-slate-950 underline underline-offset-4 hover:text-blue-700 transition-colors"
                >
                  GitHub (@Shivajikompelli) ↗
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 text-xs text-slate-500">
          <span>HireRadar · Built by K Shivaji Raghavendra Reddy</span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => openMap()}
              className="hover:text-slate-950 cursor-pointer"
            >
              Interactive Map
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/jobs/hyderabad')}
              className="hover:text-slate-950 cursor-pointer"
            >
              Directory
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/privacy')}
              className="hover:text-slate-950 cursor-pointer"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/terms')}
              className="hover:text-slate-950 cursor-pointer"
            >
              Terms
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default LandingPage;
