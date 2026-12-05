# KDA Management System — Feature Specification

**Version:** 1.4 (all fee rules confirmed)
**Date:** 4 December 2026
**Prepared for:** Darul-Arqam Islamic School & Culture Center (KICA)
**Source material:** the IQU Registration System WordPress plugin (v3.7.22), the school's course flyer, and the owner's project brief.

**Changes in 1.4 (4 Dec 2026):** ₩100,000 is per course (two courses = ₩200,000); the admission fee is charged for every new enrollment — a new student, a second course, or re-enrollment after leaving; transport outside the special conditions has a custom monthly fee set per student. The three assumptions of 1.3 are replaced by these decisions.

**Changes in 1.3 (4 Dec 2026):** real fees set — monthly tuition ₩100,000 per course; one-time admission fee ₩50,000 that includes free books and a school bag; school transport, free under special conditions. Placeholder fees removed. The 1.2 decision "no admission fee" is replaced.

**Changes in 1.2 (owner answers, 4 Dec 2026):** currency ₩; a second-course form adds a new enrollment and the admins are told to close the previous course; no admission fee (replaced in 1.3); no free first month; no sibling discount; a mid-month joiner pays the full month; Gender and Address added to the form; payment method (Cash / Bank deposit / Bank transfer) recorded with every payment to track where money came from; teacher salaries visible to Super Admins only.

**Changes in 1.1 (owner decisions, 4 Dec 2026):** one course per enrollment form; fee per course as a fixed monthly amount; teachers have no login and no access — the Teachers section is an information record only (joining date, salary and details); no Telegram notifications.

---

## How to read this document

The new system rebuilds the features of the IQU Registration plugin with modern technology, for Darul-Arqam. Every feature in this document is marked with one of these labels:

| Label | Meaning |
|---|---|
| **[Plugin]** | Exists in the plugin today. Rebuilt with the same behaviour. |
| **[Adapted]** | Exists in the plugin, but changed to fit Darul-Arqam (manual payments instead of Stripe, Korea instead of the US, and so on). |
| **[New]** | Not in the plugin. Needed because the brief asks for it (teachers, attendance, class routine). |
| **[Dropped]** | Exists in the plugin but does not apply to Darul-Arqam. Listed so nothing is forgotten by accident. |

All owner decisions are listed in **Section 15 — Decisions**.

---

## 1. Organization profile

Taken from the school's flyer.

| Item | Value |
|---|---|
| School name | Darul-Arqam Islamic School & Culture Center (دار الأرقم) |
| Parent organization | A Project of KICA — Korea Islamic Culture Association (사단법인 한국 이슬람 문화 협회) |
| Phone | 031-878-2015 |
| Website | www.kicaislam.com |
| Address | 경기도 양주시 광적면 가래비길 18 2층 (Garaebi-gil 18, 2nd floor, Gwangjeok-myeon, Yangju-si, Gyeonggi-do, South Korea) |
| Teaching mode | In person, at the school premises (the flyer shows classrooms) |
| Size | About 30–50 students and teachers |
| System language | English |
| Used on | Mobile and desktop (both equally) |

These values live in **Settings → Organization** so they can be edited without code. They appear on the enrollment form, emails and receipts.

---

## 2. Courses

The flyer lists four courses. Each course has its own sub-options (called **tracks** in this document).

| # | Course | Tracks (from the flyer) | Notes |
|---|---|---|---|
| 1 | **Qur'an** | Tajweed, Hifz | The plugin required at least 3 classes a week for Hifz. Kept as a setting (minimum days per track). |
| 2 | **Islamic Studies** | Fiqh, Faith | |
| 3 | **Language** | Bengali, Urdu, Korean, English | The student picks one or more languages. |
| 4 | **Character** | Islamic Upbringing | |

**Course settings (Settings → Courses & Fees)** — **[Adapted]** from the plugin's fixed price list (`IQU_Pricing`), which needed a code change to edit:

- Course name, short code (used in scholarship coupon codes, e.g. `QUR`, `ISL`, `LNG`, `CHR`), description, active/inactive.
- Tracks per course: add, rename, deactivate.
- **Monthly tuition fee per course** (₩100,000 at the start), editable at any time.
- **Admission fee** amount (₩50,000) and the items included (books, bag), editable.
- Optional minimum classes per week per track (the plugin's Hifz rule).
- Fee history: every change is stored with its date and the admin who made it. A fee change applies from the next billing month and **never changes a month that is already billed** (a rule carried over from the plugin's discount ledger).

**Fees** (owner decision, 4 Dec 2026). All amounts are editable in **Settings → Courses & Fees**.

| Fee | Amount | Notes |
|---|---|---|
| Monthly tuition | **₩100,000 per course** | A student in two courses pays ₩200,000. Each course's fee can be changed separately. |
| Admission fee | **₩50,000 per new enrollment** | Includes **free books and a school bag**. Charged for a new student, for each additional course, and again when a student who left re-enrolls. Billed on the first bill of that enrollment. |
| School transport | Free under special conditions; otherwise a **custom monthly fee per student** | The admin enters the amount on the student's profile. See Section 8.11. |

## 3. Users and roles

| Role | Logs in? | What they can do |
|---|---|---|
| **Super Admin** | Yes | Everything, including the sensitive money actions the plugin limited to named people (`IQU_REFUND_USERS`): refunds, waiving unpaid months, deleting records, changing fees, managing users, viewing and changing teacher salaries. |
| **Admin** | Yes | Everything except the Super Admin-only actions above. |
| **Teacher** | **No** | Never logs in and has no access to the system. Teachers exist only as information records kept by admins (Section 6). |
| **Student / Guardian** | **No** | Never logs in. Uses only the public enrollment form. |

Only Super Admins and Admins log in. Access rules are enforced in the database (Supabase Row Level Security), not only in the screens, so nothing can be read without an admin login, even by calling the API directly.

---

## 4. Public enrollment form

One public page, no login. **[Adapted]** from the plugin's "Enroll for Free" form (`public/class-iqu-form.php`). The plugin's separate Summer and Weekend forms are **[Dropped]** (see Section 14); their useful fields are merged into this one form.

### 4.1 Page layout **[Plugin]**

- Hero header with school name, short introduction and contact line.
- Split layout: introduction on the left (sticky on desktop), form on the right. On mobile the introduction sits above the form.
- Course cards showing the four courses and their tracks.
- "Important note: submit a separate form for each student" (from the plugin).
- Success screen after submit, with a summary of what was sent.

### 4.2 Form fields

Field list taken from the plugin's registration table and `IQU_Reg_Fields`, adapted for an in-person school in Korea.

**Student details**

| Field | Required | Source | Notes |
|---|---|---|---|
| First name | Yes | [Plugin] | |
| Last name | Yes | [Plugin] | |
| Date of birth | Yes | [Plugin] | Month / Day / Year picker. Age is calculated, never typed. Age range 4–100 (plugin rule). Born 29 February → birthday on 28 February in other years. |
| Gender | Yes | [New] | Needed for class grouping and the male/female teacher preference. |
| Country of origin | Yes | [Plugin] | |
| Languages spoken | Yes | [Plugin] | Checkboxes: English, Arabic, Urdu, Bengali, Korean (Korean added). |
| Current Qur'an reading level | Yes | [Plugin] | Beginner / Intermediate / Advanced. |
| Memorized any part of the Qur'an before? | No | [Plugin] | Free text, up to 500 characters. |

**Parent / guardian and contact**

| Field | Required | Source | Notes |
|---|---|---|---|
| Parent / guardian full name | Yes if under 18 | [Plugin] | Rule from the plugin: required for a minor. |
| Email | Yes | [Plugin] | Confirmation and receipts go here. Siblings may share one email. |
| Phone / WhatsApp (with country code) | Yes | [Plugin] | International phone input, default country South Korea (+82). |
| Address | Yes if transport is needed, otherwise No | [New] | Full address when the student needs school transport; city / area is enough otherwise. |

**Courses and schedule**

| Field | Required | Source | Notes |
|---|---|---|---|
| Course | Yes | [Adapted] | One course per form (owner decision). Dropdown of the four courses; the chosen course's tracks then appear (e.g. Qur'an → Tajweed / Hifz; Language → Bengali / Urdu / Korean / English). A student who wants a second course submits the form again (see 5.4). |
| Classes per week | Yes | [Plugin] | 1–7. Respects the track minimum (e.g. Hifz ≥ 3). |
| Preferred days | Yes | [Plugin] | Checkboxes Saturday → Friday. The number allowed follows "classes per week" automatically. |
| Preferred time | No | [Adapted] | Start / end time. The plugin's US time-zone picker is dropped (one school, one time zone: Asia/Seoul). |
| Teacher preference | Yes | [Plugin] | Male / Female / No preference. |
| How did you hear about us? | Yes | [Plugin] | Facebook, WhatsApp, YouTube, Website, Friend/Family, Email, Other (with a text box). |
| Are you already a Darul-Arqam student? | Yes | [Plugin] | Yes / No. Decides "existing student" and re-enrollment handling. |
| Do you need school transport? | Yes | [New] | Yes / No. Note under it: "Transport is free under special conditions. Our team will contact you." |

**Tuition summary block** **[Adapted]**

- Monthly tuition of the chosen course (₩100,000).
- **Admission fee ₩50,000 — includes free books and a school bag.** Charged for every new course enrollment, including a second course and re-enrollment after leaving. Not charged when an active student re-sends the form for the same course (that only updates the details).
- "First payment" line: admission fee + first month (₩150,000 at the standard fees).
- Transport: "Free under special conditions; otherwise a monthly fee the school will confirm" (no amount on the form).
- Discount shown with the regular fee struck through when a scholarship coupon is applied.
- Scholarship coupon box: "Have a scholarship coupon code?" with Apply / Remove and instant validation.
- Zakat declaration checkbox, shown only when a Zakat coupon is applied (must be ticked to submit).
- The fee shown in the browser is for display only. **The server always recalculates the fee** from the course settings and the coupon (plugin rule: an amount typed in the browser is never trusted).

**Scholarship callout** **[Plugin]** — a box beside the form: "Unable to afford the tuition?" explaining that fees may be covered partly or fully through the Zakat fund, and how to ask for a coupon (contact details from Settings). Conversations are confidential.

### 4.3 Submission protection **[Plugin]**

| Protection | Behaviour |
|---|---|
| Bot check | Invisible captcha (reCAPTCHA v3 as in the plugin, or Cloudflare Turnstile). |
| Honeypot | Hidden "Leave this empty" field; a filled value is rejected silently. |
| Double-submit guard | Each form load gets a unique submit id. A retry or second tap returns the first answer instead of saving a second record. The first answer is kept for 30 minutes. |
| Rate limits | Maximum accepted submissions per hour per IP and per email (enough for a large family, too few for a flood). Only hashes of IP/email are kept for this, never the raw values. |
| Server validation | Every field validated again on the server (`IQU_Validator`): lengths, allowed values, age range, days vs. classes per week, track minimums. |
| Re-enrollment | See Section 5.4. |

### 4.4 After submit **[Adapted]**

1. The record is saved with status **Pending**, or **Pending review** when a scholarship coupon was used or the total is ₩0 (plugin rule).
2. Confirmation email to the family with a short summary: name, courses, classes per week, schedule preference and the monthly tuition (plugin's `student_rows`).
3. In-app notification and email to admins with the full field list (plugin's `admin_rows`).
4. The record appears at the top of **Students → New Applications**.

---

## 5. Students module

### 5.1 Student list **[Plugin]** (the plugin's Enroll for Free list)

- Columns: ID, Student, Guardian, Email, Phone/WhatsApp, Courses, Classes/week, Monthly fee, Payment status this month, Referral, Registered, Status, Actions.
- Search (name, email, phone, ID) and filters: status, course, track, teacher, existing/new, archived.
- Status changed inline from the list.
- Pager: "Showing 1–10 of 40", 10 / 20 / 30 rows per page, page numbers. Search and filters stay in the URL (plugin's `IQU_Pager`).
- Export: one button offering **CSV or Excel (.xlsx)** with the current filter applied (plugin's `IQU_Export`).
- Chips: "Existing student", "Archived", "Review needed", birthday today.

### 5.2 Student statuses **[Adapted]**

| Status | Meaning |
|---|---|
| Pending | New application, not yet handled. |
| Pending review | Needs a decision: scholarship coupon used, ₩0 total, or another review reason. |
| Contacted | The team has spoken to the family. |
| Enrolled | Active student. Billed monthly and counted everywhere. |
| Left | Stopped attending. Billing stops at the end date. |
| Cancelled | Application cancelled before enrollment. |
| Archived | Hidden from active lists; nothing erased (see 5.5). |

The plugin's Stripe statuses (`card_pending`, `expired`, `paid`) are **[Dropped]**.

### 5.3 Student profile page

The profile is the centre of the system. Its top bar shows the name, ID, status badge, age with birthday chip, and a **← Back** button that returns to the exact list, filter, search and page the admin came from (plugin's `IQU_Back`).

Profile **tabs**:

| Tab | Contents | Source |
|---|---|---|
| **Overview** | Personal details, guardian, contact, country of origin, languages, Qur'an level, memorized, referral, how the record was created (website form / added by admin / imported), registered date, re-enrollment date. | [Plugin] |
| **Courses & Schedule** | Enrolled courses and tracks (one per enrollment form; several when the student enrolled in more than one course), classes per week, preferred days and time, assigned class(es), teacher, teacher preference. Actions: change course or classes per week (fee recalculated on the server), add or end a course. | [Plugin] + [New] class assignment |
| **Billing** | The student's full monthly billing record (Section 8.2): every month billed, discount, amount due, paid, balance, status, payments with receipt numbers. "Record payment" button for the current or any unpaid month. Agreed fee and scholarship controls. | [Adapted] |
| **Attendance** | Attendance per class and per month, attendance percentage, absences list. | [New] |
| **Notes & History** | Admin notes (free text) and the audit log of every change to this student (who, when, what). | [Plugin] |

**Profile actions** (all from the plugin's student page):

- Update status, with an optional admin note.
- Mark as **existing student** (a student who was studying before the system started).
- **Admission kit (per enrollment):** tick "Books given" and "Bag given" (with date) for each enrollment when the items are handed over.
- **Transport:** set "Uses school transport"; then either mark "Free transport" with the condition met, or enter the student's **custom monthly transport fee** (Section 8.11).
- **Agreed fee:** bill a monthly amount agreed with the family instead of the standard fee. A lower amount is stored as a discount, and the admin chooses which fund covers the reduction: **Zakat**, **Special discount** or **Not set**. Ticking "agreed fee" without an amount is an error (never ₩0 by accident).
- **Apply / remove a scholarship coupon** (only coupons valid for the student's course are offered).
- **Mark Left** with an end date; billing stops after that month.
- **End scholarship** for a fully covered student; ends at the end of the current month.
- **Add to a family** (sibling billing, Section 8.6).
- **Archive / Restore** and **Delete** (Section 5.5).
- **Send birthday wishes** (Section 11.2).

### 5.4 Re-enrollment and duplicates **[Plugin]**

From `IQU_Reenroll`: when a public submission matches an existing student — **same student name** (case, spaces and punctuation ignored) **and same email** — no second student record is created.

- **Same course** as an existing enrollment: that enrollment is updated (the plugin rule: same program updates the same record).
- **Different course:** the form is enrolled as a **new enrollment** on the same student profile (status Pending, like any new application) and is charged the **admission fee**. The admins get a notification: **"[Student] enrolled in [new course]. Close the previous course [old course]?"** with two actions.
- **Close previous course:** the old enrollment ends at the end of the current month, and billing for it stops then (plugin rule: billing always stops at the end of a month).
- **Keep both:** the student continues both courses; the monthly bill then has one line per course.
- The notification stays open until an admin chooses. Until then the old course keeps being billed, so nothing changes without an admin's decision.

- The record keeps its ID and original registration date; the re-enrollment date is stored.
- **Same course, still active:** only contact, guardian, date of birth and schedule answers are updated. Fee and billing are not touched.
- **Same course, not active (Left, Cancelled, never billed):** the whole submission is applied, Left and the end date are cleared, the enrollment goes to **Pending review**, and the **admission fee is charged again** (re-enrollment after leaving).
- Siblings (same email, different name) stay separate records.
- An archived record that matches is restored.
- Admins are notified either way.

### 5.5 Archive and delete rules **[Plugin]**

From `IQU_Archive` — records of anyone who was ever billed are never deleted (accounting and Zakat records):

- **Archive:** allowed only when the student has no active billing. The student leaves every active list, count, birthday list and export. Nothing in the record is erased. Past months still count in reports and the discount ledger. **Restore** undoes it.
- **Delete:** allowed only when the student was never billed and has no discount-ledger rows. Super Admin only. Confirmed by **typing the student's name**.

### 5.6 Add student manually **[Plugin]** (plugin's "Add Existing Student")

For students who joined before the system existed. Same fields as the public form plus: agreed monthly fee, reduction fund (Zakat / Special / Not set), and a note. Exact duplicates (same name + email) are refused. No confirmation email is sent.

### 5.7 Import students **[Plugin]**

From `IQU_Billing_Import`:

- Upload **CSV or Excel (.xlsx)**, max 1 MB and 500 rows.
- **Two steps:** upload and preview every row with its errors and warnings, then confirm. Nothing is saved before the admin presses Import.
- Every row goes through the same validation and fee calculation as the manual form, and is checked again at confirm.
- Downloadable sample file with every column explained.
- Spreadsheet formula characters (`= + - @`) are neutralised.
- Columns (adapted from the plugin): First Name*, Last Name*, Guardian, Email*, Phone/WhatsApp*, Gender, Course*, Track, Classes/Week*, Agreed Monthly Fee, Zakat (Yes/No), Date of Birth, Country of Origin, Qur'an Level, Memorized, Preferred Days, Preferred Time, Languages, Teacher Preference, Referral, Note. (* required)
- A row with an unknown course is still imported with a warning and the course left blank; billing waits until it is set ("Needs course").

---

## 6. Teachers module **[New]**

The plugin has no teacher records (only the student's teacher preference). This module is new.

**Teachers do not log in and have no access to the system** (owner decision). The Teachers section is an information record that admins keep about each teacher.

**Teacher record fields:**

| Field | Notes |
|---|---|
| First and last name | Required. |
| Gender | Used to match the students' male/female teacher preference. |
| Phone / WhatsApp, email | Contact only — not a login. |
| Address | Optional. |
| Courses and tracks they teach | e.g. Qur'an – Hifz, Language – Korean. |
| Languages | |
| **Joining date** | Required. Service length is shown ("2 years 3 months"). |
| **Monthly salary (₩)** | Current salary. **Visible to Super Admins only** (owner decision); Admins see the field hidden. |
| Salary history | Every salary change is saved with its effective date and the admin who changed it; past entries are never overwritten. |
| Employment type | Full-time / Part-time / Volunteer. |
| Status | Active / Inactive, with leaving date when inactive. |
| Photo, documents | Optional (e.g. CV, certificates). |
| Notes | Free text. |

**Teacher list:** search, filter by course and status, columns for joining date, service length, salary, number of classes and students; export CSV/Excel.

**Teacher profile tabs:** Overview (details, joining date, salary and salary history), Classes (assigned classes with weekly timetable), Students (students in their classes).

Salary is information only: the system records the amount and its changes but does not run payroll or record salary payments (not requested).

## 7. Classes, routine and attendance **[New]**

### 7.1 Classes

A class is a teaching group: course + track + teacher + room + weekly time slots.

- Fields: name (e.g. "Qur'an – Tajweed – Boys A"), course, track, teacher, room, days and times, capacity, status.
- Students are assigned to classes from the class page or the student profile. The system warns when a class is full, when the student's preferred days do not match, or when the teacher's gender does not match the student's preference.
- Rooms are kept in **Classes → Rooms** (the flyer shows several classrooms).

### 7.2 Class routine

- Weekly timetable view (days × time), filterable by teacher, room, course.
- Clash warnings: a teacher or room booked twice at the same time.
- Printable and exportable (PDF / Excel).

### 7.3 Attendance

- An admin opens today's class and marks each student: **Present / Absent / Late / Excused**, with an optional note. One tap per student, built for mobile.
- Attendance can be corrected later. Corrections are logged.
- Student attendance percentage per month and per course, shown on the profile.
- Absence alerts on the dashboard: students absent more than a set number of times in a row (number set in Settings).
- Attendance reports in Section 10.

---

## 8. Billing — manual monthly payments **[Adapted]**

### 8.1 What changes from the plugin

The plugin collected tuition automatically through **Stripe** (cards and US bank accounts, subscriptions, webhooks, payouts) and donations through **Zeffy**, with **Zelle** for Summer fees. **All Stripe, Zeffy and Zelle integration is removed.**

Instead, the school collects money in person or by bank transfer, and an admin **records each payment by hand** on the student's profile. Everything the plugin did *around* payments is kept: monthly billing records, discounts, family grouping, unpaid months, waivers, stopping billing, refunds as records, receipts, reports and the audit log.

### 8.2 Monthly billing record (per student)

At the start of each month (automatic job, day set in Settings → Billing), the system creates one **monthly bill** for every Enrolled student:

| Column | Meaning |
|---|---|
| Month | e.g. 2027-01 |
| Course lines | Each course with its fee at the time the bill was created (snapshot). |
| Admission fee line | First bill of each new enrollment: ₩50,000 (snapshot). |
| Transport line | The student's custom monthly transport fee, when they use transport and are not on free transport (see 8.11). |
| Discount | Coupon, special discount or agreed-fee reduction, with its fund (Zakat / Special). |
| Amount due | Fee − discount (never below ₩0). |
| Paid | Sum of payments recorded for this month. |
| Balance | Due − paid. |
| Status | **Paid / Partly paid / Unpaid / Waived / Scholarship (₩0) / Stopped** |

Rules carried over from the plugin:

- A bill, once created, is never recalculated. A later fee change affects only future months.
- A student who joins mid-month pays the **full month** (owner decision). An admin can waive that month if needed (Section 8.4).
- The admission fee is billed **once per enrollment**, on the first bill of that enrollment: a new student, each additional course, and each re-enrollment after leaving. It is not charged when an active student re-sends the form for the same course, or for students who were studying before the system started (added manually or imported), unless the admin ticks "Charge admission fee". A Super Admin can waive it, with a reason.
- No free first month (owner decision).
- A student who left or stopped is never billed for later months.

### 8.3 Recording a payment

"Record payment" on the Billing tab (or from the Student Billing list):

| Field | Notes |
|---|---|
| Month(s) | One or several unpaid months. Paying several months at once is allowed. |
| Amount | Pre-filled with the balance; can be changed (partial payment). |
| Payment date | Default today. |
| Method | **Required.** Cash / Bank deposit / Bank transfer, chosen from a list. Recorded with every payment so the school can always see where the money came from (owner decision). The list can be extended in Settings. |
| Reference | Bank transfer reference or receipt book number (optional). |
| Received by | Defaults to the logged-in admin. |
| Note | Optional. |

After saving: the month's status updates, a **receipt number** is generated (sequential), and a receipt can be printed or emailed (Section 8.8).

Payments can be edited or voided only by a Super Admin, with a required reason. Nothing is ever hard-deleted; every change is in the audit log.

### 8.4 Unpaid earlier months (arrears) **[Adapted]**

From `IQU_Billing_Arrears`: any month with a balance stays on the student's record as **owed**. The Billing tab shows an "Unpaid earlier months" card listing each owed month and amount.

- **Waive** a month: Super Admin only, with a required reason. The month becomes Waived and is no longer owed. Logged.
- Owed months appear in the Outstanding report and on the dashboard.

### 8.5 Stopping billing **[Plugin policy]**

From `IQU_Billing_Stop`: billing stops at the **end of a month**, never in the middle.

- **Stop billing:** choose the last billed month and a required reason. Classes continue until then.
- **Resume:** undo a stop before it takes effect.
- **End scholarship:** for a fully covered student, ends at the end of the current month.
- Every action is logged: who, when, what, amount, reason.

### 8.6 Family billing (siblings) **[Plugin]**

From `IQU_Billing_Family`: brothers and sisters are grouped into one **family** so the guardian sees one total.

- The system suggests a family by matching email or phone; the admin can choose another family (parents often use two emails).
- The confirmation shows the family's current monthly total, the new child's fee and the new total.
- Family view: all children, their monthly bills, family total due, paid and balance.
- One payment can be recorded for the whole family and is split across the children's bills (by default oldest month first).
- Limit of 6 students per family (plugin rule; editable).

### 8.7 Refunds **[Adapted]**

A refund is recorded as a negative payment against a month, Super Admin only, with a required reason (plugin rule: refunds are a manual decision for named people). Logged and notified.

### 8.8 Receipts **[Adapted]**

From `IQU_Billing_Receipt` / `IQU_Billing_Email`:

- One receipt per payment: school name and logo, receipt number, date, student(s), month(s), course lines, discount, amount paid, method, balance remaining, "Received by".
- Print (A5/A4) or email to the family. Sent once per payment; a resend is logged.

### 8.9 Student Billing list (all students) **[Adapted]**

From the plugin's "Student Billing" tab:

- Status pills: **All · Needs course · Active · Unpaid this month · Owes earlier months · Scholarship · Stopped**.
- Columns: student, family, courses, monthly fee, discount, amount due this month, paid, balance, status, last payment date, actions (Record payment, Open profile).
- Search, pager, export of the whole filtered list (not only the visible page — plugin 3.7.20 rule).

### 8.10 Payments screen **[Adapted]**

From `IQU_Billing_Payments_Screen` — KPIs, charts and tables for one month and the months before it:

- **KPI cards:** Collected this month, Billed this month, Outstanding, Collection rate %, Students on billing, Families on billing, Average per family, Discounts given this month.
- **Charts:** Collected vs. billed per month (last 6–12 months); **Collected by method** (Cash / Bank deposit / Bank transfer, amount and count); Billing status of students.
- Every chart has a **"View as table"** button with the same numbers (plugin accessibility rule).
- Table of every payment of the month: date, receipt no., student/family, month(s), amount, method, received by.

---

### 8.11 Admission fee and transport **[New]**

**Admission fee.** ₩50,000 for every new enrollment, including free books and a school bag.

- Charged for: a new student; each additional course (second-course form); re-enrollment after Left or Cancelled.
- Not charged for: an active student re-sending the form for the same course; students added manually or imported as existing students (unless the admin ticks "Charge admission fee").
- Appears as its own line on the first bill of that enrollment and is paid like any other line (manual entry with method).
- Each enrollment shows its admission status (Paid / Unpaid / Waived) and its own kit checklist (Books given, Bag given, with dates).
- Report: admission fees collected and kits still to hand over.

**School transport.** Transport is **free under special conditions**; otherwise the student pays a **custom monthly transport fee** that the admin sets for that student.

- Each student has "Uses school transport" (Yes / No), pickup address and an optional pickup note.
- **Free transport:** an admin marks it when the special conditions are met, choosing the condition from a list kept in Settings (e.g. distance, family situation, scholarship) and adding a note. Who approved it and when are logged.
- **Paid transport:** the admin enters the student's monthly transport amount (₩). Each change is logged and applies from the next bill; past bills are never changed.
- A student who uses transport with neither free transport nor an amount set is flagged as "Transport fee not set" on the dashboard and the Student Billing list, and gets no transport line until it is set.
- Transport list: every student using transport, address, free / paid, amount, condition — printable for the driver (names and addresses only).

## 9. Scholarships and discounts **[Plugin]**

### 9.1 Scholarship coupons

From `IQU_Coupon` / `IQU_Coupon_Admin`. Screens: **New Coupon** and **Coupon List**.

| Field | Notes |
|---|---|
| Occasion name | e.g. "Ramadan 2027 Zakat". |
| Applies to | One course or **All courses**. |
| Discount type | Percentage, or fixed amount (₩). 100% = full scholarship. |
| Discount value | |
| Expiry date | Optional. |
| Usage limit | Default 1. |
| Status | Active / Inactive / Expired / Used up. |
| Description | Internal note. |

- **Code format** (plugin): `{COURSE}-{YYMMDD}-{RAND4}-{VALUE}`, e.g. `QUR-270115-X7K2-80` (80% off Qur'an), `ALL-270115-K9RD-100` (full scholarship), `LNG-270115-B2T7-F5000` (fixed ₩5,000 off). The random part never uses look-alike characters (0/O, 1/I/L) so families can type it from WhatsApp without errors.
- Coupon list columns: Code, Occasion, Course, Discount, Expires, Uses (used / limit), Total discount given, Status, Actions. Search, filters, pager, export.
- Validation messages on the form: not found, expired, used up, wrong course, inactive.

### 9.2 Special discount **[Adapted]**

The plugin gave an automatic "special discount" to Qa'idah students attending 3–7 days a week. For Darul-Arqam this becomes a **configurable rule** in Settings → Courses & Fees: per course, an optional discount for a given number of classes per week. Off by default.

### 9.3 Discount ledger (Zakat and Special, month by month) **[Plugin]**

From `IQU_Discount_Ledger`:

- One row per student, month and fund (**Zakat** or **Special**), with the reason (coupon / special plan / agreed fee) and the amount.
- Written once a month and **never recalculated**, so a later fee change never changes past months.
- **Total Discount Given** panel on the Coupons page: Zakat total, Special total and number of students for a chosen month range, with CSV/Excel export.
- **Zakat & Discount students** list: every student who ever received a discount — name, guardian, age, phone, course, discount kind and fund, monthly amount, first and last month counted, months counted, total given, status. Filters, search, export with a totals line.
- List of students whose reduced agreed fee has **no fund set**, so the admin can fix it.

---

## 10. Reports **[Adapted]**

All reports: month or date-range selector, on-screen table, **CSV / Excel export**, printable view.

| Report | Contents | Source |
|---|---|---|
| Students | Every billed student with fee, discount, family, status and dates. | [Plugin] |
| Admission | Admission fees billed, paid, unpaid and waived; books and bags still to hand over. | [New] |
| Transport | Students using transport, free vs. paid, monthly amount, condition, address. | [New] |
| Payments | Every payment in the period, with method. | [Plugin] |
| Collections by method | Totals and counts per payment method (Cash / Bank deposit / Bank transfer) for the period, and the payments behind each total. | [New] |
| Reconciliation | Per family: expected vs. paid for the month. | [Plugin] |
| Outstanding | Every unpaid month by student and family, with totals. | [Adapted] |
| Not set up | Enrolled students with no course or no fee set. | [Plugin] |
| Discounts | Zakat and Special totals by month (from the ledger). | [Plugin] |
| Enrollment | Registrations by period, course, track, referral source, new vs. existing. | [Plugin] |
| Attendance | By class, student and month: present / absent / late / excused, percentage. | [New] |
| Teachers | Teacher list with joining date, service length, salary and salary changes; classes and students per teacher. | [New] |

---

## 11. Notifications

### 11.1 Channels **[Adapted]**

The plugin sent operational messages to a **Telegram** group and emails through WordPress. For Darul-Arqam:

- **In-app notifications** (bell icon with unread count) for admins.
- **Email** to admins and families.
- **No Telegram** (owner decision).

### 11.2 Events

| Event | Who is told | Source |
|---|---|---|
| New enrollment submitted | Admins (full details); family (confirmation email) | [Plugin] |
| Re-enrollment matched an existing record | Admins | [Plugin] |
| Student enrolled in a different course — close the previous course? (stays open until an admin chooses) | Admins | [New] |
| Application needs review (scholarship / ₩0) | Admins | [Plugin] |
| Payment recorded | Family (receipt email, optional) | [Adapted] |
| Month unpaid after X days (set in Settings) | Admins; optional reminder email to family | [Adapted] from the plugin's 3- and 7-day reminders |
| Billing stopped / scholarship ended / month waived / refund | Admins | [Plugin] |
| Student absent several times in a row | Admins | [New] |
| Attendance not taken for a class today | Admins | [New] |
| **Daily summary** | Admins (email + in-app): new registrations in the last 24 hours, month to date, awaiting review, payments collected, outstanding. Counts only, no personal details. "A quiet day — nothing came in." when empty. | [Plugin] |
| Backup succeeded / failed | Super Admin | [New] |

### 11.3 Birthdays **[Plugin]**

From `IQU_Birthday`:

- Dashboard card: active students with a birthday today and in the coming days.
- Birthday chip on the profile: "Birthday today · turns 9".
- **Send wishes** button opens WhatsApp with a ready message: version A (18 or older, to the student) or version B (under 18, to the parent/guardian). Disabled when there is no number. Message text editable in Settings.

---

## 12. Dashboard and navigation

### 12.1 Layout

Requested change from the plugin: the plugin showed its sections as a row of tabs at the **top right** of every page. In the new system:

- **Left sidebar** holds the main sections (collapsible; on mobile it becomes a slide-out menu).
- The plugin's top-right tabs become **sub-tabs inside each section**.
- Top bar: page title and subtitle, global search (students, teachers, receipts), notification bell, user menu.
- Built as a professional admin application: consistent cards, tables, filters, empty states, loading states, confirmations for destructive actions, toasts after saving.

### 12.2 Sidebar and sub-tabs

| Sidebar item | Sub-tabs | Who sees it |
|---|---|---|
| **Dashboard** | — | Admin |
| **Students** | All Students · New Applications · Archived · Add Student · Import | Admin |
| **Teachers** | All Teachers · Add Teacher | Admin |
| **Classes** | Classes · Routine · Rooms | Admin |
| **Attendance** | Take Attendance · Attendance Records · Alerts | Admin |
| **Billing** | Student Billing · Families · Payments · Unpaid Months · Receipts | Admin |
| **Scholarships** | Coupons · New Coupon · Discount Ledger · Zakat & Discount Students | Admin |
| **Reports** | Students · Payments · Reconciliation · Outstanding · Discounts · Enrollment · Attendance · Teachers | Admin |
| **Notifications** | All · Settings | Admin |
| **Settings** | Organization · Courses & Fees · Enrollment Form · Billing · Users & Roles · Notifications · Backup · Audit Log | Super Admin (Admin: read-only except Courses & Fees if allowed) |

### 12.3 Admin dashboard **[Adapted]** from the plugin's dashboard

- **KPI cards:** Total students (active), New applications (pending), Awaiting review, Teachers, Collected this month, Outstanding, Attendance rate this month, Admission kits to hand over.
- **Enrollment breakdown:** bars and a chart by course and track.
- **Status overview:** Pending / Contacted / Enrolled / Left / Cancelled with counts and %.
- **Birthdays** card.
- **Registrations per week** (last 6 weeks).
- **Referral sources** chart, with the split "From the website / Added by admin / Imported".
- **Collected by course** donut.
- **Recent submissions** table (pager 10/20/30).
- **Today's classes** with attendance status (taken / not taken).

### 12.4 Shared interface rules (from the plugin)

- One pager for every table (10/20/30 rows, "Showing x–y of z").
- Search and filters kept in the URL, so Back and refresh keep them.
- **← Back** always returns to the exact screen the user came from.
- One export button offering CSV or Excel on every list.
- One icon set (Lucide outline icons).
- Charts always have a "View as table" alternative.
- Destructive actions use a dialog; the most serious ones need a typed confirmation.
- Works on mobile and desktop; touch targets at least 44×44 px on mobile; browser zoom never disabled.

---

## 13. Settings

| Section | Contents |
|---|---|
| Organization | Name, logo, address, phone, website, email, WhatsApp, Facebook/Messenger link, receipt footer text. |
| Courses & Fees | Courses, tracks, monthly fee per course (₩100,000), admission fee (₩50,000) and its included items (books, bag), minimum classes per week per track, optional special-discount rules, fee history. |
| Enrollment Form | Open / closed switch, intro text, scholarship callout text, success message, which optional fields are shown. |
| Billing | Currency (KRW, ₩), bill-creation day, the list of free-transport conditions, payment methods list (default Cash, Bank deposit, Bank transfer), unpaid reminder days, receipt numbering format, family size limit. |
| Users & Roles | Invite admins, choose Super Admin or Admin, deactivate. (Teachers are not users.) |
| Notifications | Which events send email or in-app, daily summary time, absence-alert threshold, birthday message text. |
| Backup | Google Sheet link, last backup time and result, "Back up now" button. |
| Audit Log | Read-only list of every money action and sensitive change: who, when, what, amount, reason. Never edited or deleted. |

---

## 14. Plugin features not carried over **[Dropped]**

| Plugin feature | Why it is dropped | Replacement |
|---|---|---|
| Stripe subscriptions, Checkout, customer portal, webhooks, sync, backfill | No online card payments | Manual payment recording (Section 8) |
| Stripe payouts screen and payout alerts | No Stripe | Payments screen and reports |
| Stripe test/live site mode switch | No Stripe | — |
| Private family billing link (`/my-billing`) and "find my link" | Students and families do not log in; no online payment | Receipts by email/print |
| Payment-link sending, reminders and "Check and send" screen | No online payment | Unpaid-month reminders (Section 11.2) |
| Zeffy donations (sync, webhook, admin screen) and Zelle instructions | Not part of this project | — |
| Summer Program (Level 1 / 2) and Weekend Program forms | Different programs; Darul-Arqam has one enrollment form | One form with four courses |
| US/Canada eligibility check, GeoIP country database, waitlist for other countries | School is in Korea, in person | — |
| US time-zone picker | One school time zone (Asia/Seoul) | Plain time fields |
| Meta (Facebook) Pixel and Conversions API | Not requested | Can be added later |
| Telegram notifications | Owner decision: not needed | In-app + email |
| "First month free" (30-day trial) | Owner decision: no free month | — |

---

## 15. Decisions

All owner decisions of 4 December 2026. Nothing is open.

| # | Question | Decision |
|---|---|---|
| 1 | Several courses on one form, or one per form? | **One course per form.** |
| 2 | Fee per course or per track? | **Per course.** |
| 3 | Flat monthly fee or per-class rate? | **Fixed monthly amount per course: ₩100,000.** Two courses = ₩200,000. |
| 4 | Teacher access? | **None.** Teachers never log in. The Teachers section is an information record (joining date, salary, details). |
| 5 | Telegram notifications? | **No.** In-app and email only. |
| 6 | Currency? | **Korean won (₩).** |
| 7 | A student submits a form for a second course? | **New enrollment** on the same profile; admins are notified to close the previous course (Close / Keep both). |
| 8 | Admission fee? | **₩50,000 per new enrollment, includes free books and a school bag** — also for a second course and for re-enrollment after leaving. |
| 9 | First month free? | **No.** |
| 10 | Sibling discount? | **None.** Discounts come only from scholarship coupons, special-discount rules and agreed fees. |
| 11 | Joining mid-month? | **Full month's fee.** Admin can waive if needed. |
| 12 | Gender and Address on the form? | **Yes** — Gender required, Address optional. |
| 13 | Payment methods? | **Cash, Bank deposit, Bank transfer** — chosen on every manual payment entry to track where the money came from. |
| 14 | Who sees teacher salaries? | **Super Admin only.** |
| 15 | School transport? | **Free under special conditions; otherwise a custom monthly fee entered per student.** |

## 16. Technology and data

### 16.1 Stack

| Layer | Choice |
|---|---|
| Web app | Next.js (App Router) + TypeScript + Tailwind CSS |
| Database, login, file storage | Supabase (Postgres + Auth + Row Level Security) |
| Hosting | Vercel |
| Backup | Nightly copy of every table to a private Google Sheet (Google Apps Script), plus "Back up now" |
| Email | Transactional email service (e.g. Resend or Brevo) |
| Bot protection | reCAPTCHA v3 or Cloudflare Turnstile |
| Charts | A React chart library with table fallbacks |
| Excel import/export | SheetJS (xlsx) |

Keep-alive: a small scheduled job pings the database every few days so the free Supabase project is never paused during school holidays.

### 16.2 Main tables

| Table | Purpose |
|---|---|
| `profiles` | Login users (admins only): role (super_admin, admin), name, status. |
| `teachers` | Teacher information records (no login): details, joining date, current salary, status. |
| `teacher_salary_history` | Every salary change with effective date and who changed it. |
| `families` | Guardian name, email, phone; groups siblings. |
| `students` | All student fields (Section 4.2), status, created_via (website / admin / import), existing_student, agreed fee + fund, transport (uses_transport, free_transport, condition, approved_by, monthly_transport_fee), left_at, archived_at, reenrolled_at. |
| `courses`, `tracks` | Course and track settings. |
| `course_fee_history` | Every fee change with its start month. |
| `enrollments` | Student × course × track, classes per week, preferred days/time, start and end month, admission fee (due / paid / waived), admission kit (books_given_at, bag_given_at). |
| `classes`, `class_slots`, `class_students`, `rooms` | Classes, weekly time slots, assignments, rooms. |
| `attendance_sessions`, `attendance_records` | One session per class per date; one record per student. |
| `monthly_bills`, `bill_lines` | One bill per student per month; lines of type course, admission or transport (amount snapshot). |
| `payments`, `payment_allocations` | Payments and how each is split across months/students. |
| `coupons`, `coupon_redemptions` | Scholarship coupons and their use. |
| `discount_ledger` | Zakat / Special amounts per student per month. |
| `notifications` | In-app notifications. |
| `audit_log` | Every sensitive action; insert-only. |
| `settings` | Organization, billing and form settings. |
| `submission_guard` | Hashed submit ids and rate-limit counters. |

### 16.3 Security rules carried over from the plugin

- Amounts are always calculated on the server; nothing typed in a browser is trusted as an amount.
- Every list and action checks the user's role on the server and in the database (RLS).
- Exports protect against spreadsheet formula injection.
- No IP addresses stored; rate limits use hashes.
- Money actions (payment edits, voids, refunds, waivers, stops) are logged and never deleted.
- Billed students are archived, never deleted.
- Secrets live in environment variables only; never in the database or the browser; `.env` never committed.

---

## 17. Suggested build order

The brief asks for every plugin feature in the first version. To keep the work testable, it is built in this order; the first release is complete only when all four phases are done.

| Phase | Scope |
|---|---|
| 1. Foundation | Login and roles, layout (sidebar + sub-tabs), Settings (Organization, Courses & Fees, Users), database and RLS, backup job. |
| 2. Enrollment and students | Public form with all protections, student list, profile (Overview, Courses), statuses, re-enrollment, archive/delete, add student, import/export, coupons. |
| 3. Billing | Monthly bills, payment recording, receipts, families, unpaid months, waive, stop, refunds, discount ledger, Student Billing and Payments screens. |
| 4. Teaching and insight | Teachers, classes, routine, attendance, dashboards, reports, notifications, daily summary, birthdays. |
