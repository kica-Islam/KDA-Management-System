import { CircleAlert, HandHeart, MapPin, Phone, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { connection } from "next/server";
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
};

/** Rendered per request (from cached data) instead of at build time; see connection() below. */
export const instant = false;

export default async function EnrollPage() {
  // Wait for a visitor: the data needs the server key, so a build never reads the
  // database. loadPublicFormData stays cached for hours at runtime.
  await connection();
  const data = await loadPublicFormData();
  const org = data.organization;
  const siteKey = publicEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const phoneHref = `tel:${org.phone.replace(/[^\d+]/g, "")}`;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Image
              src="/logo.jpeg"
              alt=""
              width={48}
              height={48}
              priority
              className="size-12 shrink-0 rounded-full"
            />
            <div className="min-w-0">
              <p className="truncate text-h3 text-gray-900">{org.name}</p>
              <p className="truncate text-small text-gray-500">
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
            className="hidden h-9 shrink-0 items-center gap-2 rounded-sm px-3 text-body text-gray-700 hover:bg-gray-100 sm:inline-flex"
          >
            <Phone aria-hidden="true" className="size-4" />
            {org.phone}
          </a>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 md:px-6 md:py-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
        <aside className="flex flex-col gap-5 lg:sticky lg:top-6 lg:self-start">
          <div>
            <h1 className="text-display text-balance text-gray-900">Enroll a student</h1>
            <p className="mt-2 text-body text-pretty text-gray-700">{data.form.intro}</p>
          </div>

          <section aria-labelledby="courses-heading" className="rounded-md border border-gray-200 bg-white shadow-sm">
            <h2 id="courses-heading" className="border-b border-gray-200 px-4 py-3 text-h3 text-gray-900">
              Courses
            </h2>
            <ul className="divide-y divide-gray-200">
              {data.courses.map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900">{c.name}</p>
                    <p className="text-small text-gray-600">{c.tracks.map((t) => t.name).join(" · ")}</p>
                  </div>
                  <p className="shrink-0 text-right text-body text-gray-900 tabular">
                    {formatWon(c.fee_this_month)}
                    <span className="block text-small text-gray-500">a month</span>
                  </p>
                </li>
              ))}
            </ul>
            <p className="border-t border-gray-200 px-4 py-3 text-small text-gray-600">
              Each new course enrollment has an admission fee of {formatWon(data.admission.fee_this_month)}, which includes free{" "}
              {data.admission.includes.join(" and ").toLowerCase() || "books and a school bag"}.
            </p>
          </section>

          <p className="flex items-start gap-2.5 rounded-md border border-warning-text/20 bg-warning-bg px-4 py-3 text-body text-warning-text">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              <span className="font-semibold">Important:</span> submit a separate form for each student, and one form for
              each course.
            </span>
          </p>

          {data.form.scholarship_callout ? (
            <section aria-labelledby="scholarship-heading" className="rounded-md border border-gray-200 bg-white px-4 py-4 shadow-sm">
              <h2 id="scholarship-heading" className="flex items-center gap-2 text-h3 text-gray-900">
                <HandHeart aria-hidden="true" className="size-5 text-primary-600" />
                Scholarship support
              </h2>
              <p className="mt-1.5 text-body text-pretty text-gray-700">{data.form.scholarship_callout}</p>
              <p className="mt-2 text-small text-gray-600">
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

          <p className="flex items-start gap-2 text-small text-gray-600">
            <MapPin aria-hidden="true" className="mt-px size-4 shrink-0 text-gray-500" />
            <span>
              <span lang="ko">{org.address}</span>
              {org.address_english ? <span className="block">{org.address_english}</span> : null}
            </span>
          </p>
        </aside>

        <div className="self-start rounded-md border border-gray-200 bg-white shadow-sm">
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
        </div>
      </main>

      <footer className="border-t border-gray-200 bg-white">
        <p className="mx-auto max-w-6xl px-4 py-4 text-small text-gray-500 md:px-6">
          {org.name}
          {org.website ? ` · ${org.website}` : ""}
        </p>
      </footer>
    </div>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 px-4 py-8 md:px-6">
      <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-gray-500" />
      <div>
        <h2 className="text-h3 text-gray-900">{title}</h2>
        <p className="mt-1 text-body text-gray-700">{children}</p>
      </div>
    </div>
  );
}
