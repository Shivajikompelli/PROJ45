export type Sector = 'IT' | 'Non-IT';

export type HubName =
  | 'HITEC City'
  | 'Gachibowli'
  | 'Balanagar IDA'
  | 'Bengaluru ORR'
  | 'Pune Hinjewadi';

export type CityKey =
  | 'Hyderabad'
  | 'Bengaluru'
  | 'Pune'
  | 'Chennai'
  | 'NCR'
  | 'Global';

export type JobCheckStatus = 'unchecked' | 'verified' | 'uncheckable' | 'closed';

export interface FresherRole {
  id: string;
  title: string;
  ctcLpa: string;
  batch: string;
  mode: 'Onsite' | 'Hybrid' | 'Remote';
  skills: string[];
  openings: number;
  postedAgo: string;
  postedAt?: string;
  lastCheckedAt?: string;
  checkStatus?: JobCheckStatus;
  locationConfirmed?: boolean;
  rawLocation?: string;
  applyUrl: string;
  sourceTier?: string;
  sourceList?: string[];
  duplicateHits?: number;
}

export interface InternshipRole {
  id: string;
  title: string;
  stipendMonthly: string;
  duration: string;
  ppoChance: 'High' | 'Moderate' | 'Performance-based';
  skills: string[];
  postedAgo: string;
  postedAt?: string;
  lastCheckedAt?: string;
  checkStatus?: JobCheckStatus;
  locationConfirmed?: boolean;
  rawLocation?: string;
  applyUrl: string;
  sourceTier?: string;
  sourceList?: string[];
  duplicateHits?: number;
}

export interface HackathonEvent {
  id: string;
  name: string;
  organizationName?: string;
  eventType?: 'Hiring Hackathon' | 'Open Hackathon' | 'Campus Drive' | 'Tech Meetup' | string;
  prizePool: string;
  hiringTrack: boolean;
  deadline: string;
  registrationDeadline?: string;
  format: 'Online + Onsite Finale' | 'Virtual' | 'Campus / Onsite';
  status: 'Open' | 'Closing Soon' | 'Upcoming' | 'Closed';
  isOnline?: boolean;
  hostCity?: string;
  countryCode?: string;
  themes?: string[];
  sourceList?: string[];
  registerUrl: string;
}

export interface LayoffAlert {
  id: string;
  severity: 'High' | 'Medium' | 'Low';
  date: string;
  affectedUnits: string;
  estimatedImpact: string;
  summary: string;
  source: string;
}

export interface CompanyRecord {
  id: string;
  name: string;
  shortCode: string;
  sector: Sector;
  industry: string;
  city: string;
  hub: string;
  address: string;
  coordinates: [number, number]; // [lng, lat]
  headcountIndia: string;
  tier: 'Tier-1 MNC' | 'Product Giant' | 'High-Growth Tech' | 'PSU / Core' | 'Industrial Leader' | 'Global GCC' | string;
  hiringMomentum: 'Active Hiring' | 'Selective' | 'Caution';
  websiteUrl?: string;
  careersUrl: string;
  countryCode?: string;
  directorySource?: string;
  isGlobalLookup?: boolean;
  tagline: string;
  fresherRoles: FresherRole[];
  experiencedRoles?: FresherRole[];
  internships: InternshipRole[];
  hackathons: HackathonEvent[];
  layoffAlerts: LayoffAlert[];
}

export interface FilterState {
  city: CityKey;
  sector: 'All' | Sector;
  hiringOnly: boolean;
  savedOnly: boolean;
  fresher: boolean;
  internship: boolean;
  hackathons: boolean;
  globalOnline: boolean;
  layoffAlerts: boolean;
  searchQuery: string;
}

export interface CityViewport {
  key: CityKey;
  label: string;
  center: [number, number]; // [lng, lat]
  zoom: number;
  pitch?: number;
}

export interface MapBounds {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
  zoom?: number;
}

export interface CompanyPin {
  id: string;
  name: string;
  shortCode: string;
  sector: Sector;
  industry: string;
  city: string;
  hub: string;
  hiringMomentum: 'Active Hiring' | 'Selective' | 'Caution';
  coordinates: [number, number]; // [lng, lat]
  fresherOpenings: number;
  fresherRoleCount: number;
  experiencedCount: number;
  internshipCount: number;
  hackathonCount: number;
  layoffCount: number;
}
