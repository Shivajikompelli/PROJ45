import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { fetchTopMatchingJobs, type MatchedJobSummary } from '../../lib/radarApi';
import {
  buildCourseraSkillUrl,
  extractSkillsFromText,
  extractTextFromResumeFile,
  POPULAR_SKILL_CHIPS,
} from '../../lib/resumeMatcher';
import { isAdzunaUrl } from '../company/RoleCard';
import { ModalShell } from '../ui/ModalShell';

interface ResumeMatchModalProps {
  isOpen: boolean;
  initialSkills: string[];
  isAuthenticated: boolean;
  onSaveSkills: (skills: string[]) => Promise<void> | void;
  onSelectCompany?: (
    companyId: string,
    companyName: string,
    companyCity: string,
    companyHub: string
  ) => void;
  onClose: () => void;
}

type ModalTab = 'resume' | 'matches';

export function ResumeMatchModal({
  isOpen,
  initialSkills,
  isAuthenticated,
  onSaveSkills,
  onSelectCompany,
  onClose,
}: ResumeMatchModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>(
    initialSkills.length > 0 ? 'matches' : 'resume'
  );
  const [skills, setSkills] = useState<string[]>(initialSkills);
  const [pastedText, setPastedText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [showAllSkills, setShowAllSkills] = useState(false);
  const [customSkill, setCustomSkill] = useState('');
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Instant Top Matches state
  const [matches, setMatches] = useState<MatchedJobSummary[]>([]);
  const [totalScanned, setTotalScanned] = useState(0);
  const [isLoadingMatches, setIsLoadingMatches] = useState(false);
  const [directOnly, setDirectOnly] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSkills(initialSkills);
      setActiveTab(initialSkills.length > 0 ? 'matches' : 'resume');
      setUploadStatus(null);
      setIsParsing(false);
      setIsDragging(false);
      setShowAllSkills(false);
    }
  }, [isOpen, initialSkills]);

  // Fetch ranked job matches whenever skills change while modal is open
  useEffect(() => {
    if (!isOpen || skills.length === 0) {
      setMatches([]);
      setTotalScanned(0);
      return;
    }

    let cancelled = false;
    setIsLoadingMatches(true);
    void fetchTopMatchingJobs(skills, 30)
      .then((res) => {
        if (!cancelled) {
          setMatches(res.matches);
          setTotalScanned(res.totalScanned);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingMatches(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, skills]);

  const computeMergedSkills = (prev: string[], incoming: string[]): string[] => {
    const seen = new Set(prev.map((s) => s.toLowerCase()));
    const next = [...prev];
    for (const s of incoming) {
      const clean = s.trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        next.push(clean);
      }
    }
    return next;
  };

  const toggleSkill = (skill: string) => {
    setSkills((prev) => {
      const exists = prev.some((s) => s.toLowerCase() === skill.toLowerCase());
      if (exists) return prev.filter((s) => s.toLowerCase() !== skill.toLowerCase());
      return [...prev, skill];
    });
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setIsParsing(true);
    setUploadStatus(`Reading ${file.name}...`);
    try {
      const text = await extractTextFromResumeFile(file);
      const extracted = extractSkillsFromText(text, true);
      if (extracted.length > 0) {
        const nextSkills = computeMergedSkills(skills, extracted);
        setSkills(nextSkills);
        setUploadStatus(
          `Detected ${extracted.length} skill${extracted.length === 1 ? '' : 's'} from ${file.name}`
        );
        // Auto-save and jump straight to live Top Matches!
        void onSaveSkills(nextSkills);
        setActiveTab('matches');
      } else {
        setUploadStatus(
          `Could not detect text in ${file.name} (scanned image PDF?). Try pasting your resume text instead.`
        );
        setShowPasteBox(true);
      }
    } catch {
      setUploadStatus(
        `Could not read ${file.name} — try a standard .pdf or .docx file, or paste your text below.`
      );
      setShowPasteBox(true);
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleExtractFromPaste = () => {
    const extracted = extractSkillsFromText(pastedText, true);
    if (extracted.length > 0) {
      const nextSkills = computeMergedSkills(skills, extracted);
      setSkills(nextSkills);
      setUploadStatus(
        `Detected ${extracted.length} skill${extracted.length === 1 ? '' : 's'} from pasted text`
      );
      setPastedText('');
      setShowPasteBox(false);
      void onSaveSkills(nextSkills);
      setActiveTab('matches');
    } else {
      setUploadStatus('No matching skills found — try adding skills below.');
    }
  };

  const handleAddCustom = () => {
    const clean = customSkill.trim();
    if (!clean) return;
    setSkills((prev) => computeMergedSkills(prev, [clean]));
    setCustomSkill('');
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSaveSkills(skills);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const visibleMatches = useMemo(() => {
    if (!directOnly) return matches;
    return matches.filter((m) => !isAdzunaUrl(m.applyUrl));
  }, [matches, directOnly]);

  const topMissingSkills = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of visibleMatches.slice(0, 12)) {
      for (const s of m.missingSkills) {
        counts.set(s, (counts.get(s) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([skill]) => skill);
  }, [visibleMatches]);

  const uniqueCompanyCount = useMemo(
    () => new Set(visibleMatches.map((m) => m.companyId)).size,
    [visibleMatches]
  );

  const displayedSkills = showAllSkills ? skills : skills.slice(0, 18);

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Resume Match"
      subtitle="Upload your CV to find your best-matching jobs instantly"
      icon={<Sparkles className="h-4 w-4" />}
      iconBgClass="bg-slate-900 text-white"
      maxWidthClass="max-w-xl"
    >
      {/* Clean 2-Tab Segmented Control */}
      <div className="border-b border-slate-200/80 bg-slate-50/70 px-5 py-2.5">
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200/80 bg-white p-1">
          <button
            type="button"
            onClick={() => setActiveTab('resume')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'resume'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Resume & Skills</span>
            {skills.length > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  activeTab === 'resume'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {skills.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('matches')}
            disabled={skills.length === 0}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              activeTab === 'matches'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" />
            <span>Top Matches</span>
            {matches.length > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  activeTab === 'matches'
                    ? 'bg-emerald-400/25 text-emerald-200'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {matches.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Hidden shared file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
      />

      {/* TAB 1: RESUME & SKILLS */}
      {activeTab === 'resume' && (
        <div className="drawer-scroll flex-1 overflow-y-auto p-5 space-y-5">
          {/* Clean Upload Dropzone */}
          <div>
            <button
              type="button"
              disabled={isParsing}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0] ?? null;
                void handleFileChange(dropped);
              }}
              className={`group flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-5 py-6 text-center transition-all cursor-pointer disabled:opacity-60 ${
                isDragging
                  ? 'border-blue-600 bg-blue-50/80'
                  : 'border-slate-300 bg-slate-50/70 hover:border-slate-500 hover:bg-slate-50'
              }`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white shadow-xs ring-1 ring-slate-200/80 group-hover:scale-105 transition-transform">
                {isParsing ? (
                  <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                ) : (
                  <Upload className="h-5 w-5 text-slate-700" />
                )}
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {isParsing ? 'Extracting skills from your resume...' : 'Upload your resume'}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Drag & drop or click to browse · PDF, DOCX, or TXT
                </p>
              </div>
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-medium text-slate-500 ring-1 ring-slate-200/80">
                <Lock className="h-2.5 w-2.5 text-emerald-600" />
                100% local in your browser · file never uploaded
              </span>
            </button>

            {uploadStatus && (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-blue-700">
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span>{uploadStatus}</span>
              </p>
            )}

            {/* Collapsible Paste Text Option */}
            <div className="mt-2.5">
              <button
                type="button"
                onClick={() => setShowPasteBox((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                {showPasteBox ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                <span>Or paste resume text manually</span>
              </button>
              {showPasteBox && (
                <div className="mt-2 flex flex-col gap-2">
                  <textarea
                    rows={3}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder="Paste your skills section or resume text..."
                    className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                  />
                  {pastedText.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={handleExtractFromPaste}
                      className="self-end inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" />
                      Extract & Find Matches
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Compact Active Skills Section */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Detected Skills ({skills.length})
              </span>
              {skills.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSkills([])}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear all
                </button>
              )}
            </div>

            {skills.length === 0 ? (
              <p className="text-xs text-slate-500">
                Upload a resume above or pick a few skills below to score jobs across the map.
              </p>
            ) : (
              <div>
                <div className="flex flex-wrap gap-1.5">
                  {displayedSkills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200/90 bg-slate-100/80 pl-2.5 pr-1.5 py-1 text-xs font-medium text-slate-800"
                    >
                      <span>{skill}</span>
                      <button
                        type="button"
                        onClick={() => toggleSkill(skill)}
                        aria-label={`Remove ${skill}`}
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-800 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                {skills.length > 18 && (
                  <button
                    type="button"
                    onClick={() => setShowAllSkills((v) => !v)}
                    className="mt-2 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    {showAllSkills ? 'Show fewer skills' : `Show all ${skills.length} skills`}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Add Custom Skill + Quick Pick */}
          <div className="space-y-2.5 border-t border-slate-100 pt-4">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={customSkill}
                onChange={(e) => setCustomSkill(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustom();
                  }
                }}
                placeholder="Add a skill (e.g. GraphQL, Kafka, SAP)..."
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddCustom}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {POPULAR_SKILL_CHIPS.filter(
                (chip) => !skills.some((s) => s.toLowerCase() === chip.toLowerCase())
              )
                .slice(0, 12)
                .map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => toggleSkill(chip)}
                    className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-slate-400 hover:text-slate-900 transition-colors cursor-pointer"
                  >
                    + {chip}
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INSTANT TOP MATCHES */}
      {activeTab === 'matches' && (
        <div className="drawer-scroll flex-1 overflow-y-auto p-5 space-y-3.5">
          {/* Compact Summary + Quick Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5">
            <div>
              <p className="text-xs font-bold text-slate-900">
                {isLoadingMatches
                  ? 'Scoring live jobs against your skills...'
                  : `${visibleMatches.length} Top Matches across ${uniqueCompanyCount} companies`}
              </p>
              <p className="text-[11px] text-slate-500">
                {uploadStatus
                  ? uploadStatus
                  : `Scored ${totalScanned > 0 ? totalScanned : 'live'} active openings using ${skills.length} skills`}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDirectOnly((v) => !v)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  directOnly
                    ? 'bg-emerald-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                {directOnly ? 'Direct Apply Only ✓' : 'Direct Apply'}
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Re-upload CV
              </button>
            </div>
          </div>

          {/* Ranked Job List */}
          {isLoadingMatches ? (
            <div className="flex flex-col items-center justify-center py-12 text-slate-500 gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-slate-700" />
              <span className="text-xs font-medium">Finding your strongest job matches...</span>
            </div>
          ) : visibleMatches.length === 0 ? (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800">No direct matches found yet</p>
              <p className="text-xs text-slate-500">
                {directOnly
                  ? 'Try turning off "Direct Apply Only" or adding a few more core skills.'
                  : 'Add a few core skills like Java, Python, React, or SQL to see instant matches.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {visibleMatches.map((job) => {
                const isAdzuna = isAdzunaUrl(job.applyUrl);
                return (
                  <div
                    key={job.id}
                    className="rounded-xl border border-slate-200/80 bg-white p-3.5 transition-colors hover:border-slate-300"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 truncate">{job.title}</h4>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 truncate">
                          <span className="font-semibold text-slate-700">{job.companyName}</span>
                          {job.companyCity && (
                            <>
                              <span>·</span>
                              <span className="truncate">{job.companyCity}</span>
                            </>
                          )}
                          <span>·</span>
                          <span>{job.workMode}</span>
                        </p>
                      </div>

                      <span
                        className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-data text-[11px] font-bold ${
                          job.tier === 'strong'
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                            : job.tier === 'good'
                              ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                              : 'bg-slate-100 text-slate-700 ring-1 ring-slate-200'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            job.tier === 'strong'
                              ? 'bg-emerald-500'
                              : job.tier === 'good'
                                ? 'bg-blue-500'
                                : 'bg-slate-400'
                          }`}
                        />
                        {job.score}%
                      </span>
                    </div>

                    {/* Single clean row for matched + missing skills */}
                    {(job.matchedSkills.length > 0 || job.missingSkills.length > 0) && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {job.matchedSkills.slice(0, 4).map((s) => (
                          <span
                            key={s}
                            className="inline-flex items-center gap-0.5 rounded-md bg-emerald-50/80 px-2 py-0.5 text-[11px] font-medium text-emerald-800"
                          >
                            <Check className="h-2.5 w-2.5 text-emerald-600" />
                            {s}
                          </span>
                        ))}
                        {job.missingSkills.slice(0, 2).map((s) => (
                          <span
                            key={s}
                            className="inline-flex items-center rounded-md border border-dashed border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500"
                          >
                            + {s}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Clean Action Footer */}
                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                      <span className="font-mono-data text-[11px] font-semibold text-slate-600">
                        {job.compensation}
                      </span>
                      <div className="flex items-center gap-2">
                        {onSelectCompany && (
                          <button
                            type="button"
                            onClick={() =>
                              onSelectCompany(
                                job.companyId,
                                job.companyName,
                                job.companyCity,
                                job.companyHub
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <MapPin className="h-3 w-3 text-slate-500" />
                            View on Map
                          </button>
                        )}
                        {job.applyUrl && (
                          <a
                            href={job.applyUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                          >
                            {isAdzuna ? 'Apply (Adzuna)' : 'Direct Apply'}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Contextual upskill recommendation with clear affiliate disclosure */}
          {topMissingSkills.length > 0 && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs space-y-1">
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-600">
                  Top skill gap in your matches:{' '}
                  <strong className="text-slate-900">{topMissingSkills.join(', ')}</strong>
                </span>
                <a
                  href={buildCourseraSkillUrl(topMissingSkills)}
                  target="_blank"
                  rel="sponsored noopener noreferrer"
                  className="shrink-0 inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                >
                  <span>Courses on Coursera</span>
                  <span className="rounded bg-blue-100 px-1 py-0.5 text-[9px] font-bold uppercase tracking-wide text-blue-800">
                    Affiliate
                  </span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <p className="text-[10px] text-slate-400">
                Disclosure: Affiliate link — HireRadar may earn a referral commission at no extra cost to you.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Clean Footer */}
      <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
        <span className="text-[11px] text-slate-500">
          {isAuthenticated ? 'Synced to your profile' : 'Saved locally in your browser'}
        </span>
        <div className="flex items-center gap-2">
          {activeTab === 'resume' && skills.length > 0 ? (
            <button
              type="button"
              disabled={isSaving}
              onClick={async () => {
                setIsSaving(true);
                try {
                  await onSaveSkills(skills);
                  setActiveTab('matches');
                } finally {
                  setIsSaving(false);
                }
              }}
              style={{ backgroundColor: '#0f172a', color: '#ffffff' }}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold shadow-xs hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <span>See Top Matches</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleSave()}
              style={{ backgroundColor: '#0f172a', color: '#ffffff' }}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold shadow-xs hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <span>{isSaving ? 'Saving...' : 'Done'}</span>
            </button>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
