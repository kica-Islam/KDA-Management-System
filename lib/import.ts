import "server-only";
import * as XLSX from "xlsx";
import { countryNames } from "@/lib/countries";
import {
  agreedFeeSchema,
  type CourseInput,
  type CourseOption,
  LANGUAGES,
  parseCourse,
  parseStudent,
  REFERRALS,
  type RawInput,
  type StudentInput,
  WEEKDAYS,
} from "@/lib/enrollment";

/** Import limits (spec 5.7). */
export const IMPORT_MAX_BYTES = 1024 * 1024;
export const IMPORT_MAX_ROWS = 500;

type ColumnKey =
  | "first_name"
  | "last_name"
  | "guardian_name"
  | "email"
  | "phone"
  | "gender"
  | "course"
  | "track"
  | "classes_per_week"
  | "agreed_fee"
  | "zakat"
  | "date_of_birth"
  | "country_of_origin"
  | "quran_level"
  | "memorized"
  | "preferred_days"
  | "preferred_time"
  | "languages"
  | "teacher_pref"
  | "referral"
  | "address"
  | "note";

type ColumnDef = { key: ColumnKey; header: string; required: boolean; aliases: string[]; help: string };

/** Columns of the import file, in sample-file order. Headers match ignoring case, spaces and punctuation. */
export const IMPORT_COLUMNS: ColumnDef[] = [
  { key: "first_name", header: "First Name", required: true, aliases: ["first"], help: "The student's first name." },
  { key: "last_name", header: "Last Name", required: true, aliases: ["last", "surname"], help: "The student's last name." },
  { key: "guardian_name", header: "Guardian", required: false, aliases: ["guardian name", "parent", "parent name"], help: "Parent or guardian full name." },
  { key: "email", header: "Email", required: true, aliases: ["email address"], help: "Family email. Brothers and sisters may share one." },
  {
    key: "phone",
    header: "Phone/WhatsApp",
    required: true,
    aliases: ["phone", "whatsapp", "phone number", "mobile"],
    help: "Korean numbers as 010-1234-5678. Other countries with + and the country code, e.g. +880 1712 345678.",
  },
  { key: "gender", header: "Gender", required: false, aliases: ["sex"], help: "Male or Female." },
  {
    key: "course",
    header: "Course",
    required: true,
    aliases: ["course name"],
    help: "Course name or code exactly as in Settings. An unknown course is imported as \"Needs course\".",
  },
  { key: "track", header: "Track", required: false, aliases: ["course track"], help: "Required when the course has tracks, e.g. Tajweed or Hifz." },
  {
    key: "classes_per_week",
    header: "Classes/Week",
    required: true,
    aliases: ["classes per week", "classes", "classes a week"],
    help: "A whole number from 1 to 7. Some tracks need a minimum.",
  },
  {
    key: "agreed_fee",
    header: "Agreed Monthly Fee",
    required: false,
    aliases: ["agreed fee", "monthly fee"],
    help: "Whole won, e.g. 80000. Leave empty for the standard fee.",
  },
  {
    key: "zakat",
    header: "Zakat",
    required: false,
    aliases: ["zakat yes no", "zakat fund"],
    help: "Yes if Zakat covers the discount of the agreed fee, otherwise No (special discount).",
  },
  { key: "date_of_birth", header: "Date of Birth", required: false, aliases: ["dob", "birthday", "birth date"], help: "YYYY-MM-DD, e.g. 2015-03-21, or an Excel date." },
  { key: "country_of_origin", header: "Country of Origin", required: false, aliases: ["country", "origin"], help: "Country name in English." },
  { key: "quran_level", header: "Qur'an Level", required: false, aliases: ["quran level", "reading level", "level"], help: "Beginner, Intermediate or Advanced." },
  { key: "memorized", header: "Memorized", required: false, aliases: ["memorised", "memorization"], help: "What the student has memorized, e.g. Juz 'Amma." },
  {
    key: "preferred_days",
    header: "Preferred Days",
    required: false,
    aliases: ["days"],
    help: "Day names separated by commas, e.g. Sat, Sun. One day for each class a week, or leave empty.",
  },
  {
    key: "preferred_time",
    header: "Preferred Time",
    required: false,
    aliases: ["time"],
    help: "Korea time as a range, e.g. 16:00-17:30 or 4pm-5:30pm.",
  },
  { key: "languages", header: "Languages", required: false, aliases: ["languages spoken", "language"], help: `Separated by commas: ${LANGUAGES.join(", ")}.` },
  {
    key: "teacher_pref",
    header: "Teacher Preference",
    required: false,
    aliases: ["teacher"],
    help: "Male, Female or No preference.",
  },
  {
    key: "referral",
    header: "Referral",
    required: false,
    aliases: ["how did you hear about us", "heard about us", "source"],
    help: `${Object.values(REFERRALS).join(", ")}. Anything else is saved as Other with the text.`,
  },
  { key: "address", header: "Address", required: false, aliases: [], help: "Home address. Needed only for school transport." },
  { key: "note", header: "Note", required: false, aliases: ["notes", "comment"], help: "Saved to the student's Notes & History." },
];

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

const HEADER_INDEX = new Map<string, ColumnKey>();
for (const c of IMPORT_COLUMNS) {
  for (const name of [c.header, c.key, ...c.aliases]) HEADER_INDEX.set(norm(name), c.key);
}

/** Same rule as the database's private.name_key: name without spaces/punctuation, lower case. */
export function nameKey(first: string, last: string): string {
  return norm(first + last);
}

// ---------------------------------------------------------------------------
// Reading the file
// ---------------------------------------------------------------------------
type Grid = string[][];

function pad(n: number, width = 2) {
  return String(n).padStart(width, "0");
}

/** One cell as text. Excel dates and times become YYYY-MM-DD / HH:MM without time-zone shifts. */
function cellText(cell: XLSX.CellObject | undefined): string {
  if (!cell || cell.v === undefined || cell.v === null) return "";
  if (cell.t === "n" && typeof cell.v === "number" && cell.z && XLSX.SSF.is_date(cell.z)) {
    const d = XLSX.SSF.parse_date_code(cell.v);
    if (d) {
      if (cell.v < 1) return `${pad(d.H)}:${pad(d.M)}`;
      return `${pad(d.y, 4)}-${pad(d.m)}-${pad(d.d)}`;
    }
  }
  if (cell.t === "b") return cell.v ? "Yes" : "No";
  if (cell.t === "d" && cell.v instanceof Date) return cell.v.toISOString().slice(0, 10);
  return String(cell.v).trim();
}

function readGrid(bytes: Uint8Array, fileName: string): Grid {
  const isCsv = /\.csv$/i.test(fileName);
  const book = isCsv
    ? // CSV: decode as UTF-8 (BOM removed) and keep every value as text, so 010… keeps its zero.
      XLSX.read(new TextDecoder("utf-8").decode(bytes).replace(/^﻿/, ""), { type: "string", raw: true })
    : XLSX.read(bytes, { type: "array", cellNF: true, cellFormula: false, cellHTML: false });
  const first = book.SheetNames[0];
  const sheet = first ? book.Sheets[first] : undefined;
  if (!sheet || !sheet["!ref"]) return [];
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  const grid: Grid = [];
  for (let r = range.s.r; r <= range.e.r && grid.length <= IMPORT_MAX_ROWS + 1; r++) {
    const row: string[] = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
      row.push(cellText(sheet[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined));
    }
    grid.push(row);
  }
  // Count the real number of rows even past the cap, for the error message.
  if (range.e.r - range.s.r > IMPORT_MAX_ROWS + 1) grid.push(["__too_many__"]);
  return grid;
}

// ---------------------------------------------------------------------------
// Value parsers
// ---------------------------------------------------------------------------
const DAY_BY_PREFIX = new Map<string, string>(WEEKDAYS.map((d) => [d.value, d.value]));

function parseDays(s: string): { days: string[]; bad: string[] } {
  const days: string[] = [];
  const bad: string[] = [];
  for (const token of s.toLowerCase().split(/[^a-z]+/).filter(Boolean)) {
    if (token === "and") continue;
    const day = DAY_BY_PREFIX.get(token.slice(0, 3));
    if (day && token.length >= 2) days.push(day);
    else bad.push(token);
  }
  return { days, bad };
}

function parseClock(s: string): string | null {
  const m = /^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/i.exec(s.trim());
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? "0");
  const ampm = m[3]?.toLowerCase().replace(/\./g, "");
  if (ampm) {
    if (h < 1 || h > 12) return null;
    if (ampm === "pm" && h !== 12) h += 12;
    if (ampm === "am" && h === 12) h = 0;
  }
  if (h > 23 || min > 59) return null;
  return `${pad(h)}:${pad(min)}`;
}

function parseTimeRange(s: string): { from: string; to: string } | null {
  if (!s.trim()) return { from: "", to: "" };
  const parts = s.split(/\s*(?:-|–|—|~|\bto\b)\s*/i).filter(Boolean);
  if (parts.length === 0 || parts.length > 2) return null;
  const from = parseClock(parts[0]);
  const to = parts[1] ? parseClock(parts[1]) : "";
  if (from === null || to === null) return null;
  return { from, to };
}

function parseDate(s: string): string | null {
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s.trim());
  return m ? `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}` : null;
}

const YES = new Set(["yes", "y", "true", "1"]);
const NO = new Set(["no", "n", "false", "0"]);

function matchEnum<T extends string>(value: string, table: Record<string, T>): T | null | undefined {
  const v = norm(value);
  if (!v) return null;
  return table[v];
}

const GENDER_WORDS: Record<string, "male" | "female"> = { male: "male", m: "male", boy: "male", female: "female", f: "female", girl: "female" };
const LEVEL_WORDS: Record<string, "beginner" | "intermediate" | "advanced"> = {
  beginner: "beginner",
  intermediate: "intermediate",
  advanced: "advanced",
};
const TEACHER_WORDS: Record<string, "male" | "female" | "none"> = {
  male: "male",
  maleteacher: "male",
  m: "male",
  female: "female",
  femaleteacher: "female",
  f: "female",
  nopreference: "none",
  none: "none",
  any: "none",
  either: "none",
};

const FIELD_LABEL: Record<string, string> = {
  first_name: "First name",
  last_name: "Last name",
  date_of_birth: "Date of birth",
  gender: "Gender",
  country_of_origin: "Country",
  languages: "Languages",
  quran_level: "Qur'an level",
  memorized: "Memorized",
  guardian_name: "Guardian",
  email: "Email",
  phone_number: "Phone",
  address: "Address",
  referral: "Referral",
  referral_other: "Referral",
  course_id: "Course",
  track_id: "Track",
  classes_per_week: "Classes/Week",
  preferred_days: "Preferred days",
  time_from: "Preferred time",
  time_to: "Preferred time",
  teacher_pref: "Teacher preference",
};

// ---------------------------------------------------------------------------
// Preview
// ---------------------------------------------------------------------------
export type PreviewRow = {
  row: number;
  name: string;
  email: string;
  course: string;
  classes: number | null;
  fee: number | null;
  errors: string[];
  warnings: string[];
  /** Skipped because the student already exists or appears earlier in the file. */
  duplicate: boolean;
};

export type ImportPreview = {
  fileName: string;
  rows: PreviewRow[];
  counts: { total: number; ready: number; withWarnings: number; withErrors: number; duplicates: number };
};

export type ImportPayload = StudentInput &
  Omit<CourseInput, "course_id" | "track_id"> & {
    course_id: string | null;
    track_id: string | null;
    agreed_fee: number | null;
    agreed_fee_fund: "zakat" | "special" | null;
    note: string | null;
    row: number;
  };

export type ExistingStudent = { name_key: string; email: string; student_no: number };

export type AnalyzedFile = { ok: true; preview: ImportPreview; payloads: ImportPayload[] } | { ok: false; error: string };

const NO_COURSE_ID = "00000000-0000-0000-0000-000000000000";
/** A stand-in course for rows without a known course, so classes, days and times are still checked. */
const noCourse: CourseOption = { id: NO_COURSE_ID, code: "", name: "", description: null, monthly_fee: 0, tracks: [] };

/**
 * Reads and checks an import file. Every row goes through the same validation as the
 * Add Student form. Rows with errors, and duplicates, are left out of `payloads`.
 */
export function analyzeImport(
  bytes: Uint8Array,
  fileName: string,
  courses: CourseOption[],
  existing: ExistingStudent[],
): AnalyzedFile {
  if (!/\.(csv|xlsx)$/i.test(fileName)) return { ok: false, error: "Upload a .csv or .xlsx file." };
  if (bytes.byteLength === 0) return { ok: false, error: "The file is empty." };
  if (bytes.byteLength > IMPORT_MAX_BYTES) return { ok: false, error: "The file is larger than 1 MB. Split it into smaller files." };

  let grid: Grid;
  try {
    grid = readGrid(bytes, fileName);
  } catch {
    return { ok: false, error: "The file could not be read. Save it again as .xlsx or UTF-8 .csv and retry." };
  }
  if (grid.at(-1)?.[0] === "__too_many__") {
    return { ok: false, error: `The file has more than ${IMPORT_MAX_ROWS} rows. Split it into smaller files.` };
  }
  const headerAt = grid.findIndex((r) => r.some((c) => c !== ""));
  if (headerAt < 0) return { ok: false, error: "The file is empty." };

  const columnAt = new Map<ColumnKey, number>();
  grid[headerAt].forEach((h, i) => {
    const key = HEADER_INDEX.get(norm(h));
    if (key && !columnAt.has(key)) columnAt.set(key, i);
  });
  const missing = IMPORT_COLUMNS.filter((c) => c.required && !columnAt.has(c.key)).map((c) => c.header);
  if (missing.length > 0) {
    return {
      ok: false,
      error: `Missing column${missing.length === 1 ? "" : "s"}: ${missing.join(", ")}. Use the headers from the sample file.`,
    };
  }

  const countries = new Map(countryNames().map((n) => [norm(n), n]));
  const referralByWord = new Map<string, keyof typeof REFERRALS>();
  for (const [k, label] of Object.entries(REFERRALS) as [keyof typeof REFERRALS, string][]) {
    referralByWord.set(norm(k), k);
    referralByWord.set(norm(label), k);
  }
  const languageByWord = new Map(LANGUAGES.map((l) => [norm(l), l]));
  const known = new Map(existing.map((s) => [`${s.name_key}|${s.email}`, s.student_no]));
  const seen = new Map<string, number>();

  const rows: PreviewRow[] = [];
  const payloads: ImportPayload[] = [];

  for (let r = headerAt + 1; r < grid.length; r++) {
    const cells = grid[r];
    if (cells.every((c) => c === "")) continue;
    const get = (k: ColumnKey) => {
      const i = columnAt.get(k);
      return i === undefined ? "" : (cells[i] ?? "").trim();
    };
    const rowNo = r + 1;
    const errors: string[] = [];
    const warnings: string[] = [];

    // --- course and track ------------------------------------------------------
    const courseText = get("course");
    const course = courseText
      ? courses.find((c) => norm(c.name) === norm(courseText) || norm(c.code) === norm(courseText))
      : undefined;
    let trackId = "";
    if (!course) {
      warnings.push(
        courseText
          ? `Course "${courseText}" is not in Settings. Imported as "Needs course"; set it on the profile.`
          : 'No course. Imported as "Needs course"; set it on the profile.',
      );
      if (get("track")) warnings.push("The track is ignored until the course is set.");
    } else if (course.tracks.length > 0) {
      const trackText = get("track");
      const track = trackText
        ? course.tracks.find((t) => norm(t.name) === norm(trackText))
        : course.tracks.length === 1
          ? course.tracks[0]
          : undefined;
      if (track) trackId = track.id;
      else
        errors.push(
          `Track: ${trackText ? `"${trackText}" is not a ${course.name} track` : "required"}. Use ${course.tracks.map((t) => t.name).join(" or ")}.`,
        );
    }

    // --- values that need translating ------------------------------------------
    const raw: RawInput = {
      first_name: get("first_name"),
      last_name: get("last_name"),
      guardian_name: get("guardian_name"),
      email: get("email"),
      phone_country: "KR",
      phone_number: get("phone"),
      memorized: get("memorized"),
      address: get("address"),
      needs_transport: "no",
      existing_student: "yes",
      classes_per_week: get("classes_per_week"),
      course_id: course?.id ?? NO_COURSE_ID,
      track_id: trackId,
      date_of_birth: "",
      gender: "",
      quran_level: "",
      teacher_pref: "",
      country_of_origin: "",
      referral: "",
      referral_other: "",
      languages: [],
      preferred_days: [],
      time_from: "",
      time_to: "",
    };

    const dob = get("date_of_birth");
    if (dob) {
      const iso = parseDate(dob);
      if (iso) raw.date_of_birth = iso;
      else errors.push("Date of birth: use YYYY-MM-DD, e.g. 2015-03-21.");
    }
    const gender = matchEnum(get("gender"), GENDER_WORDS);
    if (gender === undefined) errors.push("Gender: use Male or Female.");
    else if (gender) raw.gender = gender;

    const level = matchEnum(get("quran_level"), LEVEL_WORDS);
    if (level === undefined) errors.push("Qur'an level: use Beginner, Intermediate or Advanced.");
    else if (level) raw.quran_level = level;

    const teacher = matchEnum(get("teacher_pref"), TEACHER_WORDS);
    if (teacher === undefined) errors.push("Teacher preference: use Male, Female or No preference.");
    else if (teacher) raw.teacher_pref = teacher;

    const country = get("country_of_origin");
    if (country) raw.country_of_origin = countries.get(norm(country)) ?? country;

    const referral = get("referral");
    if (referral) {
      const key = referralByWord.get(norm(referral));
      if (key) raw.referral = key;
      else {
        raw.referral = "other";
        raw.referral_other = referral;
      }
    }

    const langText = get("languages");
    if (langText) {
      const langs: string[] = [];
      const unknown: string[] = [];
      for (const part of langText.split(/[,;/|]+/).map((s) => s.trim()).filter(Boolean)) {
        const lang = languageByWord.get(norm(part));
        if (lang) langs.push(lang);
        else unknown.push(part);
      }
      raw.languages = langs;
      if (unknown.length > 0) warnings.push(`Languages not on the list were left out: ${unknown.join(", ")}.`);
    }

    const daysText = get("preferred_days");
    if (daysText) {
      const { days, bad } = parseDays(daysText);
      if (bad.length > 0) errors.push(`Preferred days: "${bad.join(", ")}" is not a day. Use Sat, Sun, Mon …`);
      else raw.preferred_days = days;
    }

    const time = parseTimeRange(get("preferred_time"));
    if (time) {
      raw.time_from = time.from;
      raw.time_to = time.to;
    } else errors.push("Preferred time: use a range like 16:00-17:30.");

    // --- shared validation (same as Add Student) ---------------------------------
    const student = parseStudent(raw, "admin");
    const courseCheck = parseCourse(raw, "admin", course ? courses : [noCourse]);
    for (const [field, message] of Object.entries({
      ...(student.ok ? {} : student.fieldErrors),
      ...(courseCheck.ok ? {} : courseCheck.fieldErrors),
    })) {
      if (field === "track_id" && errors.some((e) => e.startsWith("Track:"))) continue;
      const text = `${FIELD_LABEL[field] ?? field}: ${message}`;
      if (!errors.includes(text)) errors.push(text);
    }

    // --- agreed fee ----------------------------------------------------------------
    const fee = agreedFeeSchema.safeParse(get("agreed_fee"));
    let agreed: number | null = null;
    let fund: "zakat" | "special" | null = null;
    const zakatText = get("zakat").toLowerCase();
    if (!fee.success) errors.push(`Agreed monthly fee: ${fee.error.issues[0]?.message ?? "Enter a whole number of won."}`);
    else agreed = fee.data;
    if (zakatText && !YES.has(zakatText) && !NO.has(zakatText)) errors.push("Zakat: use Yes or No.");
    if (agreed !== null) {
      fund = YES.has(zakatText) ? "zakat" : "special";
      if (!course) errors.push("Agreed monthly fee: set a known course to use an agreed fee.");
      else if (agreed > course.monthly_fee) warnings.push(`The agreed fee is more than the standard fee (₩${course.monthly_fee.toLocaleString("en-US")}).`);
    } else if (zakatText && YES.has(zakatText)) {
      warnings.push("Zakat is ignored because there is no agreed fee.");
    }

    const note = get("note");
    if (note.length > 2000) errors.push("Note: use 2,000 characters or fewer.");

    // --- duplicates ----------------------------------------------------------------
    const first = String(raw.first_name);
    const last = String(raw.last_name);
    const email = String(raw.email).toLowerCase();
    const dupKey = `${nameKey(first, last)}|${email}`;
    let duplicate = false;
    if (first && last && email) {
      const no = known.get(dupKey);
      const earlier = seen.get(dupKey);
      if (no !== undefined) {
        duplicate = true;
        warnings.unshift(`Already a student (#${no}). This row will be skipped.`);
      } else if (earlier !== undefined) {
        duplicate = true;
        warnings.unshift(`Same student as row ${earlier}. This row will be skipped.`);
      } else seen.set(dupKey, rowNo);
    }

    rows.push({
      row: rowNo,
      name: `${first} ${last}`.trim(),
      email,
      course: course ? `${course.name}${trackId ? ` · ${course.tracks.find((t) => t.id === trackId)?.name}` : ""}` : "Needs course",
      classes: courseCheck.ok ? courseCheck.data.classes_per_week : null,
      fee: course ? (agreed ?? course.monthly_fee) : null,
      errors,
      warnings,
      duplicate,
    });

    if (errors.length === 0 && !duplicate && student.ok && courseCheck.ok) {
      payloads.push({
        ...student.data,
        ...courseCheck.data,
        course_id: course?.id ?? null,
        track_id: course ? courseCheck.data.track_id : null,
        agreed_fee: agreed,
        agreed_fee_fund: fund,
        note: note || null,
        row: rowNo,
      });
    }
  }

  if (rows.length === 0) return { ok: false, error: "The file has a header row but no students." };

  const withErrors = rows.filter((r) => r.errors.length > 0).length;
  const duplicates = rows.filter((r) => r.duplicate && r.errors.length === 0).length;
  return {
    ok: true,
    payloads,
    preview: {
      fileName,
      rows,
      counts: {
        total: rows.length,
        ready: payloads.length,
        withWarnings: rows.filter((r) => r.errors.length === 0 && !r.duplicate && r.warnings.length > 0).length,
        withErrors,
        duplicates,
      },
    },
  };
}
