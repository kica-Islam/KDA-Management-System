import {
  Bell,
  CalendarCheck,
  GraduationCap,
  HandCoins,
  LayoutDashboard,
  type LucideIcon,
  Presentation,
  Receipt,
  Settings,
  ChartColumn,
  Users,
} from "lucide-react";

export type NavTab = {
  /** URL segment under the section; "" is the section's default tab. */
  slug: string;
  label: string;
  /** Phase in which this screen is built (spec 17). Built screens have their own route. */
  phase: 1 | 2 | 3 | 4;
  built?: boolean;
  description?: string;
};

export type NavSection = {
  slug: string;
  label: string;
  icon: LucideIcon;
  description: string;
  phase: 1 | 2 | 3 | 4;
  /** A section without sub-tabs that has its own route. */
  built?: boolean;
  tabs: NavTab[];
};

/** Sidebar sections and sub-tabs (spec 12.2 and 13). Single source for the shell, sub-tabs and breadcrumb. Every screen is built (Phase 4b removed the placeholder route). */
export const NAV: NavSection[] = [
  {
    slug: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    description: "Today at a glance: students, money and classes.",
    phase: 4,
    built: true,
    tabs: [],
  },
  {
    slug: "students",
    label: "Students",
    icon: Users,
    description: "Applications, enrolled students and their records.",
    phase: 2,
    tabs: [
      { slug: "", label: "All Students", phase: 2, built: true },
      { slug: "new-applications", label: "New Applications", phase: 2, built: true },
      { slug: "archived", label: "Archived", phase: 2, built: true },
      { slug: "add", label: "Add Student", phase: 2, built: true },
      { slug: "import", label: "Import", phase: 2, built: true },
    ],
  },
  {
    slug: "teachers",
    label: "Teachers",
    icon: GraduationCap,
    description: "Teacher records: joining date, courses and contact.",
    phase: 4,
    tabs: [
      { slug: "", label: "All Teachers", phase: 4, built: true },
      { slug: "add", label: "Add Teacher", phase: 4, built: true },
    ],
  },
  {
    slug: "classes",
    label: "Classes",
    icon: Presentation,
    description: "Classes, the weekly routine and rooms.",
    phase: 4,
    tabs: [
      { slug: "", label: "Classes", phase: 4, built: true },
      { slug: "routine", label: "Routine", phase: 4, built: true },
      { slug: "rooms", label: "Rooms", phase: 4, built: true },
    ],
  },
  {
    slug: "attendance",
    label: "Attendance",
    icon: CalendarCheck,
    description: "Take attendance and follow up on absences.",
    phase: 4,
    tabs: [
      { slug: "", label: "Take Attendance", phase: 4, built: true },
      { slug: "records", label: "Attendance Records", phase: 4, built: true },
      { slug: "alerts", label: "Alerts", phase: 4, built: true },
    ],
  },
  {
    slug: "billing",
    label: "Billing",
    icon: Receipt,
    description: "Monthly bills, payments and receipts.",
    phase: 3,
    tabs: [
      { slug: "", label: "Student Billing", phase: 3, built: true },
      { slug: "families", label: "Families", phase: 3, built: true },
      { slug: "payments", label: "Payments", phase: 3, built: true },
      { slug: "unpaid-months", label: "Unpaid Months", phase: 3, built: true },
      { slug: "receipts", label: "Receipts", phase: 3, built: true },
    ],
  },
  {
    slug: "scholarships",
    label: "Scholarships",
    icon: HandCoins,
    description: "Scholarship coupons, Zakat and special discounts.",
    phase: 2,
    tabs: [
      { slug: "", label: "Coupons", phase: 2, built: true },
      { slug: "new", label: "New Coupon", phase: 2, built: true },
      { slug: "ledger", label: "Discount Ledger", phase: 3, built: true },
      { slug: "students", label: "Zakat & Discount Students", phase: 3, built: true },
    ],
  },
  {
    slug: "reports",
    label: "Reports",
    icon: ChartColumn,
    description: "Student, money, enrollment and attendance reports.",
    phase: 3,
    tabs: [
      { slug: "", label: "Students", phase: 3, built: true },
      { slug: "admission", label: "Admission", phase: 3, built: true },
      { slug: "transport", label: "Transport", phase: 3, built: true },
      { slug: "payments", label: "Payments", phase: 3, built: true },
      { slug: "collections", label: "Collections by method", phase: 3, built: true },
      { slug: "reconciliation", label: "Reconciliation", phase: 3, built: true },
      { slug: "outstanding", label: "Outstanding", phase: 3, built: true },
      { slug: "not-set-up", label: "Not set up", phase: 3, built: true },
      { slug: "discounts", label: "Discounts", phase: 3, built: true },
      { slug: "enrollment", label: "Enrollment", phase: 4, built: true },
      { slug: "attendance", label: "Attendance", phase: 4, built: true },
      { slug: "teachers", label: "Teachers", phase: 4, built: true },
    ],
  },
  {
    slug: "notifications",
    label: "Notifications",
    icon: Bell,
    description: "In-app notifications for the admin team.",
    phase: 2,
    tabs: [
      { slug: "", label: "All", phase: 2, built: true },
      { slug: "settings", label: "Settings", phase: 4, built: true },
    ],
  },
  {
    slug: "settings",
    label: "Settings",
    icon: Settings,
    description: "School details, fees, admins and system settings.",
    phase: 1,
    tabs: [
      { slug: "organization", label: "Organization", phase: 1, built: true },
      { slug: "courses-fees", label: "Courses & Fees", phase: 1, built: true },
      { slug: "enrollment-form", label: "Enrollment Form", phase: 4, built: true },
      { slug: "billing", label: "Billing", phase: 3, built: true },
      { slug: "users", label: "Users & Roles", phase: 1, built: true },
      { slug: "notifications", label: "Notifications", phase: 4, built: true },
      { slug: "backup", label: "Backup", phase: 4, built: true },
      { slug: "audit-log", label: "Audit Log", phase: 1, built: true },
    ],
  },
];

export function sectionHref(section: NavSection): string {
  const first = section.tabs[0];
  if (!first) return `/${section.slug}`;
  return tabHref(section, first);
}

export function tabHref(section: NavSection, tab: NavTab): string {
  return tab.slug ? `/${section.slug}/${tab.slug}` : `/${section.slug}`;
}

export function findSection(slug: string): NavSection | undefined {
  return NAV.find((s) => s.slug === slug);
}

/** The section and tab for a pathname, for titles and active states. */
export function locate(pathname: string): { section?: NavSection; tab?: NavTab } {
  const [, sectionSlug = "", tabSlug = ""] = pathname.split("/");
  const section = findSection(sectionSlug);
  if (!section) return {};
  const tab =
    section.tabs.find((t) => t.slug === tabSlug) ??
    (tabSlug === "" ? section.tabs.find((t) => t.slug === "") : undefined);
  return { section, tab };
}
