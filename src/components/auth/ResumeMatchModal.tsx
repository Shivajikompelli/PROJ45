import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  extractSkillsFromText,
  extractTextFromResumeFile,
  POPULAR_SKILL_CHIPS,
} from '../../lib/resumeMatcher';
import { ModalShell } from '../ui/ModalShell';

interface ResumeMatchModalProps {
  isOpen: boolean;
  initialSkills: string[];
  isAuthenticated: boolean;
  onSaveSkills: (skills: string[]) => Promise<void> | void;
  onClose: () => void;
}

export function ResumeMatchModal({
  isOpen,
  initialSkills,
  isAuthenticated,
  onSaveSkills,
  onClose,
}: ResumeMatchModalProps) {
  const [skills, setSkills] = useState<string[]>(initialSkills);
  const [pastedText, setPastedText] = useState('');
  const [customSkill, setCustomSkill] = useState('');
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSkills(initialSkills);
      setUploadStatus(null);
      setIsParsing(false);
      setIsDragging(false);
    }
  }, [isOpen, initialSkills]);

  const mergeSkills = (incoming: string[]) => {
    setSkills((prev) => {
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
    });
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
        mergeSkills(extracted);
        setUploadStatus(
          `Detected ${extracted.length} skill${extracted.length === 1 ? '' : 's'} from ${file.name}`
        );
      } else {
        setUploadStatus(
          `Could not detect text in ${file.name} (scanned image PDF?). Paste your resume text below instead.`
        );
      }
    } catch {
      setUploadStatus(
        `Could not read ${file.name} — try uploading a standard .pdf/.docx or paste your resume text below.`
      );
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
      mergeSkills(extracted);
      setUploadStatus(
        `Detected ${extracted.length} skill${extracted.length === 1 ? '' : 's'} from pasted resume`
      );
      setPastedText('');
    } else {
      setUploadStatus('No matching tech/core skills detected — try adding chips below.');
    }
  };

  const handleAddCustom = () => {
    const clean = customSkill.trim();
    if (!clean) return;
    mergeSkills([clean]);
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

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="AI Resume & Skill Match"
      subtitle="See instant % match & missing skills on every job card"
      icon={<Sparkles className="h-4 w-4" />}
      iconBgClass="bg-blue-700 text-white"
      maxWidthClass="max-w-lg"
    >
      <div className="drawer-scroll flex-1 overflow-y-auto p-5 space-y-4">
        {/* Privacy badge */}
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-[11px] text-emerald-900">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
          <span>
            <strong>100% Private:</strong> Your resume is parsed locally in your browser—the file is
            never uploaded to our servers.
            {isAuthenticated
              ? ' Only your selected skill tags sync to your profile.'
              : ' Skills are saved in your browser.'}
          </span>
        </div>

        {/* File Upload Dropzone */}
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
          />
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
            className={`flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-4 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
              isDragging
                ? 'border-blue-600 bg-blue-50 text-blue-800'
                : 'border-slate-300 bg-slate-50/80 text-slate-700 hover:border-blue-500 hover:bg-blue-50/40'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Upload className={`h-4 w-4 text-blue-700 ${isParsing ? 'animate-bounce' : ''}`} />
              <span>
                {isParsing
                  ? 'Extracting all skills from your resume...'
                  : 'Upload Resume (.pdf, .docx, or .txt) to Auto-Detect Skills'}
              </span>
            </span>
            <span className="text-[10px] font-medium text-slate-500">
              Click to browse or drag & drop your CV here
            </span>
          </button>
          {uploadStatus && (
            <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-blue-700">
              <FileText className="h-3.5 w-3.5 shrink-0" />
              <span>{uploadStatus}</span>
            </p>
          )}
        </div>

        {/* Paste Resume Text */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Or Paste Resume / Skills Text
          </label>
          <div className="flex flex-col gap-2">
            <textarea
              rows={3}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste your skills section or resume summary (e.g. Java, Spring Boot, Microservices, React, SQL, Docker, AWS)..."
              className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
            {pastedText.trim().length > 0 && (
              <button
                type="button"
                onClick={handleExtractFromPaste}
                className="self-end inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-blue-800 cursor-pointer"
              >
                <Sparkles className="h-3 w-3" />
                Extract Skills From Text
              </button>
            )}
          </div>
        </div>

        {/* Active Selected Skills */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Your Active Skills ({skills.length})
            </span>
            {skills.length > 0 && (
              <button
                type="button"
                onClick={() => setSkills([])}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                Clear all
              </button>
            )}
          </div>

          {skills.length === 0 ? (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 text-center text-[11px] text-slate-500">
              No skills selected yet. Upload a resume or tap skills below.
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {skills.map((skill) => (
                <button
                  key={skill}
                  type="button"
                  onClick={() => toggleSkill(skill)}
                  title="Click to remove"
                  className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-600 transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                  <span>{skill}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Add Custom Skill + Quick Pick Popular Chips */}
        <div className="space-y-2 border-t border-slate-100 pt-3">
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
              placeholder="Add custom skill (e.g. GraphQL, Verilog, SAP)..."
              className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddCustom}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {POPULAR_SKILL_CHIPS.filter(
              (chip) => !skills.some((s) => s.toLowerCase() === chip.toLowerCase())
            ).map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => toggleSkill(chip)}
                className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-slate-400 hover:text-slate-900 transition-colors cursor-pointer"
              >
                + {chip}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Footer CTA */}
      <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={() => void handleSave()}
          style={{ backgroundColor: '#0f172a', color: '#ffffff' }}
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold shadow-xs hover:opacity-90 disabled:opacity-50 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5 text-sky-400" />
          <span>
            {isSaving
              ? 'Saving...'
              : skills.length > 0
                ? `Score Jobs With ${skills.length} Skills`
                : 'Save Skills'}
          </span>
        </button>
      </div>
    </ModalShell>
  );
}
