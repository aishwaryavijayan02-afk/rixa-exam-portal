/**
 * Bloom's Taxonomy conversion for question banks uploaded to the Academic Vault.
 *
 * Staff may upload a question bank in any layout. After upload every question
 * is converted to the Bloom's Taxonomy pattern:
 *   - its Bloom's level comes from an explicit tag when the file has one
 *     ("L1", "K2", "BTL4", "Level 5", "(Remember)", a Bloom column in Excel),
 *     otherwise it is inferred from the question's action verb;
 *   - questions are arranged like the original paper: all MCQs (Section A),
 *     then all Descriptive (Section B), each unit-wise from L1 Remember to
 *     L6 Create.
 */

export const BLOOM_LEVELS = ["Remember", "Understand", "Apply", "Analyze", "Evaluate", "Create"] as const;
export type BloomLevelName = (typeof BLOOM_LEVELS)[number];

const LEVEL_NAME_TO_NUMBER: Record<string, number> = {
  remember: 1, remembering: 1, knowledge: 1, recall: 1,
  understand: 2, understanding: 2, comprehension: 2,
  apply: 3, applying: 3, application: 3,
  analyze: 4, analyse: 4, analyzing: 4, analysing: 4, analysis: 4,
  evaluate: 5, evaluating: 5, evaluation: 5,
  create: 6, creating: 6, synthesis: 6,
};

/**
 * The university's "REVISED Bloom's Taxonomy Action Verbs" table, column by
 * column (I Remembering ... VI Creating). A verb can sit in more than one
 * column (Choose, Explain, Compare, ...): every column it appears in is an
 * allowed level for a question that uses it.
 */
export const BLOOM_VERB_TABLE: Record<number, string[]> = {
  1: ["choose", "define", "find", "how", "label", "list", "match", "name", "omit", "recall", "relate", "select", "show", "spell", "tell", "what", "when", "where", "which", "who", "why"],
  2: ["classify", "compare", "contrast", "demonstrate", "explain", "extend", "illustrate", "infer", "interpret", "outline", "relate", "rephrase", "show", "summarize", "translate"],
  3: ["apply", "build", "choose", "construct", "develop", "experiment with", "identify", "interview", "make use of", "model", "organize", "plan", "select", "solve", "utilize"],
  4: ["analyze", "assume", "categorize", "classify", "compare", "conclusion", "contrast", "discover", "dissect", "distinguish", "divide", "examine", "function", "inference", "inspect", "list", "motive", "relationships", "simplify", "survey", "take part in", "test for", "theme"],
  5: ["agree", "appraise", "assess", "award", "choose", "compare", "conclude", "criteria", "criticize", "decide", "deduct", "defend", "determine", "disprove", "estimate", "evaluate", "explain", "importance", "influence", "interpret", "judge", "justify", "mark", "measure", "opinion", "perceive", "prioritize", "prove", "rate", "recommend", "rule on", "select", "support", "value"],
  6: ["adapt", "build", "change", "choose", "combine", "compile", "compose", "construct", "create", "delete", "design", "develop", "discuss", "elaborate", "estimate", "formulate", "happen", "imagine", "improve", "invent", "make up", "maximize", "minimize", "modify", "original", "originate", "plan", "predict", "propose", "solution", "solve", "suppose", "test", "theory"],
};

/** Table verb -> every level (1-6) whose column lists it, lowest first. */
const VERB_LEVELS: Map<string, number[]> = (() => {
  const map = new Map<string, number[]>();
  Object.entries(BLOOM_VERB_TABLE).forEach(([level, verbs]) =>
    verbs.forEach((verb) => map.set(verb, [...(map.get(verb) || []), Number(level)].sort((a, b) => a - b))),
  );
  return map;
})();
const PHRASES = [...VERB_LEVELS.keys()].filter((v) => v.includes(" ")).sort((a, b) => b.length - a.length);

/** Base form of a word as written in the table ("explained" -> "explain", "analyse" -> "analyze"). */
function tableVerb(word: string): string | null {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return null;
  // British spellings: analyse -> analyze, summarised -> summarized.
  const american = w.replace(/ys(e|es|ed|ing)$/, "yz$1").replace(/is(e|es|ed|ing)$/, "iz$1");
  const candidates = new Set<string>();
  for (const form of [w, american]) {
    candidates.add(form);
    if (form.endsWith("ies")) candidates.add(form.slice(0, -3) + "y");
    if (form.endsWith("ied")) candidates.add(form.slice(0, -3) + "y");
    if (form.endsWith("es")) candidates.add(form.slice(0, -2));
    if (form.endsWith("s")) candidates.add(form.slice(0, -1));
    if (form.endsWith("ed")) { candidates.add(form.slice(0, -2)); candidates.add(form.slice(0, -1)); }
    if (form.endsWith("ing")) { candidates.add(form.slice(0, -3)); candidates.add(form.slice(0, -3) + "e"); }
  }
  for (const c of candidates) if (VERB_LEVELS.has(c) && !c.includes(" ")) return c;
  return null;
}

export interface BloomVerbMatch {
  /** The table verb found (base form). */
  verb: string;
  /** Allowed levels for that verb (1-6), lowest first. */
  levels: number[];
}

// Words that can come before the action verb: "Briefly explain", "With a
// neat diagram, explain", "In detail discuss".
const LEAD_IN = /^(?:(?:briefly|critically|clearly|carefully|also|then|now|please|kindly|hence|thus)\s+|(?:with|using|by)\s+(?:a\s+|the\s+)?(?:neat\s+|suitable\s+|labelled\s+|labeled\s+)?(?:diagram|sketch|figure|example|examples|illustration)s?\s+|in\s+(?:detail|brief|short)\s+)+/;

/**
 * The action verb of a question according to the university table: the
 * first word of a sentence (after numbering and lead-ins such as "Briefly"),
 * or a table phrase such as "make use of" there. Sentences are tried in
 * order, so "Describe X. Explain Y." uses Explain. Words in the middle of a
 * sentence ("... the functions of ...") are never taken as the verb.
 * Returns null when no sentence starts with a verb from the table.
 */
export function findBloomVerb(text: string): BloomVerbMatch | null {
  const sentences = (text || "")
    .replace(/^\s*(?:q(?:uestion)?\s*)?\d+\s*[.)\-:]\s*/i, "") // "1." / "Q3)" numbering
    .split(/[.?!;:\n]+/)
    .map((s) => s.toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim().replace(LEAD_IN, ""))
    .filter(Boolean);
  for (const sentence of sentences) {
    const phrase = PHRASES.find((p) => sentence === p || sentence.startsWith(`${p} `));
    if (phrase) return { verb: phrase, levels: VERB_LEVELS.get(phrase)! };
    const verb = tableVerb(sentence.split(" ")[0]);
    if (verb) return { verb, levels: VERB_LEVELS.get(verb)! };
  }
  return null;
}

export interface BloomCheck {
  /** Level the question should have (1-6), or null when it cannot be decided. */
  level: number | null;
  verb: string | null;
  allowed: number[];
  /** ok: matches the table; corrected: level changed to fit the verb; assigned: had no level; no-verb: no table verb, left as is. */
  status: "ok" | "corrected" | "assigned" | "no-verb";
  previous: number | null;
}

/** Checks a question's Bloom level against the university verb table. */
export function checkBloomLevel(text: string, currentLevel?: string | number | null): BloomCheck {
  const current =
    typeof currentLevel === "number"
      ? currentLevel
      : detectExplicitBloomLevel(String(currentLevel || "")) ?? (currentLevel ? LEVEL_NAME_TO_NUMBER[String(currentLevel).trim().toLowerCase()] ?? null : null);
  const match = findBloomVerb(text);
  if (!match) return { level: current, verb: null, allowed: [], status: "no-verb", previous: current };
  if (current && match.levels.includes(current)) return { level: current, verb: match.verb, allowed: match.levels, status: "ok", previous: current };
  if (!current) return { level: match.levels[0], verb: match.verb, allowed: match.levels, status: "assigned", previous: null };
  // Nearest allowed level to the one given (ties go to the lower level).
  const nearest = [...match.levels].sort((a, b) => Math.abs(a - current) - Math.abs(b - current) || a - b)[0];
  return { level: nearest, verb: match.verb, allowed: match.levels, status: "corrected", previous: current };
}

export function bloomLevelName(level: number): BloomLevelName {
  return BLOOM_LEVELS[Math.min(6, Math.max(1, level)) - 1];
}

/**
 * Reads an explicit Bloom's level from a question (or a dedicated cell value).
 * Returns 1–6, or null when the text carries no level tag.
 */
export function detectExplicitBloomLevel(text: string): number | null {
  const value = (text || "").trim();
  if (!value) return null;

  // Codes: L1, K2, BL3, BTL4, KL5, CL6 (optionally "L-1", "K 2", "BT 3")
  const code = value.match(/(?:^|[\s(\[|,;:/-])(?:BTL|BT|BL|KL|CL|K|L)\s*[-.]?\s*([1-6])(?=$|[\s)\],;:|./-])/i);
  if (code) return Number(code[1]);

  // "Level 3", "Bloom's Level: 4"
  const levelNumber = value.match(/\b(?:bloom'?s?\s*)?(?:taxonomy\s*)?level\s*[-:]?\s*([1-6])\b/i);
  if (levelNumber) return Number(levelNumber[1]);

  // A level name used as a tag: "(Remember)", "[Apply]", "Bloom: Create",
  // or the whole cell being the level name.
  const names = Object.keys(LEVEL_NAME_TO_NUMBER).join("|");
  const whole = value.match(new RegExp(`^(?:bloom'?s?\\s*(?:level|taxonomy)?\\s*[-:]?\\s*)?(${names})$`, "i"));
  if (whole) return LEVEL_NAME_TO_NUMBER[whole[1].toLowerCase()];
  const tagged = value.match(new RegExp(`(?:[(\\[]\\s*(${names})\\s*[)\\]])|(?:bloom'?s?\\s*(?:level|taxonomy)?\\s*[-:]\\s*(${names})\\b)|(?:\\|\\s*(${names})\\s*(?:\\||$))`, "i"));
  if (tagged) return LEVEL_NAME_TO_NUMBER[(tagged[1] || tagged[2] || tagged[3]).toLowerCase()];

  return null;
}

/**
 * Infers a Bloom's level from the question's action verb, using the
 * university verb table: the first table verb of the question gives its
 * lowest listed level ("Explain ..." -> L2, "Discuss ..." -> L6). Returns null
 * when the question uses no verb from the table.
 */
export function inferBloomLevel(text: string): number | null {
  return findBloomVerb(text)?.levels[0] ?? null;
}

/** Removes Bloom / CO tags ("CO1 L2", "(BTL3)", "[Apply]") around the question text. */
export function stripBloomTags(text: string): string {
  const names = Object.keys(LEVEL_NAME_TO_NUMBER).join("|");
  const tag = `(?:CO\\s*\\d{1,2}|(?:BTL|BT|BL|KL|CL|K|L)\\s*[-.]?\\s*[1-6])`;
  return (text || "")
    .replace(new RegExp(`^(?:\\s*[(\\[]?\\s*${tag}\\s*[)\\]]?\\s*[,|/:-]?)+\\s+`, "i"), "")
    .replace(new RegExp(`(?:\\s*[(\\[]\\s*(?:${tag}|${names})\\s*[)\\]])+\\s*$`, "i"), "")
    .replace(new RegExp(`(?:\\s+[|,/-]?\\s*${tag})+\\s*$`, "i"), "")
    .trim();
}

const ROMAN: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
function romanToNumber(value: string): number {
  let total = 0;
  for (let i = 0; i < value.length; i += 1) {
    const current = ROMAN[value[i]] || 0;
    const next = ROMAN[value[i + 1]] || 0;
    total += current < next ? -current : current;
  }
  return total;
}

/** "Unit III - Thermodynamics" → 3, "2" → 2, "Module 4" → 4; unknown → 99. */
export function unitNumber(unit: string | undefined): number {
  const value = (unit || "").trim().toLowerCase();
  const match = value.match(/^(?:unit|module|chapter)?\s*[-:]?\s*(\d+|[ivxlcdm]+)\b/);
  if (!match) return 99;
  const n = /^\d+$/.test(match[1]) ? Number(match[1]) : romanToNumber(match[1]);
  return n > 0 ? n : 99;
}

interface BloomConvertible {
  question: string;
  type?: string;
  unit?: string;
  options?: string[];
  marks?: number;
  bloomLevel?: string;
  /** Value of a Bloom / BL / BTL / K-level column, when the file has one. */
  bloomCell?: string;
}

/**
 * Converts any parsed question bank to the Bloom's Taxonomy pattern: assigns a
 * Bloom's level to every question, splits questions into MCQ and Descriptive,
 * and orders them MCQ section first, then Descriptive, each unit-wise L1 → L6.
 */
export function convertToBloomPattern<T extends BloomConvertible>(questions: T[]): (T & { type: "MCQ" | "Descriptive"; bloomLevel: BloomLevelName })[] {
  const converted = questions.map((q, index) => {
    const hasOptions = (q.options || []).filter((option) => option && option.trim()).length >= 2;
    const type: "MCQ" | "Descriptive" = hasOptions || /mcq|multiple[\s-]*choice|objective/i.test(q.type || "") ? "MCQ" : "Descriptive";
    const given =
      detectExplicitBloomLevel(q.bloomCell || "") ??
      detectExplicitBloomLevel(q.bloomLevel || "") ??
      detectExplicitBloomLevel(q.question);
    // The level must fit the question's verb in the university verb table.
    const checked = checkBloomLevel(stripBloomTags(q.question) || q.question, given);
    const level = checked.level ?? (type === "MCQ" ? 1 : (q.marks || 0) >= 10 ? 4 : 2);
    const { bloomCell: _bloomCell, ...rest } = q;
    void _bloomCell;
    return {
      item: {
        ...rest,
        question: stripBloomTags(q.question) || q.question,
        options: hasOptions ? q.options : undefined,
        type,
        bloomLevel: bloomLevelName(level),
      } as unknown as T & { type: "MCQ" | "Descriptive"; bloomLevel: BloomLevelName },
      unit: unitNumber(q.unit),
      level,
      index,
    };
  });

  // Like the original paper: all MCQs (Section A) first, then all Descriptive
  // questions (Section B); each section unit-wise, L1 Remember → L6 Create.
  converted.sort(
    (a, b) =>
      (a.item.type === b.item.type ? 0 : a.item.type === "MCQ" ? -1 : 1) ||
      a.unit - b.unit ||
      a.level - b.level ||
      a.index - b.index,
  );
  return converted.map((entry) => entry.item);
}

/** Groups converted questions as Unit → { MCQ, Descriptive } for display. */
export function groupByUnitAndType<T extends { unit?: string; type?: string }>(questions: T[]) {
  const units = new Map<string, { unit: string; mcq: T[]; descriptive: T[] }>();
  questions.forEach((q) => {
    const n = unitNumber(q.unit);
    const key = n === 99 ? q.unit || "General" : `Unit ${n}`;
    const group = units.get(key) || { unit: n === 99 ? key : (q.unit && /[-–—:]/.test(q.unit) ? q.unit : key), mcq: [], descriptive: [] };
    (q.type === "MCQ" ? group.mcq : group.descriptive).push(q);
    units.set(key, group);
  });
  return [...units.values()];
}
