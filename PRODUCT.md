# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary: school admins (Super Admin and Admin).** A mix of an office person working at a desk during school hours and volunteers who check records or log payments on a phone, between classes or in the evening. Both devices matter equally. Their jobs: review new enrollment applications, keep student and teacher records, create monthly bills, record cash and bank payments by hand, take attendance, and answer "who has paid, who owes what" quickly and correctly. Super Admins also handle refunds, waivers, deletions, fee changes, user management and teacher salaries.

**Secondary: parents and guardians (and adult students).** Families living in South Korea, from many countries of origin (Bengali, Urdu, Korean, Arabic and English speakers among them), who are comfortable reading English. They never log in. Their only screen is the public enrollment form, usually filled in on a phone, one form per student per course.

**Not users:** teachers. They are records kept by admins and never log in.

## Product Purpose

The admin system for Darul-Arqam Islamic School & Culture Center, an in-person Islamic school in Yangju-si, Gyeonggi-do, South Korea, run as a project of KICA (Korea Islamic Culture Association). About 30–50 students and teachers.

The school is new and has no existing system. Success means running admissions, monthly fees, attendance and teacher records cleanly from day one: one trusted place, every won accounted for, no missed or double-counted fees, and a clear audit trail of every money action.

## Positioning

A rebuild of the IQU Registration WordPress plugin, adapted for a small in-person school in Korea: no online payments, no family logins, no US/Canada logic. Its distinguishing mechanism is careful manual money handling for a small community school: server-calculated bills that are snapshots once created, hand-recorded payments that always carry a method, and an insert-only audit log.

## Operating Context

- Families enroll through one public form: one course per form (Qur'an, Islamic Studies, Language, Character, each with tracks). A second course means a second form on the same student profile.
- Fees: ₩100,000 monthly tuition per course (two courses = ₩200,000); a ₩50,000 admission fee per new enrollment (new student, extra course, re-enrollment after leaving) that includes free books and a school bag; school transport, free under special conditions, otherwise a custom monthly fee per student. Tuition and admission fees are editable in Settings.
- Payments arrive as cash, bank deposit or bank transfer and are recorded by an admin. Receipts go out by email or print.
- Billing is monthly, Asia/Seoul time, Korean won with no decimals. A mid-month joiner pays the full month.
- Notifications are in-app and email only. A nightly backup copies every table to a private Google Sheet.
- Full feature scope: `docs/KDA Management System - Feature Specification.md` (v1.3, 4 Dec 2026).

## Capabilities and Constraints

- Next.js App Router + TypeScript + Tailwind, Supabase (Postgres, Auth, RLS, Storage), hosted on Vercel.
- Only Super Admin and Admin log in. Role limits are enforced in the database (RLS), not only in the UI.
- English UI only. No translations planned for version 1.
- No payment gateway of any kind. No Telegram, no Meta Pixel.
- Never delete anyone who was ever billed; archive instead. Payments are never hard-deleted; edits and voids need a reason.
- Terminology: course, track, enrollment, admission fee, admission kit (books + bag), transport, bill (monthly snapshot), payment method, scholarship coupon, Zakat, special discount, discount ledger, arrears / unpaid months, family billing, archive.
- Fee decisions (spec 1.4, section 15): all confirmed; nothing is open.

## Brand Commitments

- Name: Darul-Arqam Islamic School & Culture Center (دار الأرقم), "A Project of KICA — Korea Islamic Culture Association (사단법인 한국 이슬람 문화 협회)".
- Contact: 031-878-2015, www.kicaislam.com, 경기도 양주시 광적면 가래비길 18 2층. These live in Settings → Organization, not in code.
- Voice: warm, respectful and professional, suitable for an Islamic educational community; clear, simple English.
- Logo: none in the repository yet. Settings → Organization will hold it once the school provides one.

## Evidence on Hand

- The school's course flyer (source of courses, tracks and contact details, summarised in the spec). No image of it is in the repository.
- No testimonials, statistics, student photos or press. Do not invent any.

## Product Principles

1. **Money must be right and traceable.** Amounts are calculated on the server, bills never change after creation, and every money action records who, when, what, amount and reason.
2. **Fast answers for a small team.** An admin on a phone between classes should find a student, see what they owe and record a payment in a few taps.
3. **Nothing is lost.** Archive instead of delete; keep history for fees, salaries, statuses and payments.
4. **Simple for families.** The public form asks only what the school needs, explains fees plainly, and never asks for payment online.
5. **Respectful by default.** Scholarship and Zakat matters are confidential; wording stays warm and dignified.

## Accessibility & Inclusion

- Works equally on phone and desktop; touch targets at least 44×44 px on mobile; browser zoom never disabled.
- Text contrast meets WCAG AA. Every chart has a "View as table" alternative.
- Families come from many language backgrounds: keep form wording plain and unambiguous even though they read English well.
