import {
  BookOpen,
  CircleAlert,
  ExternalLink,
  Globe,
  GraduationCap,
  HandHeart,
  HeartHandshake,
  Languages,
  type LucideIcon,
  Mail,
  MapPin,
  MoonStar,
  Phone,
  TriangleAlert,
} from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Logo } from "@/components/brand/logo";
import { BrandPicture } from "@/components/brand/picture";
import { publicFonts } from "@/components/brand/public-fonts";
import { KICA_LOGO_ALT, KICA_LOGO_WHITE, MOSQUE_PHOTO } from "@/lib/brand";
import { loadPublicFormData } from "@/lib/courses";
import { countryNames } from "@/lib/countries";
import { publicEnv } from "@/lib/env";
import { formatWon } from "@/lib/format";
import { phoneCountries } from "@/lib/phone";
import { EnrollForm } from "./enroll-form";

export const metadata: Metadata = {
  title: "Enroll a student",
  description: "Enrollment form for Darul-Arqam Islamic School & Culture Center, Yangju.",
  robots: { index: true, follow: false },
  openGraph: {
    title: "Enroll a student · Darul-Arqam Islamic School & Culture Center",
    description: "Qur'an, Islamic Studies, Language and Character classes in Yangju. Apply online in a few minutes.",
    type: "website",
  },
};

/** Rendered per request (from cached data) instead of at build time; see connection() below. */
export const instant = false;

/** Course icons by course code; a course added later gets the cap. */
const COURSE_ICONS: Record<string, LucideIcon> = {
  QUR: BookOpen,
  ISL: MoonStar,
  LNG: Languages,
  CHR: HeartHandshake,
};

/** Settings accept "www.example.com"; links need the scheme. */
const absolute = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);

export default async function EnrollPage() {
  // Wait for a visitor: the data needs the server key, so a build never reads the
  // database. loadPublicFormData stays cached for hours at runtime.
  await connection();
  const data = await loadPublicFormData();
  const org = data.organization;
  const siteKey = publicEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const phoneHref = `tel:${org.phone.replace(/[^\d+]/g, "")}`;
  const includes = data.admission.includes.join(" and ").toLowerCase() || "books and a school bag";

  return (
    <div className={`${publicFonts} flex min-h-dvh flex-col`}>
      {/* Hero: the mosque photo (no people) in grayscale under navy, so white text stays ≥ 4.5:1 (DESIGN.md §14). */}
      <header data-surface="dark" className="relative isolate overflow-hidden border-b-[3px] border-gold-400 bg-primary-900 text-white">
        <BrandPicture source={MOSQUE_PHOTO} alt="" fill sizes="100vw" preload className="-z-20 object-cover grayscale" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-primary-900 via-primary-900/85 to-primary-900/75" />
        <div className="mx-auto max-w-6xl px-4 md:px-6">
          <div className="flex items-center justify-between gap-4 py-4">
            <div className="flex min-w-0 items-center gap-3">
              <Logo size={48} preload className="ring-1 ring-white/20" />
              <div className="min-w-0">
                <p className="truncate text-h3">{org.name}</p>
                <p className="truncate text-small text-sidebar-text">
                  {org.name_arabic ? (
                    <span lang="ar" dir="rtl" className="mr-1.5">
                      {org.name_arabic}
                    </span>
                  ) : null}
                  {org.parent_organization}
                </p>
              </div>
            </div>
            <a
              href={phoneHref}
              className="hidden h-9 shrink-0 items-center gap-2 rounded-sm px-3 text-body hover:bg-white/10 sm:inline-flex"
            >
              <Phone aria-hidden="true" className="size-4" />
              {org.phone}
            </a>
          </div>
          <div className="flex flex-col gap-6 pt-6 pb-10 md:flex-row md:items-end md:justify-between md:pt-10 md:pb-14">
            <div className="max-w-2xl">
              <h1 className="font-display text-hero text-balance">Enroll a student</h1>
              <p className="mt-3 text-h3 font-normal whitespace-pre-line text-pretty text-sidebar-text">{data.form.intro}</p>
            </div>
            <div className="flex shrink-0 items-center gap-3 text-small text-sidebar-text">
              <span>A project of</span>
              <BrandPicture source={KICA_LOGO_WHITE} alt={KICA_LOGO_ALT} displayWidth={140} className="h-auto w-[140px]" />
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 md:px-6 md:py-10">
        <section aria-labelledby="courses-heading">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="courses-heading" className="text-h2 text-gray-900">
              Courses
            </h2>
            <p className="text-small text-gray-600">Monthly tuition for each course</p>
          </div>
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {data.courses.map((c) => {
              const Icon = COURSE_ICONS[c.code] ?? GraduationCap;
              return (
                <li key={c.id} className="flex flex-col gap-3 rounded-md border border-gray-200 bg-white p-4 shadow-sm">
                  <span className="inline-flex size-9 items-center justify-center rounded-sm bg-primary-50 text-primary-600">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-h3 text-gray-900">{c.name}</h3>
                    <p className="mt-0.5 text-small text-gray-600">{c.tracks.map((t) => t.name).join(" · ")}</p>
                  </div>
                  <p className="border-t border-gray-200 pt-3 text-body text-gray-900 tabular">
                    <span className="font-semibold">{formatWon(c.fee_this_month)}</span>
                    <span className="text-gray-600"> a month</span>
                  </p>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-small text-gray-600">
            Each new course enrollment has an admission fee of {formatWon(data.admission.fee_this_month)}, which includes
            free {includes}.
          </p>
        </section>

        <div className={data.form.scholarship_callout ? "grid gap-3 md:grid-cols-2" : "grid"}>
          <p className="flex items-start gap-2.5 self-start rounded-md border border-warning-text/20 bg-warning-bg px-4 py-3 text-body text-warning-text">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              <span className="font-semibold">Important:</span> submit a separate form for each student, and one form for
              each course.
            </span>
          </p>
          {data.form.scholarship_callout ? (
            <section aria-labelledby="scholarship-heading" className="rounded-md border border-gray-200 bg-white px-4 py-3 shadow-sm">
              <h2 id="scholarship-heading" className="flex items-center gap-2 text-h3 text-gray-900">
                <HandHeart aria-hidden="true" className="size-5 text-primary-600" />
                Scholarship support
              </h2>
              <p className="mt-1 text-body whitespace-pre-line text-pretty text-gray-700">{data.form.scholarship_callout}</p>
              <p className="mt-1.5 text-small text-gray-600">
                Call <a href={phoneHref} className="font-medium text-primary-700 underline-offset-2 hover:underline">{org.phone}</a>
                {org.email ? (
                  <>
                    {" "}
                    or email{" "}
                    <a href={`mailto:${org.email}`} className="font-medium text-primary-700 underline-offset-2 hover:underline">
                      {org.email}
                    </a>
                  </>
                ) : null}
                .
              </p>
            </section>
          ) : null}
        </div>

        <section aria-label="Enrollment form">
          {!data.form.open ? (
            <Notice title="Enrollment is closed at the moment">
              Please call {org.phone} to ask about the next intake.
            </Notice>
          ) : !siteKey ? (
            <Notice title="Online enrollment is not available right now">
              Please call {org.phone} to enroll a student.
            </Notice>
          ) : (
            <EnrollForm
              courses={data.courses}
              admissionFee={data.admission.fee_this_month}
              admissionIncludes={data.admission.includes}
              countries={countryNames()}
              phoneCountries={phoneCountries()}
              siteKey={siteKey}
              currentYear={data.currentYear}
              successMessage={data.form.success_message}
              schoolPhone={org.phone}
            />
          )}
        </section>
      </main>

      <footer data-surface="dark" className="bg-primary-900 text-sidebar-text">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:px-6">
          <div className="flex items-start gap-3">
            <Logo size={48} className="ring-1 ring-white/20" />
            <div className="min-w-0">
              <p className="text-h3 text-white">{org.name}</p>
              {org.parent_organization ? <p className="mt-0.5 text-small">{org.parent_organization}</p> : null}
            </div>
          </div>
          <ul className="flex flex-col gap-2.5 text-body">
            <li className="flex items-start gap-2.5">
              <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>
                <span lang="ko">{org.address}</span>
                {org.address_english ? <span className="block">{org.address_english}</span> : null}
              </span>
            </li>
            <FooterLink icon={Phone} href={phoneHref}>
              {org.phone}
            </FooterLink>
            {org.email ? (
              <FooterLink icon={Mail} href={`mailto:${org.email}`}>
                {org.email}
              </FooterLink>
            ) : null}
            {org.facebook ? (
              <FooterLink icon={ExternalLink} href={absolute(org.facebook)} external>
                Facebook
              </FooterLink>
            ) : null}
            {org.website ? (
              <FooterLink icon={Globe} href={absolute(org.website)} external>
                {org.website.replace(/^https?:\/\//i, "").replace(/\/$/, "")}
              </FooterLink>
            ) : null}
          </ul>
        </div>
      </footer>
    </div>
  );
}

function FooterLink({
  icon: Icon,
  href,
  external,
  children,
}: {
  icon: LucideIcon;
  href: string;
  external?: boolean;
  children: React.ReactNode;
}) {
  return (
    <li>
      <a
        href={href}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        className="inline-flex min-h-6 items-start gap-2.5 wrap-anywhere text-white underline-offset-2 hover:underline"
      >
        <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-sidebar-text" />
        {children}
        {external ? <span className="sr-only"> (opens in a new tab)</span> : null}
      </a>
    </li>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-md border border-gray-200 bg-white px-4 py-8 shadow-sm md:px-6">
      <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-gray-500" />
      <div>
        <h2 className="text-h3 text-gray-900">{title}</h2>
        <p className="mt-1 text-body text-gray-700">{children}</p>
      </div>
    </div>
  );
}
