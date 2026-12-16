import type { CompanyRecord } from '../types/company';

const STORAGE_KEY = 'hire_radar_saved_companies_v1';

export interface SavedCompanyEntry {
  id: string;
  name: string;
  shortCode: string;
  sector: 'IT' | 'Non-IT';
  industry: string;
  city: string;
  hub: string;
  coordinates: [number, number];
  websiteUrl?: string;
  careersUrl: string;
  savedAt: string;
}

export function loadSavedCompanies(): Record<string, SavedCompanyEntry> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SavedCompanyEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function persistSavedCompanies(map: Record<string, SavedCompanyEntry>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function clearSavedCompaniesLocal(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function toSavedEntry(company: CompanyRecord): SavedCompanyEntry {
  return {
    id: company.id,
    name: company.name,
    shortCode: company.shortCode,
    sector: company.sector,
    industry: company.industry,
    city: company.city,
    hub: company.hub,
    coordinates: company.coordinates,
    websiteUrl: company.websiteUrl,
    careersUrl: company.careersUrl,
    savedAt: new Date().toISOString(),
  };
}
