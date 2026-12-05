"use client";

import { CircleAlert, CircleCheck, Info, TicketPercent } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import {
  ContactFields,
  CourseFields,
  ReferralFields,
  StudentDetailsFields,
  YesNo,
} from "@/components/students/fields";
import { Button } from "@/components/ui/button";
import { describedBy, Field, Input } from "@/components/ui/field";
import { ageOn } from "@/lib/age";
import { cn } from "@/lib/cn";
import type { CourseOption } from "@/lib/enrollment";
import { formatWon } from "@/lib/format";
import { checkCoupon, type Quote, type Receipt, type SubmitResult, submitEnrollment } from "./actions";
import { Turnstile } from "./turnstile";

type Props = {
  courses: (CourseOption & { fee_this_month: number })[];
  admissionFee: number;
  admissionIncludes: string[];
  countries: string[];
  phoneCountries: { code: string; label: string }[];
  siteKey: string;
  currentYear: number;
  successMessage: string;
  schoolPhone: string;
};

/** The public enrollment form, remounted with a fresh state for each new student. */
export function EnrollForm(props: Props) {
  const [round, setRound] = useState(0);
  return <EnrollRound key={round} {...props} onAnother={() => setRound((r) => r + 1)} />;
}

function EnrollRound({
  courses,
  admissionFee,
  admissionIncludes,
  countries,
  phoneCountries,
  siteKey,
  currentYear,
  successMessage,
  schoolPhone,
  onAnother,
}: Props & { onAnother: () => void }) {
  const [state, dispatch, pending] = useActionState<SubmitResult | null, FormData>(submitEnrollment, null);
  const formRef = useRef<HTMLFormElement>(null);
  const submitId = useRef<string | null>(null);

  const [dob, setDob] = useState("");
  const [existing, setExisting] = useState<"" | "yes" | "no">("");
  const [needsTransport, setNeedsTransport] = useState<"" | "yes" | "no">("");
  const [courseId, setCourseId] = useState("");

  const [couponText, setCouponText] = useState("");
  const [applied, setApplied] = useState<Quote | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponNote, setCouponNote] = useState<string | null>(null);
  const [checking, startChecking] = useTransition();

  const [token, setToken] = useState<string | null>(null);
  const [, startSubmit] = useTransition();

  const errors = state && !state.ok ? (state.fieldErrors ?? {}) : {};
  const age = dob ? ageOn(dob) : null;
  const minor = age !== null && age < 18;

  useEffect(() => {
    if (!state || state.ok) return;
    const firstInvalid = formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']");
    const target =
      firstInvalid?.tagName === "FIELDSET" ? firstInvalid.querySelector<HTMLElement>("input,select,textarea") : firstInvalid;
    target?.focus();
  }, [state]);

  if (state?.ok) {
    return <Success receipt={state.data} message={successMessage} phone={schoolPhone} onAnother={onAnother} />;
  }

  const course = courses.find((c) => c.id === courseId);
  const standard = course?.fee_this_month ?? 0;
  const discount = applied?.discount ?? 0;
  const monthly = standard - discount;
  // An estimate: the server decides (no fee when a current student re-sends the same course).
  const admission = admissionFee;
  const zakat = applied?.coupon?.fund === "zakat";

  const onCourseChange = (id: string) => {
    setCourseId(id);
    if (applied) {
      setApplied(null);
      setCouponNote("The course changed. Apply the coupon again.");
    }
  };

  const applyCoupon = () => {
    setCouponError(null);
    setCouponNote(null);
    if (!courseId) {
      setCouponError("Choose a course first.");
      return;
    }
    if (!couponText.trim()) {
      setCouponError("Enter the coupon code.");
      return;
    }
    startChecking(async () => {
      const result = await checkCoupon(courseId, couponText.trim().toUpperCase());
      if (result.ok) setApplied(result.data);
      else setCouponError(result.error);
    });
  };

  const removeCoupon = () => {
    setApplied(null);
    setCouponText("");
    setCouponError(null);
    setCouponNote(null);
  };

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    submitId.current ??= crypto.randomUUID();
    const formData = new FormData(event.currentTarget);
    formData.set("submit_id", submitId.current);
    startSubmit(() => dispatch(formData));
  };

  const generalError = state && !state.ok ? state.error : null;

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      noValidate
      aria-describedby="form-note"
      className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6"
    >
      <p id="form-note" className="sr-only">
        Fields marked with an asterisk are required.
      </p>

      {/* Honeypot: hidden from people and assistive tech; bots fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Leave this empty
          <input type="text" name="homepage_url" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      <div className={CARD}>
        <FormSection number={1} title="Student">
          <StudentDetailsFields
            strict
            errors={errors}
            countries={countries}
            onDobChange={setDob}
            currentYear={currentYear}
          />
          <div className="mt-4">
            <YesNo
              name="existing_student"
              legend="Are you already a Darul-Arqam student?"
              value={existing}
              onChange={setExisting}
              error={errors.existing_student}
              required
            />
          </div>
        </FormSection>

        <FormSection number={2} title="Guardian & contact">
          <ContactFields
            guardianRequired={minor}
            addressRequired={needsTransport === "yes"}
            errors={errors}
            phoneCountries={phoneCountries}
          />
        </FormSection>

        <FormSection number={3} title="Course & schedule">
          <CourseFields courses={courses} strict errors={errors} onCourseChange={onCourseChange} />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <YesNo
              name="needs_transport"
              legend="Do you need school transport?"
              value={needsTransport}
              onChange={setNeedsTransport}
              error={errors.needs_transport}
              hint="Transport is free under special conditions. Our team will contact you."
              required
            />
          </div>
          <div className="mt-4">
            <ReferralFields strict errors={errors} />
          </div>
        </FormSection>
      </div>

      <div className={cn(CARD, "lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1")}>
        <FormSection number={4} title="Fees">
          <div className="flex flex-col gap-4">
            <dl className="divide-y divide-gray-200 rounded-md border border-gray-200 bg-gray-50 text-body">
              <SummaryRow label={course ? `Monthly tuition · ${course.name}` : "Monthly tuition"}>
                {course ? (
                  discount > 0 ? (
                    <span className="flex flex-wrap items-baseline justify-end gap-x-2">
                      <s className="text-gray-500">{formatWon(standard)}</s>
                      <span className="font-semibold text-gray-900">{formatWon(monthly)}</span>
                    </span>
                  ) : (
                    <span className="font-semibold text-gray-900">{formatWon(standard)}</span>
                  )
                ) : (
                  <span className="text-gray-500">Choose a course</span>
                )}
              </SummaryRow>
              <SummaryRow
                label="Admission fee"
                detail={`For each new course enrollment. Includes free ${admissionIncludes.join(" and ").toLowerCase() || "books and a school bag"}. Not charged when a current student re-sends the same course.`}
              >
                <span className="font-semibold text-gray-900">{formatWon(admissionFee)}</span>
              </SummaryRow>
              <SummaryRow label="School transport" detail="Free under special conditions; otherwise a monthly fee the school will confirm.">
                <span className="text-gray-600">—</span>
              </SummaryRow>
              <SummaryRow label="First payment" strong>
                <span className="font-semibold text-primary-700">{course ? formatWon(admission + monthly) : "—"}</span>
              </SummaryRow>
            </dl>
            <p className="flex items-start gap-2 text-small text-gray-600">
              <Info aria-hidden="true" className="mt-px size-4 shrink-0 text-gray-500" />
              Nothing is paid online. The school confirms the final amount and tells you how to pay.
            </p>

            <div className="rounded-md border border-gray-200 p-4">
              <input type="hidden" name="coupon_code" value={applied?.coupon?.code ?? ""} />
              {applied?.coupon ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="flex items-start gap-2 text-body text-success-text">
                    <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    <span>
                      Coupon <span className="font-medium">{applied.coupon.code}</span> applied:{" "}
                      {applied.coupon.kind === "percent" ? `${applied.coupon.value}% off` : `${formatWon(applied.coupon.value)} off`} the
                      monthly tuition.
                    </span>
                  </p>
                  <Button variant="secondary" size="sm" onClick={removeCoupon}>
                    Remove
                  </Button>
                </div>
              ) : (
                <Field
                  id="coupon_text"
                  label="Have a scholarship coupon code?"
                  error={couponError ?? errors.coupon_code}
                  hint={couponNote ?? "Optional. Enter the code exactly as you received it."}
                >
                  <div className="flex gap-2">
                    <Input
                      id="coupon_text"
                      value={couponText}
                      onChange={(e) => setCouponText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          applyCoupon();
                        }
                      }}
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      maxLength={40}
                      placeholder="e.g. QUR-270115-X7K2-80"
                      invalid={Boolean(couponError ?? errors.coupon_code)}
                      {...describedBy("coupon_text", couponError ?? errors.coupon_code, true)}
                    />
                    <Button
                      variant="secondary"
                      onClick={applyCoupon}
                      pending={checking}
                      icon={<TicketPercent aria-hidden="true" className="size-4" />}
                    >
                      Apply
                    </Button>
                  </div>
                </Field>
              )}
              {zakat ? (
                <div className="mt-4 border-t border-gray-200 pt-4">
                  <label className="flex cursor-pointer items-start gap-2.5 text-body text-gray-800">
                    <input
                      type="checkbox"
                      name="zakat_declared"
                      value="yes"
                      required
                      className="mt-0.5 size-4 shrink-0"
                      aria-invalid={errors.zakat_declared ? true : undefined}
                      aria-describedby="zakat-error"
                    />
                    <span>
                      I confirm that this family is eligible to receive Zakat, and I understand the tuition will be covered
                      from the school&apos;s Zakat fund. <span className="text-danger-text">*</span>
                    </span>
                  </label>
                  <p id="zakat-error" aria-live="polite" className={cn("mt-1 text-small text-danger-text", !errors.zakat_declared && "sr-only")}>
                    {errors.zakat_declared ?? ""}
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        </FormSection>
      </div>

      <div className={cn(CARD, "flex flex-col gap-3 px-4 py-5 md:px-6 lg:col-start-1")}>
        <Turnstile siteKey={siteKey} onToken={setToken} resetSignal={state && !state.ok && state.resetCaptcha ? state : null} />
        {generalError ? (
          <p role="alert" className="flex items-start gap-2 rounded-sm bg-danger-bg px-3 py-2 text-body text-danger-text">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {generalError}
          </p>
        ) : null}
        <Button type="submit" pending={pending} disabled={!token} className="w-full sm:w-auto sm:self-start">
          {pending ? "Sending…" : token ? "Send application" : "Checking the form…"}
        </Button>
        <p className="text-small text-gray-500">
          Please submit a separate form for each student. Your details are used only by the school to handle this
          application.
        </p>
      </div>
    </form>
  );
}

const CARD = "rounded-md border border-gray-200 bg-white shadow-sm";

function FormSection({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  const id = `section-${number}`;
  return (
    <section aria-labelledby={id} className="border-t border-gray-200 px-4 py-5 first-of-type:border-t-0 md:px-6 md:py-6">
      <h2 id={id} className="mb-4 flex items-center gap-2.5 text-h3 text-gray-900">
        <span
          aria-hidden="true"
          className="inline-flex size-6 items-center justify-center rounded-full bg-primary-100 text-caption text-primary-700 tabular"
        >
          {number}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function SummaryRow({
  label,
  detail,
  strong,
  children,
}: {
  label: string;
  detail?: string;
  strong?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3">
      <dt className="min-w-0">
        <span className={cn("text-gray-800", strong && "font-semibold text-gray-900")}>{label}</span>
        {detail ? <span className="block text-small text-gray-500">{detail}</span> : null}
      </dt>
      <dd className="shrink-0 text-right tabular">{children}</dd>
    </div>
  );
}

function Success({
  receipt,
  message,
  phone,
  onAnother,
}: {
  receipt: Receipt;
  message: string;
  phone: string;
  onAnother: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    heading.current?.scrollIntoView({ block: "start" });
  }, []);

  const rows: [string, string][] = [
    ["Student", receipt.studentName],
    ["Course", receipt.course],
    ["Classes per week", String(receipt.classesPerWeek)],
    ["Preferred days", receipt.days],
    ["Preferred time", receipt.time],
    ["Teacher preference", receipt.teacherPref],
    ["Monthly tuition", formatWon(receipt.monthlyFee)],
  ];
  if (receipt.admissionFee > 0) {
    rows.push(["Admission fee", formatWon(receipt.admissionFee)]);
    rows.push(["First payment", formatWon(receipt.firstPayment)]);
  }
  if (receipt.transport) rows.push(["School transport", "Requested. Free under special conditions; otherwise the school will confirm the monthly fee"]);

  return (
    <div className={cn(CARD, "flex flex-col gap-5 px-4 py-6 md:px-6 md:py-8")}>
      <div className="flex items-start gap-3">
        <CircleCheck aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-success-text" />
        <div>
          <h2 ref={heading} tabIndex={-1} className="text-h2 text-gray-900 outline-none">
            Application sent
          </h2>
          <p className="mt-1 text-body whitespace-pre-line text-gray-700">{message}</p>
        </div>
      </div>
      <dl className="divide-y divide-gray-200 rounded-md border border-gray-200 text-body">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 px-4 py-2.5">
            <dt className="text-gray-600">{label}</dt>
            <dd className="text-right font-medium text-gray-900 tabular">{value}</dd>
          </div>
        ))}
      </dl>
      {receipt.couponApplied ? (
        <p className="text-small text-gray-600">
          Your scholarship coupon was received. The school will review it and confirm the amount.
        </p>
      ) : null}
      <p className="text-small text-gray-600">
        A confirmation email is on its way. Nothing is paid online. Questions? Call {phone}.
      </p>
      <Button variant="secondary" onClick={onAnother} className="self-start">
        Fill in a form for another student
      </Button>
    </div>
  );
}
