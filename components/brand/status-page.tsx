import type { ReactNode } from "react";
import { Logo } from "./logo";

/** Full-page message with the logo: 404 and error pages outside the admin shell. */
export function StatusPage({
  code,
  title,
  body,
  actions,
}: {
  code?: string;
  title: string;
  body: ReactNode;
  actions: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-[440px] flex-col items-center text-center">
        <Logo size={88} />
        <p className="mt-3 text-small text-gray-600">Darul-Arqam Islamic School &amp; Culture Center</p>
        <div className="mt-6 w-full rounded-md border border-gray-200 bg-white p-6 shadow-sm">
          {code ? <p className="text-caption text-gray-500 tabular">{code}</p> : null}
          <h1 className="text-h2 text-gray-900">{title}</h1>
          <div className="mt-2 text-body text-gray-600">{body}</div>
          <div className="mt-5 flex flex-wrap justify-center gap-2">{actions}</div>
        </div>
      </div>
    </main>
  );
}
