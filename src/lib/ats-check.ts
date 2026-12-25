/**
 * Built-in ATS checker (Phase 1.8 engine). Pure functions, no imports, no network.
 * Scores plain resume text 0-100 with transparent heuristic checks and fix hints.
 * This is not a parser test, an ATS vendor score, or a promise of hiring success.
 * It never adds or invents skills: keyword hints only list words that are in the
 * job description and missing from the resume, as a suggestion to the owner.
 */
export type AtsCheck = { id: string; label: string; points: number; max: number; hint: string | null };
export type AtsResult = {
  score: number;
  band: "strong" | "good" | "needs work" | "weak";
  checks: AtsCheck[];
  missingKeywords: string[];
  hints: string[];
};

const ACTION_VERBS = new Set(
  ("led managed built created designed developed delivered improved increased reduced launched owned drove grew " +
    "implemented analysed analyzed optimised optimized automated coordinated negotiated mentored trained wrote " +
    "organised organized streamlined migrated resolved shipped scaled saved generated planned executed supported " +
    "established maintained achieved won closed handled produced introduced rebuilt redesigned cut boosted " +
    "formulated presented reviewed tested deployed configured monitored collaborated initiated spearheaded " +
    "lead manage build create design develop deliver improve increase reduce launch own drive grow implement optimise optimize automate coordinate negotiate mentor train write organise organize streamline migrate resolve ship scale save generate plan execute support establish maintain achieve win close handle produce introduce rebuild redesign boost formulate present review test deploy configure monitor collaborate initiate run send report draft clean conduct prepare track serve ran sent drafted cleaned conducted prepared tracked served manages leads builds creates runs plans handles supports reports").split(" "),
);
const STOP = new Set(
  ("the a an and or of to in for with on at by from as is are be will you your we our this that it their they " +
    "have has had not but if can able work working experience years year role team strong good excellent " +
    "required requirements responsibilities job position candidate looking join company must plus also " +
    "ability skills knowledge using use etc including such other more than into across within about").split(" "),
);

// Step 4: smarter job keywords. Extra filler, location, pay and perk words are ignored.
const STOP2 = new Set(
  ("after before during while where when what which who whom how all any each every some many most both over under between through around per via " +
    "may might should would could shall does did been being was were very just only own apply applying applied include includes included offer offers offered " +
    "roles candidates candidate successful ideal full part time hours hour week weekly month monthly day daily days new best well great high level based related " +
    "similar need needs needed want wanted seek seeking help helps benefits benefit salary compensation competitive bonus insurance vacation equal opportunity " +
    "employer diversity inclusive location remote hybrid onsite office today now asap immediately reporting report reports contact send email resume cv " +
    "preferred desired requirement qualifications qualification responsibilities responsible duties duty main key core overall general various several " +
    "etc versus cent percent annual annually pay paid rate rates range then there here these those them they").split(" "),
);
const SHORT_OK = new Set("seo crm sql aws api css php ppc kpi erp sap ui ux qa hr ci cd ml ai etl bi sem smm cms gtm".split(" "));
const CURRENCY = /\b(?:aud|usd|gbp|eur|inr|cad|nzd|sgd|aed|zar|chf|jpy|cny)\b/gi;
function cleanJd(jd: string): string {
  return jd
    .replace(/https?:\/\/\S+|www\.\S+|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, " ")
    .replace(/\b(?:401\(?k\)?|health|dental|vision|medical|life)\s+(?:and\s+\w+\s+)?(?:benefits|insurance|coverage)\b/gi, " ")
    .replace(/\b(?:based\s+in|located\s+in|in|at|near|across)\s+[A-Z][a-zA-Z]+(?:[ -][A-Z][a-zA-Z]+)*(?:,\s*(?:[A-Z]{2}\b|[A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)?))?(?:\s*\d{4,6})?/g, " ")
    .replace(/\b[A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)*,\s*[A-Z]{2}\b(?:\s*\d{4,6})?/g, " ")
    .replace(CURRENCY, " ")
    .replace(/\$?\d[\d,.]*\s*(?:k|m|lakh|lakhs|crore)?\b/gi, " ");
}
function stem(w: string): string {
  return w.length > 4 ? w.replace(/(?:ing|ed|es|s)$/, "") : w;
}
function keepKeyword(w: string): boolean {
  if (STOP.has(w) || STOP2.has(w)) return false;
  return w.length > 3 || SHORT_OK.has(w);
}

const SECTION_ALIASES: Record<string, string[]> = {
  experience: ["experience", "work experience", "professional experience", "employment", "work history", "internships"],
  education: ["education", "academic background", "qualifications", "academics"],
  skills: ["skills", "core skills", "technical skills", "key skills", "skills and tools"],
  summary: ["summary", "professional summary", "profile", "objective", "career objective", "about me"],
};

function words(s: string): string[] {
  return s.toLowerCase().match(/[a-z]+(?:[+#]+|[.\-][a-z]+)*/g) ?? [];
}

function sectionsFound(lines: string[]): Set<string> {
  const found = new Set<string>();
  for (const raw of lines) {
    const l = raw.trim().replace(/[:\-–—_*#]+$/g, "").replace(/^[#*\s]+/, "").toLowerCase();
    if (!l || l.length > 40) continue;
    for (const [key, names] of Object.entries(SECTION_ALIASES)) if (names.includes(l)) found.add(key);
  }
  return found;
}

export function checkAts(resumeText: string, jobDescription?: string): AtsResult {
  const text = (resumeText ?? "").replace(/\r/g, "");
  const lines = text.split("\n");
  const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);
  const wc = words(text).length;
  const checks: AtsCheck[] = [];
  const add = (id: string, label: string, max: number, got: number, hint: string | null) =>
    checks.push({ id, label, max, points: Math.max(0, Math.min(max, Math.round(got * 10) / 10)), hint });

  // 1. Contact (10)
  const email = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(text);
  const phone = nonEmpty.some((line) => {
    // Scan one line at a time: separate employment dates are not a phone number.
    const candidates = line.match(/\+?\d[\d ().-]{7,}\d/g) ?? [];
    return candidates.some((value) => {
      const digits = value.replace(/\D/g, "");
      return digits.length >= 10 && digits.length <= 15 && !/\b(?:19|20)\d{2}\s*-\s*(?:19|20)\d{2}\b/.test(value);
    });
  });
  add("contact", "Email and phone are present", 10, (email ? 5 : 0) + (phone ? 5 : 0),
    !email && !phone ? "Add an email address and a phone number at the top." : !email ? "Add an email address at the top." : !phone ? "Add a phone number at the top." : null);

  // 2. Sections (20)
  const found = sectionsFound(nonEmpty);
  const need = ["experience", "education", "skills"] as const;
  const have = need.filter((k) => found.has(k)).length;
  const secPts = (have / 3) * 15 + (found.has("summary") ? 5 : 0);
  const missing = need.filter((k) => !found.has(k));
  add("sections", "Standard section headings", 20, secPts,
    missing.length ? `Add clear headings ATS can read: ${missing.map((m) => m[0].toUpperCase() + m.slice(1)).join(", ")}.` : !found.has("summary") ? "Add a short Summary section at the top." : null);

  // 3. Bullets (10)
  const bullets = nonEmpty.filter((l) => /^[•·▪●◦*\-–]\s+\S/.test(l));
  const longBullets = bullets.filter((b) => words(b).length > 35).length;
  const bPts = bullets.length >= 4 ? (longBullets === 0 ? 10 : 6) : bullets.length >= 1 ? 5 : 0;
  add("bullets", "Experience written as short bullets", 10, bPts,
    bullets.length < 4 ? "Write your experience as short bullet points (3 to 5 per role)." : longBullets ? "Shorten bullets longer than about 35 words." : null);

  // 4. Numbers (15)
  const numBullets = bullets.filter((b) => /\d/.test(b)).length;
  const ratio = bullets.length ? numBullets / bullets.length : 0;
  add("numbers", "Results with numbers", 15, Math.min(1, ratio / 0.4) * 15,
    ratio < 0.4 ? "Add real numbers to more bullets (percent, amount, team size, time saved). Only use figures that are true." : null);

  // Step 5: bullet quality note (hint only, score unchanged)
  const weakBullets = bullets.filter((x) => /^[•·▪●◦*\-–]\s+(?:responsible for|duties (?:included|include)|worked on|helped (?:with|to)|assisted with|tasked with|in charge of)\b/i.test(x)).length;

  // 5. Action verbs (10)
  const verbBullets = bullets.filter((b) => ACTION_VERBS.has(words(b.replace(/^[•·▪●◦*\-–]\s+/, ""))[0] ?? "")).length;
  const vr = bullets.length ? verbBullets / bullets.length : 0;
  add("verbs", "Bullets start with action verbs", 10, Math.min(1, vr / 0.6) * 10,
    weakBullets > 0
      ? "Some bullets use weak phrases like 'responsible for' or 'worked on'. Say what you did and what changed."
      : vr < 0.6
        ? "Start bullets with action verbs such as Led, Built, Improved, Delivered."
        : null);

  // 6. Length (10)
  let lenPts = 10;
  let lenHint: string | null = null;
  // One page is a page, not a word count: a sparse one-pager and a dense one are
  // both normal. Only flag what is clearly too thin or clearly too long, so two
  // one-page resumes never land on opposite verdicts ("too short" vs "too long").
  if (wc < 80) { lenPts = 5; lenHint = "The resume is very short. Add a line or two on results for each role."; }
  else if (wc < 150) { lenPts = 8; lenHint = "The resume is on the short side. One more bullet per role would strengthen it."; }
  else if (wc <= 1000) { lenPts = 10; lenHint = "Good length for one to two pages. Add a metric to any bullet that lacks one."; }
  else if (wc <= 1200) { lenPts = 6; lenHint = "The resume is getting long. Trim older or less relevant details."; }
  else { lenPts = 2; lenHint = "The resume is long. Trim it to the most relevant 1000 words or less."; }
  add("length", "Sensible length", 10, lenPts, lenHint);

  // 7. Formatting hazards (10)
  let fmt = 10;
  const issues: string[] = [];
  // Pipes are common in plain skill and contact lines ("SEO | Ads | Sales"). Count them as a table only when
  // 3+ lines share the same number of short cells (a grid), or when it is a markdown-style table.
  const cellsOf = (line: string) => line.split("|").map((c) => c.trim()).filter(Boolean);
  const pipeLines = nonEmpty.filter((line) => (line.match(/\|/g) ?? []).length >= 2 && !/@|https?:|\+?\d[\d ()-]{8,}/i.test(line));
  const byCount = new Map<number, string[][]>();
  for (const line of pipeLines) {
    const cells = cellsOf(line);
    if (cells.length >= 3) byCount.set(cells.length, [...(byCount.get(cells.length) ?? []), cells]);
  }
  const gridTable = [...byCount.values()].some((rows) => {
    if (rows.length < 4) return false;
    const all = rows.flat();
    return all.reduce((n, c) => n + c.length, 0) / all.length <= 18;
  });
  const mdTable = pipeLines.some((line) => /^\s*\|.*\|\s*$/.test(line)) && pipeLines.length >= 2 || nonEmpty.some((line) => /\|\s*:?-{3,}:?\s*\|/.test(line));
  const hasTable = gridTable || mdTable || nonEmpty.some((line) => /\t.*\t/.test(line));
  if (hasTable) { fmt -= 8; issues.push("tables or columns"); }
  if (/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(text)) { fmt -= 3; issues.push("emoji or icons"); }
  if (/\[(image|photo|logo|graphic)\]/i.test(text)) { fmt -= 3; issues.push("images"); }
  add("format", "Plain, ATS-safe formatting", 10, fmt,
    issues.length ? `Remove ${issues.join(", ")}. Use a simple text layout for easier parsing.` : null);

  // 8. Dates (10)
  const dates = text.match(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(?:19|20)\d{2}\b|\b(?:19|20)\d{2}\s*[-–—to]+\s*(?:(?:19|20)\d{2}|present|current|now)\b/gi) ?? [];
  add("dates", "Dates on roles", 10, dates.length >= 2 ? 10 : dates.length === 1 ? 5 : 0,
    dates.length < 2 ? "Add start and end dates (for example Jan 2022 - Present) for your roles." : null);

  // 9. Keyword overlap with the job post (optional, 15 points). Not semantic fit.
  let missingKeywords: string[] = [];
    if (jobDescription && jobDescription.trim().length > 40) {
    const resumeSet = new Set(words(text).map(stem));
    const freq = new Map<string, number>();
    for (const w of words(cleanJd(jobDescription))) if (keepKeyword(w)) freq.set(w, (freq.get(w) ?? 0) + 1);
    const top = [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 20).map((e) => e[0]);
    const absent = top.filter((w) => !resumeSet.has(stem(w)));
    missingKeywords = absent.slice(0, 8);
    const hit = top.length ? (top.length - absent.length) / top.length : 1;
    const kwMax = 15;
    add("keywords", "Matches the job description", kwMax, hit * kwMax,
      missingKeywords.length ? `Words from the job post that your resume does not use: ${missingKeywords.join(", ")}. Add only the ones that are true for you.` : null);
  }

  const max = checks.reduce((s, c) => s + c.max, 0);
  const got = checks.reduce((s, c) => s + c.points, 0);
  // Conservative caps keep a serious text warning from being hidden by other points.
  // These caps are product heuristics, not measured rules from an ATS vendor.
  let score = Math.round((got / max) * 100);
  if (hasTable) score = Math.min(score, 79);
  if (wc > 1100) score = Math.min(score, 79);
  else if (wc > 900) score = Math.min(score, 84);
  if (found.has("experience") && dates.length === 0) score = Math.min(score, 79);
  if (!email || !phone) score = Math.min(score, 84);
  if (wc === 0) score = 0;
  const band = score >= 85 ? "strong" : score >= 70 ? "good" : score >= 50 ? "needs work" : "weak";
  return { score, band, checks, missingKeywords, hints: checks.map((c) => c.hint).filter((h): h is string => !!h) };
}

