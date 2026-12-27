/**
 * Client-side Resume Skill Extractor & Job Match Scorer for HireRadar.
 * 100% browser-local (DPDP-safe: raw resume text never leaves the user's device).
 * Supports real .pdf (via lazy-loaded pdfjs-dist), .docx (via lazy-loaded mammoth),
 * and .txt / .md resumes.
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
  // Programming Languages
  ['Java', ['java', 'core java', 'java 8', 'java 11', 'java 17', 'java 21', 'j2ee', 'jdk']],
  ['Python', ['python', 'python3', 'python 3']],
  ['JavaScript', ['javascript', 'js', 'es6', 'es6+', 'ecmascript']],
  ['TypeScript', ['typescript', 'ts']],
  ['C', ['c programming', 'c language', 'ansi c']],
  ['C++', ['c++', 'cpp', 'c/c++']],
  ['C#', ['c#', 'csharp']],
  ['.NET', ['.net', 'dotnet', 'asp.net', '.net core']],
  ['Go', ['golang', 'go lang']],
  ['Rust', ['rust', 'rustlang']],
  ['SQL', ['sql', 'pl/sql', 'plsql', 't-sql', 'tsql']],
  ['Kotlin', ['kotlin']],
  ['Swift', ['swift', 'swiftui']],
  ['PHP', ['php', 'laravel', 'symfony']],
  ['Ruby', ['ruby', 'ruby on rails', 'rails']],
  ['Scala', ['scala']],
  ['R', ['r programming', 'r language', 'rstudio']],
  ['Dart', ['dart']],
  ['MATLAB', ['matlab']],
  ['Bash / Shell', ['bash', 'shell scripting', 'shell script', 'powershell', 'zsh']],

  // Java & JVM Ecosystem
  ['Spring Boot', ['spring boot', 'springboot', 'spring framework', 'spring mvc']],
  ['Spring Cloud', ['spring cloud', 'eureka', 'spring cloud gateway', 'openfeign']],
  ['Spring Security', ['spring security']],
  ['Hibernate / JPA', ['hibernate', 'jpa', 'spring data jpa', 'jdbc']],
  ['Maven', ['maven', 'apache maven']],
  ['Gradle', ['gradle']],
  ['Servlets / JSP', ['servlets', 'servlet', 'jsp']],
  ['Microservices', ['microservices', 'microservice', 'circuit breaker', 'resilience4j']],
  ['Apache Kafka', ['kafka', 'apache kafka']],
  ['RabbitMQ', ['rabbitmq', 'message queue', 'activemq']],
  ['JUnit / Mockito', ['junit', 'junit5', 'mockito']],

  // Backend & APIs
  ['REST APIs', ['rest api', 'rest apis', 'restful', 'restful apis', 'rest']],
  ['GraphQL', ['graphql', 'apollo graphql']],
  ['gRPC', ['grpc', 'protobuf', 'protocol buffers']],
  ['WebSockets', ['websockets', 'websocket', 'socket.io']],
  ['Node.js', ['node.js', 'nodejs', 'node js']],
  ['Express.js', ['express.js', 'expressjs', 'express js']],
  ['NestJS', ['nestjs', 'nest.js']],
  ['Django', ['django', 'django rest framework', 'drf']],
  ['FastAPI', ['fastapi']],
  ['Flask', ['flask']],
  ['OAuth / JWT', ['oauth', 'oauth2', 'oauth 2.0', 'jwt', 'json web token', 'sso', 'keycloak']],
  ['Swagger / OpenAPI', ['swagger', 'openapi']],

  // Frontend & Mobile
  ['React', ['react', 'reactjs', 'react.js', 'react hooks']],
  ['Next.js', ['next.js', 'nextjs']],
  ['Angular', ['angular', 'angularjs']],
  ['Vue.js', ['vue', 'vuejs', 'vue.js', 'nuxt', 'nuxt.js']],
  ['Svelte', ['svelte', 'sveltekit']],
  ['Redux', ['redux', 'redux toolkit', 'zustand']],
  ['Tailwind CSS', ['tailwind', 'tailwindcss', 'tailwind css']],
  ['HTML / CSS', ['html5', 'html', 'css3', 'css']],
  ['Bootstrap', ['bootstrap']],
  ['Sass / SCSS', ['sass', 'scss']],
  ['Material UI', ['material ui', 'mui', 'chakra ui', 'shadcn']],
  ['Vite', ['vite', 'vitejs']],
  ['Webpack', ['webpack']],
  ['Flutter', ['flutter']],
  ['React Native', ['react native']],
  ['Android', ['android', 'android studio', 'jetpack compose']],
  ['iOS', ['ios', 'xcode', 'uikit']],

  // Databases & Caching
  ['PostgreSQL', ['postgresql', 'postgres', 'postgis', 'pgvector']],
  ['MySQL', ['mysql']],
  ['MongoDB', ['mongodb', 'mongo', 'mongoose']],
  ['Redis', ['redis']],
  ['Oracle DB', ['oracle db', 'oracle database', 'oracle sql']],
  ['SQL Server', ['sql server', 'mssql', 'ms sql']],
  ['SQLite', ['sqlite']],
  ['DynamoDB', ['dynamodb']],
  ['Cassandra', ['cassandra', 'apache cassandra']],
  ['Elasticsearch', ['elasticsearch', 'opensearch', 'elk stack', 'kibana']],
  ['Firebase', ['firebase', 'firestore']],
  ['Supabase', ['supabase']],
  ['Neo4j', ['neo4j']],

  // Cloud, DevOps & Tooling
  ['AWS', ['aws', 'amazon web services', 'ec2', 'rds', 's3', 'aws lambda', 'ecs', 'eks', 'sqs', 'sns', 'cloudfront']],
  ['Azure', ['azure', 'microsoft azure', 'azure devops', 'aks']],
  ['GCP', ['gcp', 'google cloud', 'google cloud platform', 'cloud run', 'gke']],
  ['Docker', ['docker', 'docker compose', 'dockerfile', 'containers']],
  ['Kubernetes', ['kubernetes', 'k8s', 'helm', 'istio']],
  ['Terraform', ['terraform', 'iac', 'infrastructure as code']],
  ['Ansible', ['ansible']],
  ['CI/CD', ['ci/cd', 'cicd', 'continuous integration', 'continuous deployment', 'devops']],
  ['GitHub Actions', ['github actions']],
  ['Jenkins', ['jenkins']],
  ['GitLab CI', ['gitlab ci', 'gitlab ci/cd']],
  ['Linux', ['linux', 'ubuntu', 'centos', 'unix']],
  ['Nginx', ['nginx', 'apache httpd']],
  ['Prometheus / Grafana', ['prometheus', 'grafana', 'datadog', 'splunk', 'new relic']],
  ['Git', ['git', 'github', 'gitlab', 'bitbucket']],
  ['Jira', ['jira', 'confluence']],
  ['Agile / Scrum', ['agile', 'scrum', 'kanban']],
  ['Vercel', ['vercel']],
  ['IntelliJ IDEA', ['intellij', 'intellij idea']],
  ['VS Code', ['vs code', 'vscode', 'visual studio code']],

  // AI, ML & Data
  ['Machine Learning', ['machine learning', 'ml']],
  ['Deep Learning', ['deep learning', 'neural networks', 'cnn', 'rnn', 'transformers']],
  ['Generative AI', ['generative ai', 'genai', 'gen ai', 'llm', 'llms', 'ai agents', 'agentic ai']],
  ['RAG / LangChain', ['rag', 'langchain', 'langgraph', 'crewai', 'llamaindex', 'prompt engineering', 'vector database']],
  ['OpenAI / Gemini API', ['openai', 'openai api', 'gemini api', 'google gemini', 'claude api', 'vertex ai']],
  ['Hugging Face', ['hugging face', 'huggingface']],
  ['PyTorch', ['pytorch']],
  ['TensorFlow', ['tensorflow', 'keras']],
  ['Scikit-learn', ['scikit-learn', 'sklearn']],
  ['Pandas', ['pandas']],
  ['NumPy', ['numpy']],
  ['OpenCV', ['opencv']],
  ['NLP', ['nlp', 'natural language processing', 'spacy', 'nltk']],
  ['Computer Vision', ['computer vision', 'yolo', 'object detection']],
  ['Data Analytics', ['data analytics', 'data analysis', 'data visualization']],
  ['Power BI', ['power bi', 'powerbi']],
  ['Tableau', ['tableau']],
  ['Excel', ['excel', 'ms excel', 'microsoft excel', 'vlookup']],
  ['Apache Spark', ['spark', 'apache spark', 'pyspark']],
  ['Snowflake', ['snowflake']],
  ['Databricks', ['databricks']],
  ['Apache Airflow', ['airflow', 'apache airflow']],
  ['Hadoop', ['hadoop', 'hive']],
  ['ETL / dbt', ['etl', 'dbt', 'data pipeline', 'data warehousing']],

  // CS Fundamentals & Architecture
  ['DSA', ['data structures', 'algorithms', 'data structures and algorithms', 'dsa', 'leetcode', 'competitive programming']],
  ['System Design', ['system design', 'high level design', 'low level design', 'hld', 'lld', 'distributed systems']],
  ['OOP', ['oop', 'oops', 'object oriented programming', 'object-oriented programming']],
  ['DBMS', ['dbms', 'rdbms', 'database management']],
  ['Operating Systems', ['operating systems', 'operating system']],
  ['Computer Networks', ['computer networks', 'networking', 'tcp/ip', 'http/https']],
  ['Design Patterns', ['design patterns', 'solid principles', 'clean architecture']],
  ['Multithreading', ['multithreading', 'concurrency', 'collections framework']],

  // Testing & QA
  ['Selenium', ['selenium', 'selenium webdriver']],
  ['Cypress', ['cypress']],
  ['Playwright', ['playwright']],
  ['Postman', ['postman']],
  ['Testing / QA', ['qa', 'quality assurance', 'manual testing', 'automation testing', 'api testing', 'jmeter', 'appium', 'cucumber', 'testng', 'jest', 'vitest']],

  // Security, Design & Enterprise / Core
  ['Cybersecurity', ['cybersecurity', 'cyber security', 'penetration testing', 'owasp', 'ethical hacking', 'siem']],
  ['Figma', ['figma']],
  ['UI/UX Design', ['ui/ux', 'ux design', 'ui design', 'wireframing', 'prototyping']],
  ['Salesforce', ['salesforce', 'salesforce apex', 'lwc']],
  ['ServiceNow', ['servicenow']],
  ['SAP', ['sap', 'sap abap', 'sap hana']],
  ['Blockchain / Web3', ['blockchain', 'web3', 'solidity', 'ethereum', 'smart contracts']],
  ['Embedded / VLSI', ['embedded systems', 'embedded c', 'vlsi', 'verilog', 'systemverilog', 'firmware', 'rtos', 'arduino', 'raspberry pi']],
  ['CAD / Mechanical', ['autocad', 'solidworks', 'catia', 'ansys', 'mechanical design']],
  ['Clinical / Pharma', ['clinical research', 'pharma', 'biotech', 'pharmacovigilance', 'gmp']],
  ['Finance / Accounting', ['accounting', 'financial modeling', 'audit', 'tally', 'bloomberg']],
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

// Build fast alias lookup map -> canonical name so custom skills-section parsing never duplicates canonical skills
const ALIAS_TO_CANONICAL = new Map<string, string>();
for (const [canonical, aliases] of SKILL_ALIASES) {
  ALIAS_TO_CANONICAL.set(canonical.toLowerCase(), canonical);
  for (const a of aliases) {
    ALIAS_TO_CANONICAL.set(a.toLowerCase(), canonical);
  }
}

const SECTION_HEADER_REGEX =
  /^(technical\s+skills|core\s+skills|skills|key\s+skills|skills\s*&\s*technologies|technologies|tech\s+stack|tools\s*&\s*technologies|core\s+competencies|proficiencies)\s*:?$/i;

const NEXT_SECTION_REGEX =
  /^(experience|work\s+experience|professional\s+experience|employment|projects|personal\s+projects|academic\s+projects|education|certifications|certificates|achievements|awards|publications|internships|summary|profile|objective|languages\s+spoken|interests|hobbies|references|declaration)\b/i;

const INLINE_SKILL_LABEL_REGEX =
  /^(?:programming\s+languages|languages|backend|frontend|web\s+technologies|frameworks(?:\s*&\s*libraries)?|libraries|databases?|cloud(?:\s*&\s*devops)?|devops|tools(?:\s*&\s*platforms)?|platforms|ai\s*\/?\s*ml|testing|core\s+cs|concepts|other\s+skills|technical\s+skills|skills|tech\s+stack|ides?)\s*:\s*(.+)$/i;

const STOP_TOKENS = new Set([
  'and', 'or', 'etc', 'with', 'using', 'for', 'the', 'in', 'of', 'to', 'on', 'at', 'by',
  'basic', 'intermediate', 'advanced', 'proficient', 'familiar', 'experienced', 'strong',
  'knowledge', 'good', 'excellent', 'skills', 'technical', 'technologies', 'tools',
  'languages', 'frameworks', 'databases', 'platforms', 'libraries', 'concepts', 'other',
  'english', 'hindi', 'telugu', 'tamil', 'kannada', 'marathi', 'bengali', 'french', 'german',
]);

/**
 * Extracts additional comma/pipe/bullet-separated skills explicitly listed inside a resume's
 * "Skills" / "Technical Skills" section (catches niche tools & frameworks beyond our taxonomy).
 */
function extractSkillsSectionExtras(rawText: string, existingLower: Set<string>): string[] {
  const extras: string[] = [];
  const lines = rawText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let inSkillsSection = false;
  let skillsSectionLines = 0;

  const consumeSkillList = (listText: string) => {
    // Split on comma, pipe, bullets, semicolon (keep C/C++, CI/CD, UI/UX intact)
    const parts = listText
      .split(/[,|;•▪●◦‣–—]+/)
      .map((p) =>
        p
          .replace(/\([^)]*\)/g, '') // strip "(Advanced)", "(3 yrs)"
          .replace(/^[-*·\s]+|[-*·\s.]+$/g, '')
          .trim()
      )
      .filter(Boolean);

    for (const part of parts) {
      if (part.length < 2 || part.length > 32) continue;
      if (/\d{4}/.test(part)) continue; // skip years/dates
      if (/[@]|https?:\/\/|www\./i.test(part)) continue; // skip emails/URLs
      const words = part.split(/\s+/);
      if (words.length > 3) continue; // skip prose sentences
      const lower = part.toLowerCase();
      if (STOP_TOKENS.has(lower)) continue;

      // Map through canonical aliases if it matches one
      const canonical = ALIAS_TO_CANONICAL.get(lower);
      if (canonical) {
        if (!existingLower.has(canonical.toLowerCase())) {
          existingLower.add(canonical.toLowerCase());
          extras.push(canonical);
        }
        continue;
      }

      // Check if it contains a canonical skill already found (e.g. "Java 17" when "Java" is present)
      const subMatches = extractCanonicalSkills(part);
      if (subMatches.length > 0) {
        for (const m of subMatches) {
          if (!existingLower.has(m.toLowerCase())) {
            existingLower.add(m.toLowerCase());
            extras.push(m);
          }
        }
        continue;
      }

      // Accept clean technical tokens (must start with letter, dot, or #; no weird punctuation)
      if (/^[A-Za-z.#][A-Za-z0-9+#./&\-\s]*$/.test(part) && !existingLower.has(lower)) {
        existingLower.add(lower);
        extras.push(part);
      }
    }
  };

  for (const line of lines) {
    if (SECTION_HEADER_REGEX.test(line)) {
      inSkillsSection = true;
      skillsSectionLines = 0;
      continue;
    }

    const inlineMatch = line.match(INLINE_SKILL_LABEL_REGEX);
    if (inlineMatch) {
      consumeSkillList(inlineMatch[1]);
      if (inSkillsSection) skillsSectionLines++;
      continue;
    }

    if (inSkillsSection) {
      if (NEXT_SECTION_REGEX.test(line) || skillsSectionLines >= 14) {
        inSkillsSection = false;
        continue;
      }
      // If a line inside Skills section has a "Category: items" format
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0 && colonIdx < 32) {
        consumeSkillList(line.slice(colonIdx + 1));
      } else {
        consumeSkillList(line);
      }
      skillsSectionLines++;
    }
  }

  return extras;
}

function extractCanonicalSkills(rawText: string): string[] {
  const lower = rawText.toLowerCase();
  const found: string[] = [];

  for (const [canonical, aliases] of SKILL_ALIASES) {
    for (const alias of aliases) {
      // Special boundary handling for C++, C#, .NET, ES6+, etc.
      const isSpecial = /[+#.]/.test(alias);
      const pattern = isSpecial
        ? new RegExp(`(^|[\\s,;/()\\[\\]•|:-])${escapeRegExp(alias)}($|[\\s,;/()\\[\\]•|:-])`, 'i')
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
 * Extract ALL skills from raw resume text or job description/title.
 * Combines 130+ canonical skill matchers + structured Skills-section parsing for extra tools/frameworks.
 */
export function extractSkillsFromText(rawText: string, includeSectionExtras = false): string[] {
  if (!rawText || !rawText.trim()) return [];
  const canonical = extractCanonicalSkills(rawText);
  if (!includeSectionExtras) return canonical;

  const existingLower = new Set(canonical.map((s) => s.toLowerCase()));
  const extras = extractSkillsSectionExtras(rawText, existingLower);
  return [...canonical, ...extras];
}

/**
 * Extract full readable text from a PDF using pdfjs-dist (lazy-loaded on demand).
 * Handles FlateDecode compressed streams, LaTeX/Overleaf, Word, Google Docs, and Canva PDFs.
 */
async function extractTextFromPdf(arrayBuffer: ArrayBuffer): Promise<string> {
  const [pdfjsLib, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);

  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
  }

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
    useSystemFonts: true,
  });
  const pdf = await loadingTask.promise;

  const pageTexts: string[] = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    let lastY: number | null = null;
    const lines: string[] = [];
    let currentLine = '';

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const str = item.str;
      const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;
      const hasEOL = 'hasEOL' in item && Boolean(item.hasEOL);

      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = str;
      } else {
        // Add space if needed between adjacent spans
        if (currentLine && str && !currentLine.endsWith(' ') && !str.startsWith(' ')) {
          currentLine += ' ';
        }
        currentLine += str;
      }

      if (hasEOL) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = '';
        lastY = null;
      } else {
        lastY = y;
      }
    }

    if (currentLine.trim()) lines.push(currentLine.trim());
    pageTexts.push(lines.join('\n'));
  }

  return pageTexts.join('\n\n');
}

/**
 * Extract full readable text from a .docx Word document using mammoth (lazy-loaded on demand).
 */
async function extractTextFromDocx(arrayBuffer: ArrayBuffer): Promise<string> {
  const mammothModule = await import('mammoth/mammoth.browser.min.js');
  const mammoth = (mammothModule.default ?? mammothModule) as {
    extractRawText: (input: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string }>;
  };
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value ?? '';
}

/**
 * Browser-local text extraction for `.pdf`, `.docx`, `.txt`, and `.md` resume files.
 */
export async function extractTextFromResumeFile(file: File): Promise<string> {
  const ext = file.name.toLowerCase();

  if (ext.endsWith('.txt') || ext.endsWith('.md') || file.type.startsWith('text/')) {
    return await file.text();
  }

  const buffer = await file.arrayBuffer();

  if (
    ext.endsWith('.docx') ||
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return await extractTextFromDocx(buffer);
  }

  if (ext.endsWith('.pdf') || file.type === 'application/pdf') {
    return await extractTextFromPdf(buffer);
  }

  // Fallback for unknown text-like files
  return await file.text();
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
    // Generic role title with no tagged skills: give a neutral baseline
    score = 62;
  } else {
    const ratio = matchedSkills.length / jobSkillSet.size;
    // Scale cleanly between 18% and 96% so results feel realistic and informative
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
