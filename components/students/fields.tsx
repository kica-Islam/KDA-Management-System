"use client";

import { type ReactNode, useId, useState } from "react";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import {
  type CourseOption,
  GENDERS,
  LANGUAGES,
  QURAN_LEVELS,
  REFERRALS,
  TEACHER_PREFS,
  WEEKDAYS,
} from "@/lib/enrollment";

export type Errors = Record<string, string | undefined>;
export type Option = { value: string; label: string };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// ---------------------------------------------------------------------------
// Fieldset with a legend, for radio and checkbox groups
// ---------------------------------------------------------------------------
export function ChoiceGroup({
  name,
  legend,
  options,
  type,
  value,
  defaultValue,
  onChange,
  error,
  hint,
  required,
  columns = 2,
  isDisabled,
}: {
  name: string;
  legend: string;
  options: Option[];
  type: "radio" | "checkbox";
  /** Controlled: the chosen value(s). */
  value?: string | string[];
  defaultValue?: string | string[];
  onChange?: (value: string, checked: boolean) => void;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  columns?: 1 | 2 | 3 | 4;
  isDisabled?: (value: string) => boolean;
}) {
  const id = useId();
  const chosen = (v: string, from: string | string[] | undefined) =>
    Array.isArray(from) ? from.includes(v) : from === v;
  return (
    <fieldset
      className="flex min-w-0 flex-col gap-2"
      aria-describedby={[error ? `${id}-error` : null, hint && !error ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined}
      aria-invalid={error ? true : undefined}
    >
      <legend className="mb-1.5 text-body font-medium text-gray-700">
        {legend}
        {required ? (
          <span className="text-danger-text" aria-hidden="true">
            {" "}
            *
          </span>
        ) : null}
      </legend>
      <div
        className={cn(
          "grid gap-x-4 gap-y-1",
          columns === 2 && "sm:grid-cols-2",
          columns === 3 && "grid-cols-2 sm:grid-cols-3",
          columns === 4 && "grid-cols-2 sm:grid-cols-4",
        )}
      >
        {options.map((o) => {
          const disabled = isDisabled?.(o.value) ?? false;
          return (
            <label
              key={o.value}
              className={cn(
                "flex min-h-11 items-center gap-2.5 rounded-sm px-1 text-body text-gray-800 md:min-h-9",
                disabled ? "cursor-not-allowed text-gray-500" : "cursor-pointer hover:bg-gray-50",
              )}
            >
              <input
                type={type}
                name={name}
                value={o.value}
                required={required && type === "radio"}
                disabled={disabled}
                {...(value !== undefined
                  ? { checked: chosen(o.value, value), onChange: (e) => onChange?.(o.value, e.target.checked) }
                  : {
                      defaultChecked: chosen(o.value, defaultValue),
                      onChange: onChange ? (e) => onChange(o.value, e.target.checked) : undefined,
                    })}
                className="size-4 shrink-0"
              />
              {o.label}
            </label>
          );
        })}
      </div>
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-small text-gray-500">
          {hint}
        </p>
      ) : null}
      <p id={`${id}-error`} aria-live="polite" className={cn("text-small text-danger-text", !error && "sr-only")}>
        {error ?? ""}
      </p>
    </fieldset>
  );
}

const options = (o: Record<string, string>): Option[] => Object.entries(o).map(([value, label]) => ({ value, label }));

// ---------------------------------------------------------------------------
// Date of birth: Month / Day / Year (age is calculated, never typed)
// ---------------------------------------------------------------------------
export function DateOfBirthField({
  defaultValue,
  error,
  required,
  onChange,
  idPrefix,
  currentYear,
}: {
  defaultValue?: string | null;
  error?: string;
  required?: boolean;
  onChange?: (iso: string) => void;
  idPrefix: string;
  /** Passed from the server, so rendering never reads the clock. */
  currentYear: number;
}) {
  const [y0, m0, d0] = (defaultValue ?? "").split("-");
  const [parts, setParts] = useState({ y: y0 ?? "", m: m0 ? String(Number(m0)) : "", d: d0 ? String(Number(d0)) : "" });
  const years = Array.from({ length: 98 }, (_, i) => String(currentYear - 3 - i));

  const update = (key: "y" | "m" | "d", value: string) => {
    const next = { ...parts, [key]: value };
    setParts(next);
    if (next.y && next.m && next.d) {
      onChange?.(`${next.y}-${next.m.padStart(2, "0")}-${next.d.padStart(2, "0")}`);
    } else onChange?.("");
  };

  const id = `${idPrefix}dob`;
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="mb-1.5 text-body font-medium text-gray-700">
        Date of birth
        {required ? (
          <span className="text-danger-text" aria-hidden="true">
            {" "}
            *
          </span>
        ) : null}
      </legend>
      <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_6.25rem] gap-2">
        <Select
          name="dob_month"
          className="pl-2.5! pr-5!"
          aria-label="Month"
          value={parts.m}
          onChange={(e) => update("m", e.target.value)}
          invalid={Boolean(error)}
          required={required}
        >
          <option value="">Month</option>
          {MONTHS.map((m, i) => (
            <option key={m} value={String(i + 1)}>
              {m}
            </option>
          ))}
        </Select>
        <Select
          name="dob_day"
          className="pl-2.5! pr-5!"
          aria-label="Day"
          value={parts.d}
          onChange={(e) => update("d", e.target.value)}
          invalid={Boolean(error)}
          required={required}
        >
          <option value="">Day</option>
          {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
        <Select
          name="dob_year"
          className="pl-2.5! pr-5!"
          aria-label="Year"
          value={parts.y}
          onChange={(e) => update("y", e.target.value)}
          invalid={Boolean(error)}
          required={required}
        >
          <option value="">Year</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </Select>
      </div>
      <p id={`${id}-error`} aria-live="polite" className={cn("text-small text-danger-text", !error && "sr-only")}>
        {error ?? ""}
      </p>
    </fieldset>
  );
}

// ---------------------------------------------------------------------------
// Phone with country code (default South Korea +82)
// ---------------------------------------------------------------------------
export function PhoneField({
  phoneCountries,
  defaultCountry = "KR",
  defaultNumber = "",
  error,
  required,
  idPrefix,
  label = "Phone / WhatsApp",
}: {
  phoneCountries: { code: string; label: string }[];
  defaultCountry?: string;
  defaultNumber?: string;
  error?: string;
  required?: boolean;
  idPrefix: string;
  label?: string;
}) {
  const id = `${idPrefix}phone_number`;
  return (
    <Field id={id} label={label} required={required} error={error} hint="Include the area code, e.g. 010-1234-5678.">
      <div className="grid grid-cols-[minmax(0,9.5rem)_1fr] gap-2">
        <Select name="phone_country" aria-label="Country code" defaultValue={defaultCountry}>
          {phoneCountries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </Select>
        <Input
          id={id}
          name="phone_number"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          defaultValue={defaultNumber}
          required={required}
          maxLength={30}
          invalid={Boolean(error)}
          {...describedBy(id, error, true)}
        />
      </div>
    </Field>
  );
}

// ---------------------------------------------------------------------------
// Student details
// ---------------------------------------------------------------------------
export type StudentDefaults = {
  first_name?: string;
  last_name?: string;
  date_of_birth?: string | null;
  gender?: string | null;
  country_of_origin?: string | null;
  languages?: string[];
  quran_level?: string | null;
  memorized?: string | null;
};

export function StudentDetailsFields({
  strict,
  defaults = {},
  errors,
  countries,
  onDobChange,
  idPrefix = "",
  currentYear,
}: {
  strict: boolean;
  defaults?: StudentDefaults;
  errors: Errors;
  countries: string[];
  onDobChange?: (iso: string) => void;
  idPrefix?: string;
  currentYear: number;
}) {
  const p = idPrefix;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id={`${p}first_name`} label="First name" required error={errors.first_name}>
        <Input
          id={`${p}first_name`}
          name="first_name"
          autoComplete="given-name"
          defaultValue={defaults.first_name}
          required
          maxLength={60}
          invalid={Boolean(errors.first_name)}
          {...describedBy(`${p}first_name`, errors.first_name)}
        />
      </Field>
      <Field id={`${p}last_name`} label="Last name" required error={errors.last_name}>
        <Input
          id={`${p}last_name`}
          name="last_name"
          autoComplete="family-name"
          defaultValue={defaults.last_name}
          required
          maxLength={60}
          invalid={Boolean(errors.last_name)}
          {...describedBy(`${p}last_name`, errors.last_name)}
        />
      </Field>
      <div className="sm:col-span-2">
        <DateOfBirthField
          idPrefix={p}
          defaultValue={defaults.date_of_birth}
          error={errors.date_of_birth}
          required={strict}
          onChange={onDobChange}
          currentYear={currentYear}
        />
      </div>
      <ChoiceGroup
        name="gender"
        legend="Gender"
        type="radio"
        options={options(GENDERS)}
        defaultValue={defaults.gender ?? undefined}
        error={errors.gender}
        required={strict}
      />
      <Field id={`${p}country_of_origin`} label="Country of origin" required={strict} error={errors.country_of_origin}>
        <Select
          id={`${p}country_of_origin`}
          name="country_of_origin"
          defaultValue={defaults.country_of_origin ?? ""}
          required={strict}
          invalid={Boolean(errors.country_of_origin)}
          {...describedBy(`${p}country_of_origin`, errors.country_of_origin)}
        >
          <option value="">Choose a country</option>
          {defaults.country_of_origin && !countries.includes(defaults.country_of_origin) ? (
            <option value={defaults.country_of_origin}>{defaults.country_of_origin}</option>
          ) : null}
          {countries.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </Field>
      <div className="sm:col-span-2">
        <ChoiceGroup
          name="languages"
          legend="Languages spoken"
          type="checkbox"
          columns={3}
          options={LANGUAGES.map((l) => ({ value: l, label: l }))}
          defaultValue={defaults.languages ?? []}
          error={errors.languages}
          required={strict}
        />
      </div>
      <ChoiceGroup
        name="quran_level"
        legend="Current Qur'an reading level"
        type="radio"
        columns={1}
        options={options(QURAN_LEVELS)}
        defaultValue={defaults.quran_level ?? undefined}
        error={errors.quran_level}
        required={strict}
      />
      <Field
        id={`${p}memorized`}
        label="Memorized any part of the Qur'an before?"
        error={errors.memorized}
        hint="For example: Juz 'Amma, or Surah Al-Mulk. Leave empty if none."
      >
        <Textarea
          id={`${p}memorized`}
          name="memorized"
          defaultValue={defaults.memorized ?? ""}
          maxLength={500}
          rows={3}
          invalid={Boolean(errors.memorized)}
          {...describedBy(`${p}memorized`, errors.memorized, true)}
        />
      </Field>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Guardian and contact
// ---------------------------------------------------------------------------
export type ContactDefaults = {
  guardian_name?: string | null;
  email?: string;
  phone_country?: string;
  phone_number?: string;
  address?: string | null;
};

export function ContactFields({
  guardianRequired,
  addressRequired,
  defaults = {},
  errors,
  phoneCountries,
  idPrefix = "",
}: {
  guardianRequired: boolean;
  addressRequired: boolean;
  defaults?: ContactDefaults;
  errors: Errors;
  phoneCountries: { code: string; label: string }[];
  idPrefix?: string;
}) {
  const p = idPrefix;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field
        id={`${p}guardian_name`}
        label="Parent / guardian full name"
        required={guardianRequired}
        error={errors.guardian_name}
        hint="Required when the student is under 18."
        className="sm:col-span-2"
      >
        <Input
          id={`${p}guardian_name`}
          name="guardian_name"
          autoComplete="name"
          defaultValue={defaults.guardian_name ?? ""}
          required={guardianRequired}
          maxLength={120}
          invalid={Boolean(errors.guardian_name)}
          {...describedBy(`${p}guardian_name`, errors.guardian_name, true)}
        />
      </Field>
      <Field
        id={`${p}email`}
        label="Email"
        required
        error={errors.email}
        hint="The confirmation and receipts are sent here. Brothers and sisters may share one email."
        className="sm:col-span-2"
      >
        <Input
          id={`${p}email`}
          name="email"
          type="email"
          autoComplete="email"
          spellCheck={false}
          defaultValue={defaults.email ?? ""}
          required
          maxLength={254}
          invalid={Boolean(errors.email)}
          {...describedBy(`${p}email`, errors.email, true)}
        />
      </Field>
      <div className="sm:col-span-2">
        <PhoneField
          idPrefix={p}
          phoneCountries={phoneCountries}
          defaultCountry={defaults.phone_country}
          defaultNumber={defaults.phone_number}
          error={errors.phone_number}
          required
        />
      </div>
      <Field
        id={`${p}address`}
        label="Address"
        required={addressRequired}
        error={errors.address}
        hint={addressRequired ? "Full address, for school transport." : "City or area is enough unless you need school transport."}
        className="sm:col-span-2"
      >
        <Textarea
          id={`${p}address`}
          name="address"
          autoComplete="street-address"
          defaultValue={defaults.address ?? ""}
          required={addressRequired}
          maxLength={300}
          rows={2}
          invalid={Boolean(errors.address)}
          {...describedBy(`${p}address`, errors.address, true)}
        />
      </Field>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Referral
// ---------------------------------------------------------------------------
export function ReferralFields({
  strict,
  defaults = {},
  errors,
  idPrefix = "",
}: {
  strict: boolean;
  defaults?: { referral?: string | null; referral_other?: string | null };
  errors: Errors;
  idPrefix?: string;
}) {
  const [referral, setReferral] = useState(defaults.referral ?? "");
  const p = idPrefix;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id={`${p}referral`} label="How did you hear about us?" required={strict} error={errors.referral}>
        <Select
          id={`${p}referral`}
          name="referral"
          value={referral}
          onChange={(e) => setReferral(e.target.value)}
          required={strict}
          invalid={Boolean(errors.referral)}
          {...describedBy(`${p}referral`, errors.referral)}
        >
          <option value="">Choose one</option>
          {options(REFERRALS).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Field>
      {referral === "other" ? (
        <Field id={`${p}referral_other`} label="Where did you hear about us?" required error={errors.referral_other}>
          <Input
            id={`${p}referral_other`}
            name="referral_other"
            defaultValue={defaults.referral_other ?? ""}
            required
            maxLength={120}
            invalid={Boolean(errors.referral_other)}
            {...describedBy(`${p}referral_other`, errors.referral_other)}
          />
        </Field>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Course and schedule (one course per form)
// ---------------------------------------------------------------------------
export type CourseDefaults = {
  course_id?: string | null;
  track_id?: string | null;
  classes_per_week?: number | null;
  preferred_days?: string[];
  time_from?: string | null;
  time_to?: string | null;
  teacher_pref?: string | null;
};

export function CourseFields({
  courses,
  strict,
  defaults = {},
  errors,
  onCourseChange,
  lockCourse,
  idPrefix = "",
}: {
  courses: CourseOption[];
  strict: boolean;
  defaults?: CourseDefaults;
  errors: Errors;
  onCourseChange?: (courseId: string) => void;
  /** Editing an existing enrollment: the course cannot change. */
  lockCourse?: boolean;
  idPrefix?: string;
}) {
  const p = idPrefix;
  const [courseId, setCourseId] = useState(defaults.course_id ?? "");
  const [trackId, setTrackId] = useState(defaults.track_id ?? "");
  const [classes, setClasses] = useState(defaults.classes_per_week ? String(defaults.classes_per_week) : "");
  const [days, setDays] = useState<string[]>(defaults.preferred_days ?? []);

  const course = courses.find((c) => c.id === courseId);
  const track = course?.tracks.find((t) => t.id === trackId);
  const min = track?.min_classes_per_week ?? 1;
  const count = Number(classes) || 0;

  const chooseCourse = (id: string) => {
    setCourseId(id);
    const next = courses.find((c) => c.id === id);
    setTrackId(next?.tracks.length === 1 ? next.tracks[0].id : "");
    onCourseChange?.(id);
  };

  const chooseTrack = (id: string) => {
    setTrackId(id);
    const t = course?.tracks.find((x) => x.id === id);
    if (t?.min_classes_per_week && count < t.min_classes_per_week) {
      setClasses(String(t.min_classes_per_week));
    }
  };

  const chooseClasses = (value: string) => {
    setClasses(value);
    const n = Number(value) || 0;
    setDays((d) => (d.length > n ? d.slice(0, n) : d));
  };

  const toggleDay = (day: string, checked: boolean) => {
    setDays((d) => (checked ? [...d, day] : d.filter((x) => x !== day)));
  };

  const daysHint =
    count > 0
      ? `Choose ${count} day${count === 1 ? "" : "s"} (${days.length} of ${count} chosen).`
      : "Choose the number of classes a week first.";

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id={`${p}course_id`} label="Course" required error={errors.course_id} className="sm:col-span-2">
        {lockCourse ? (
          <>
            <input type="hidden" name="course_id" value={courseId} />
            <p className="flex h-10 items-center rounded-sm border border-gray-200 bg-gray-50 px-3 text-body text-gray-700 md:h-9">
              {course?.name ?? "Needs course"}
            </p>
          </>
        ) : (
          <Select
            id={`${p}course_id`}
            name="course_id"
            value={courseId}
            onChange={(e) => chooseCourse(e.target.value)}
            required
            invalid={Boolean(errors.course_id)}
            {...describedBy(`${p}course_id`, errors.course_id)}
          >
            <option value="">Choose a course</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
      </Field>

      {course && course.tracks.length > 0 ? (
        <div className="sm:col-span-2">
          <ChoiceGroup
            name="track_id"
            legend={`${course.name} track`}
            type="radio"
            columns={course.tracks.length > 2 ? 4 : 2}
            options={course.tracks.map((t) => ({
              value: t.id,
              label: t.min_classes_per_week ? `${t.name} (at least ${t.min_classes_per_week} a week)` : t.name,
            }))}
            value={trackId}
            onChange={(v) => chooseTrack(v)}
            error={errors.track_id}
            required
          />
        </div>
      ) : (
        <input type="hidden" name="track_id" value="" />
      )}

      <Field
        id={`${p}classes_per_week`}
        label="Classes per week"
        required
        error={errors.classes_per_week}
        hint={track?.min_classes_per_week ? `${track.name} needs at least ${track.min_classes_per_week} classes a week.` : undefined}
      >
        <Select
          id={`${p}classes_per_week`}
          name="classes_per_week"
          value={classes}
          onChange={(e) => chooseClasses(e.target.value)}
          required
          invalid={Boolean(errors.classes_per_week)}
          {...describedBy(`${p}classes_per_week`, errors.classes_per_week, Boolean(track?.min_classes_per_week))}
        >
          <option value="">Choose</option>
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <option key={n} value={String(n)} disabled={n < min}>
              {n} {n === 1 ? "class" : "classes"}
            </option>
          ))}
        </Select>
      </Field>

      <ChoiceGroup
        name="teacher_pref"
        legend="Teacher preference"
        type="radio"
        columns={1}
        options={options(TEACHER_PREFS)}
        defaultValue={defaults.teacher_pref ?? (strict ? undefined : "none")}
        error={errors.teacher_pref}
        required={strict}
      />

      <div className="sm:col-span-2">
        <ChoiceGroup
          name="preferred_days"
          legend="Preferred days"
          type="checkbox"
          columns={4}
          options={WEEKDAYS.map((d) => ({ value: d.value, label: d.label }))}
          value={days}
          onChange={toggleDay}
          isDisabled={(v) => count === 0 || (!days.includes(v) && days.length >= count)}
          error={errors.preferred_days}
          hint={daysHint}
          required={strict}
        />
      </div>

      <Field id={`${p}time_from`} label="Preferred start time" error={errors.time_from} hint="Optional. Korea time.">
        <Input
          id={`${p}time_from`}
          name="time_from"
          type="time"
          step={900}
          defaultValue={defaults.time_from?.slice(0, 5) ?? ""}
          invalid={Boolean(errors.time_from)}
          {...describedBy(`${p}time_from`, errors.time_from, true)}
        />
      </Field>
      <Field id={`${p}time_to`} label="Preferred end time" error={errors.time_to}>
        <Input
          id={`${p}time_to`}
          name="time_to"
          type="time"
          step={900}
          defaultValue={defaults.time_to?.slice(0, 5) ?? ""}
          invalid={Boolean(errors.time_to)}
          {...describedBy(`${p}time_to`, errors.time_to)}
        />
      </Field>
    </div>
  );
}

/** Yes / No radio pair. */
export function YesNo({
  name,
  legend,
  value,
  defaultValue,
  onChange,
  error,
  hint,
  required,
}: {
  name: string;
  legend: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: "yes" | "no") => void;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
}) {
  return (
    <ChoiceGroup
      name={name}
      legend={legend}
      type="radio"
      options={[
        { value: "yes", label: "Yes" },
        { value: "no", label: "No" },
      ]}
      value={value}
      defaultValue={defaultValue}
      onChange={onChange ? (v) => onChange(v as "yes" | "no") : undefined}
      error={error}
      hint={hint}
      required={required}
    />
  );
}
