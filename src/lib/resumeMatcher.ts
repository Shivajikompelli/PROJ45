/**
 * Client-side Resume Skill Extractor & Job Match Scorer for HireRadar.
 * 100% browser-local (DPDP-safe: raw resume text never leaves the user's device).
 */

export const COURSERA_AFFILIATE_BASE =
  'https://linksredirect.com/?cid=342842&source=linkkit&url=';

export function buildCourseraSkillUrl(missingSkills: string[]): string {
  const query = missingSkills.slice(0, 2).join(' ') || 'software engineering';
  const target = `https://www.coursera.org/search?query=${encodeURIComponent(query)}`;
  return `${COURSERA_AFFILIATE_BASE}${encodeURIComponent(target)}`;
}

/** Canonical skill taxonomy: canonical display name -> lowercase match aliases */
const SKILL_ALIASES: Array<[string, string[]]> = [
  // Languages
  ['Java', ['java', 'core java', 'j2ee', 'jdk']],
  ['Python', ['python', 'python3']],
  ['JavaScript', ['javascript', 'js', 'es6', 'ecmascript']],
  ['TypeScript', ['typescript', 'ts']],
  ['C++', ['c++', 'cpp']],
  ['C#', ['c#', 'csharp', '.net', 'dotnet']],
  ['Go', ['golang', 'go lang']],
  ['Rust', ['rust']],
  ['SQL', ['sql', 'pl/sql', 't-sql']],
  ['Kotlin', ['kotlin']],
  ['Swift', ['swift']],
  ['PHP', ['php', 'laravel']],
  // Backend & Frameworks
  ['Spring Boot', ['spring boot', 'springboot', 'spring framework', 'spring mvc', 'spring security']],
  ['Microservices', ['microservices', 'microservice', 'eureka', 'circuit breaker']],
  ['REST APIs', ['rest api', 'rest apis', 'restful', 'graphql']],
  ['Node.js', ['node.js', 'nodejs', 'express.js', 'expressjs', 'nestjs']],
  ['Django', ['django']],
  ['FastAPI', ['fastapi']],
  ['Flask', ['flask']],
  ['Apache Kafka', ['kafka', 'apache kafka', 'rabbitmq', 'message queue']],
  ['OAuth / JWT', ['oauth', 'oauth 2.0', 'jwt', 'authentication']],
  // Frontend & Mobile
  ['React', ['react', 'reactjs', 'react.js', 'next.js', 'nextjs']],
  ['Angular', ['angular', 'angularjs']],
  ['Vue.js', ['vue', 'vuejs', 'vue.js']],
  ['Tailwind CSS', ['tailwind', 'tailwindcss', 'tailwind css']],
  ['HTML / CSS', ['html5', 'html', 'css3', 'css']],
  ['Flutter', ['flutter', 'dart']],
  ['React Native', ['react native']],
  ['Android', ['android', 'jetpack compose']],
  // Databases
  ['PostgreSQL', ['postgresql', 'postgres', 'postgis', 'pgvector']],
  ['MySQL', ['mysql']],
  ['MongoDB', ['mongodb', 'mongo']],
  ['Redis', ['redis']],
  ['Oracle DB', ['oracle db', 'oracle database']],
  ['Supabase', ['supabase']],
  // Cloud & DevOps
  ['AWS', ['aws', 'amazon web services', 'ec2', 'rds', 's3', 'lambda']],
  ['Azure', ['azure', 'microsoft azure']],
  ['GCP', ['gcp', 'google cloud']],
  ['Docker', ['docker', 'docker compose', 'containers']],
  ['Kubernetes', ['kubernetes', 'k8s', 'helm']],
  ['CI/CD', ['ci/cd', 'github actions', 'jenkins', 'gitlab ci', 'devops']],
  ['Linux', ['linux', 'ubuntu', 'bash', 'shell']],
  ['Git', ['git', 'github', 'gitlab', 'bitbucket']],
  // AI / Data
  ['Machine Learning', ['machine learning', 'scikit-learn', 'sklearn', 'ml']],
  ['Deep Learning', ['deep learning', 'tensorflow', 'pytorch', 'keras']],
  ['Generative AI', ['generative ai', 'genai', 'llm', 'llms', 'ai agents', 'agentic ai']],
  ['RAG / LangChain', ['rag', 'langchain', 'crewai', 'llamaindex', 'prompt engineering']],
  ['Data Analytics', ['data analytics', 'data analysis', 'power bi', 'tableau', 'excel']],
  ['Spark / Big Data', ['spark', 'pyspark', 'hadoop', 'databricks', 'snowflake']],
  // Testing & CS Fundamentals
  ['DSA', ['data structures', 'algorithms', 'dsa', 'leetcode']],
  ['System Design', ['system design', 'distributed systems', 'high level design']],
  ['Testing / QA', ['junit', 'mockito', 'selenium', 'cypress', 'playwright', 'postman', 'qa']],
  // Non-IT / Core Engineering
  ['Embedded / VLSI', ['embedded', 'vlsi', 'verilog', 'firmware', 'rtos']],
  ['CAD / Mechanical', ['autocad', 'solidworks', 'catia', 'ansys', 'mechanical']],
  ['Clinical / Pharma', ['clinical research', 'pharma', 'biotech', 'pharmacovigilance', 'gmp']],
  ['Finance / Accounting', ['accounting', 'financial modeling', 'sap', 'audit', 'tally']],
];

export const POPULAR_SKILL_CHIPS = [
  'Java',
  'Spring Boot',
  'Python',
  'React',
  'TypeScript',
  'SQL',
  'Microservices',
  'Node.js',
  'AWS',
  'Docker',
  'PostgreSQL',
  'MySQL',
  'Generative AI',
  'Machine Learning',
  'DSA',
  'System Design',
  'Apache Kafka',
  'REST APIs',
  'Testing / QA',
  'Data Analytics',
];

const LOCAL_STORAGE_KEY = 'hireradar_resume_skills_v1';

export function loadSavedResumeSkills(): string[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveResumeSkillsLocally(skills: string[]): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(skills));
  } catch {
    // ignore storage quota issues
  }
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Extract canonical skills from raw resume text or job description/title. */
export function extractSkillsFromText(rawText: string): string[] {
  if (!rawText || !rawText.trim()) return [];
  const lower = rawText.toLowerCase();
  const found: string[] = [];

  for (const [canonical, aliases] of SKILL_ALIASES) {
    for (const alias of aliases) {
      // Use word boundaries for alphanumeric aliases; loose boundary for C++ / C# / .NET
      const isSpecial = /[+#.]/.test(alias);
      const pattern = isSpecial
        ? new RegExp(`(^|[\\s,;/()\\[\\]-])${escapeRegExp(alias)}($|[\\s,;/()\\[\\]-])`, 'i')
        : new RegExp(`\\b${escapeRegExp(alias)}\\b`, 'i');
      if (pattern.test(lower)) {
        found.push(canonical);
        break;
      }
    }
  }

  return found;
}

/**
 * Lightweight browser-native text extraction for `.txt`, `.md`, and standard text `.pdf` files.
 * For PDFs, decodes both literal UTF-8/Latin-1 text chunks and PDF text operators `( ... ) Tj/TJ`.
 */
export async function extractTextFromResumeFile(file: File): Promise<string> {
  const ext = file.name.toLowerCase();
  if (ext.endsWith('.txt') || ext.endsWith('.md') || file.type.startsWith('text/')) {
    return await file.text();
  }

  // Lightweight PDF text extraction (zero heavy pdf.js bundle)
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const latin1 = new TextDecoder('latin1').decode(bytes);

  const chunks: string[] = [];

  // 1. Extract literal PDF strings inside parentheses `(text)` followed by Tj / TJ
  const parenRegex = /\(([^()\\]{2,200})\)/g;
  let m: RegExpExecArray | null;
  while ((m = parenRegex.exec(latin1)) !== null) {
    const cleaned = m[1].replace(/[^\x20-\x7E]/g, ' ').trim();
    if (cleaned.length >= 2 && /[a-zA-Z]/.test(cleaned)) {
      chunks.push(cleaned);
    }
  }

  // 2. Also scan readable ASCII runs in case PDF uses uncompressed streams or XML metadata
  const asciiRuns = latin1.match(/[A-Za-z0-9+#./_-]{3,}/g) ?? [];
  chunks.push(...asciiRuns.slice(0, 6000));

  return chunks.join(' ');
}

export interface JobMatchResult {
  score: number; // 0..100
  matchedSkills: string[];
  missingSkills: string[];
  tier: 'strong' | 'good' | 'gap';
}

/**
 * Computes a transparent Skill Match Score (0–100%) between a user's skills
 * and a job's skills + title.
 */
export function computeJobMatch(
  userSkills: string[],
  job: { title: string; skills: string[] }
): JobMatchResult | null {
  if (!userSkills || userSkills.length === 0) return null;

  const userNormalized = new Set(userSkills.map((s) => s.toLowerCase().trim()));
  // Also normalize user skills through our taxonomy so e.g. "SpringBoot" matches "Spring Boot"
  for (const canonical of extractSkillsFromText(userSkills.join(' , '))) {
    userNormalized.add(canonical.toLowerCase());
  }

  // Combine explicit role skills + skills inferred from the job title
  const jobSkillSet = new Map<string, string>(); // lower -> display label
  for (const s of job.skills || []) {
    const trimmed = s.trim();
    if (!trimmed) continue;
    const inferred = extractSkillsFromText(trimmed);
    if (inferred.length > 0) {
      for (const c of inferred) jobSkillSet.set(c.toLowerCase(), c);
    } else {
      jobSkillSet.set(trimmed.toLowerCase(), trimmed);
    }
  }
  for (const c of extractSkillsFromText(job.title)) {
    if (!jobSkillSet.has(c.toLowerCase())) {
      jobSkillSet.set(c.toLowerCase(), c);
    }
  }

  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const [low, label] of jobSkillSet.entries()) {
    if (userNormalized.has(low)) {
      matchedSkills.push(label);
    } else {
      missingSkills.push(label);
    }
  }

  let score: number;
  if (jobSkillSet.size === 0) {
    // Generic role title with no tagged skills: give a neutral baseline based on title keywords
    score = 62;
  } else {
    const ratio = matchedSkills.length / jobSkillSet.size;
    // Scale cleanly between 18% and 98% so results feel realistic and informative
    score = Math.round(18 + ratio * 80);
    if (ratio === 1) score = 96;
  }

  const tier: JobMatchResult['tier'] =
    score >= 75 ? 'strong' : score >= 50 ? 'good' : 'gap';

  return {
    score,
    matchedSkills: matchedSkills.slice(0, 6),
    missingSkills: missingSkills.slice(0, 4),
    tier,
  };
}
