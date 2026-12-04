import { Mail, MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { seoulToday } from "@/lib/age";
import { countryNames } from "@/lib/countries";
import { GENDERS, QURAN_LEVELS, REFERRALS } from "@/lib/enrollment";
import { formatDate } from "@/lib/format";
import { formatPhone, phoneCountries, splitPhone, whatsappDigits } from "@/lib/phone";
import { toAdmissionFee, toTransport } from "@/lib/settings";
import type { StudentProfile } from "@/lib/student-profile";
import { createClient } from "@/lib/supabase/server";
import { AdmissionKit, EditDetailsButton, ExistingStudentToggle, TransportEditor } from "./overview-parts";
import { ProfileShell } from "./profile-shell";

export const metadata: Metadata = { title: "Student · Students" };

export default function StudentOverviewPage({ params, searchParams }: PageProps<"/students/[id]">) {
  return (
    <ProfileShell params={params} searchParams={searchParams} tab="overview">
      {({ profile }) => <Overview profile={profile} />}
    </ProfileShell>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[9.5rem_minmax(0,1fr)] gap-3 py-2 sm:grid-cols-[11rem_minmax(0,1fr)]">
      <dt className="text-small text-gray-500">{label}</dt>
      <dd className="text-body text-gray-900">{children}</dd>
    </div>
  );
}

const none = <span className="text-gray-400">—</span>;

async function Overview({ profile }: { profile: StudentProfile }) {
  const { student: s } = profile;
  const supabase = await createClient();
  const { data: settings } = await supabase.from("settings").select("key, value").in("key", ["transport", "admission_fee"]);
  const byKey = new Map((settings ?? []).map((r) => [r.key, r.value]));
  const transport = toTransport(byKey.get("transport"));
  const admission = toAdmissionFee(byKey.get("admission_fee"));
  const phone = splitPhone(s.phone);
  const wa = whatsappDigits(s.phone);

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex flex-col gap-5">
        <Card>
          <CardHeader
            title="Student details"
            actions={
              <EditDetailsButton
                studentId={s.id}
                student={{
                  first_name: s.first_name,
                  last_name: s.last_name,
                  date_of_birth: s.date_of_birth,
                  gender: s.gender,
                  country_of_origin: s.country_of_origin,
                  languages: s.languages,
                  quran_level: s.quran_level,
                  memorized: s.memorized,
                }}
                contact={{
                  guardian_name: s.guardian_name,
                  email: s.email,
                  phone_country: phone.country,
                  phone_number: phone.number,
                  address: s.address,
                }}
                referral={{ referral: s.referral, referral_other: s.referral_other }}
                countries={countryNames()}
                phoneCountries={phoneCountries()}
                currentYear={seoulToday().y}
              />
            }
          />
          <CardBody className="py-2 md:py-3">
            <dl className="divide-y divide-gray-100">
              <Row label="Date of birth">{s.date_of_birth ? formatDate(`${s.date_of_birth}T12:00:00Z`) : none}</Row>
              <Row label="Gender">{s.gender ? GENDERS[s.gender] : none}</Row>
              <Row label="Country of origin">{s.country_of_origin ?? none}</Row>
              <Row label="Languages">{s.languages.length ? s.languages.join(", ") : none}</Row>
              <Row label="Qur'an level">{s.quran_level ? QURAN_LEVELS[s.quran_level] : none}</Row>
              <Row label="Memorized">{s.memorized ?? none}</Row>
              <Row label="Referral">
                {s.referral ? (s.referral === "other" && s.referral_other ? `Other: ${s.referral_other}` : REFERRALS[s.referral]) : none}
              </Row>
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Guardian and contact" />
          <CardBody className="py-2 md:py-3">
            <dl className="divide-y divide-gray-100">
              <Row label="Parent / guardian">{s.guardian_name ?? none}</Row>
              <Row label="Email">
                <a href={`mailto:${s.email}`} className="inline-flex items-center gap-1.5 break-all text-primary-700 hover:underline">
                  <Mail aria-hidden="true" className="size-4 shrink-0" />
                  {s.email}
                </a>
              </Row>
              <Row label="Phone / WhatsApp">
                <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <a href={`tel:${s.phone}`} className="inline-flex items-center gap-1.5 text-primary-700 tabular hover:underline">
                    <Phone aria-hidden="true" className="size-4" />
                    {formatPhone(s.phone)}
                  </a>
                  {wa ? (
                    <a
                      href={`https://wa.me/${wa}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-primary-700 hover:underline"
                    >
                      <MessageCircle aria-hidden="true" className="size-4" />
                      WhatsApp
                    </a>
                  ) : null}
                </span>
              </Row>
              <Row label="Address">{s.address ? <span className="whitespace-pre-line">{s.address}</span> : none}</Row>
            </dl>
          </CardBody>
        </Card>
      </div>

      <div className="flex flex-col gap-5">
        <Card>
          <CardHeader
            title="Enrollment"
            actions={<ExistingStudentToggle studentId={s.id} existing={s.existing_student} admissionDue={s.admission_fee_due} />}
          />
          <CardBody className="py-2 md:py-3">
            <dl className="divide-y divide-gray-100">
              <Row label="Student type">
                {s.existing_student ? <Badge tone="primary">Existing student</Badge> : <Badge>New student</Badge>}
              </Row>
              <Row label="Admission fee">
                {s.admission_fee_due ? (
                  <span>
                    Due on the first bill
                    <span className="block text-small text-gray-500">Billing starts in Phase 3.</span>
                  </span>
                ) : (
                  <span className="text-gray-600">Not charged</span>
                )}
              </Row>
              {s.status === "pending_review" && s.review_reason ? <Row label="Review reason">{s.review_reason}</Row> : null}
              <Row label="Registered">{formatDate(s.registered_at)}</Row>
              {s.reenrolled_at ? <Row label="Re-enrolled">{formatDate(s.reenrolled_at)}</Row> : null}
              {s.left_on ? <Row label="Left on">{formatDate(`${s.left_on}T12:00:00Z`)}</Row> : null}
              {s.archived_at ? <Row label="Archived">{formatDate(s.archived_at)}</Row> : null}
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Admission kit"
            description={admission.includes.length ? `Included with the admission fee: ${admission.includes.join(", ").toLowerCase()}.` : undefined}
          />
          <CardBody>
            <AdmissionKit
              studentId={s.id}
              booksGivenOn={s.books_given_on}
              bagGivenOn={s.bag_given_on}
              includes={admission.includes}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Transport"
            actions={
              <TransportEditor
                studentId={s.id}
                conditions={transport.free_conditions}
                value={{
                  uses: s.uses_transport,
                  pickup_note: s.pickup_note ?? "",
                  free: s.free_transport,
                  condition: s.free_transport_condition ?? "",
                  note: s.free_transport_note ?? "",
                }}
              />
            }
          />
          <CardBody className="py-2 md:py-3">
            <dl className="divide-y divide-gray-100">
              <Row label="Asked on the form">{s.needs_transport ? "Needs transport" : "No"}</Row>
              <Row label="Uses transport">
                {s.uses_transport ? (
                  s.free_transport ? (
                    <span className="flex flex-col gap-0.5">
                      <span>
                        <Badge tone="success">Free</Badge>
                        <span className="ml-2">{s.free_transport_condition}</span>
                      </span>
                      {s.free_transport_note ? <span className="text-small text-gray-600">{s.free_transport_note}</span> : null}
                      {s.free_transport_at ? (
                        <span className="text-small text-gray-500">Approved {formatDate(s.free_transport_at)}</span>
                      ) : null}
                    </span>
                  ) : (
                    <span>
                      <Badge tone="info">Paid</Badge>
                      <span className="ml-2 text-small text-gray-500">
                        {transport.monthly_fee > 0 ? "Billed monthly" : "Fee is ₩0 for now"}
                      </span>
                    </span>
                  )
                ) : (
                  "No"
                )}
              </Row>
              {s.uses_transport && s.pickup_note ? <Row label="Pick-up note">{s.pickup_note}</Row> : null}
            </dl>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
