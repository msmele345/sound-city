"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

const adminRoutes = [
  { label: "Catalog", href: "/admin", match: "exact" },
  { label: "Sources", href: "/admin/sources", match: "prefix" },
] as const;

function isCurrentPath(
  pathname: string,
  route: (typeof adminRoutes)[number],
) {
  return route.match === "exact"
    ? pathname === route.href
    : pathname === route.href || pathname.startsWith(`${route.href}/`);
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const seenPath = useRef<string | null>(null);

  useEffect(() => {
    if (seenPath.current === null) {
      seenPath.current = pathname;
      return;
    }
    if (seenPath.current === pathname) return;
    seenPath.current = pathname;
    document.querySelector<HTMLElement>("#content h1")?.focus();
  }, [pathname]);

  return (
    <div className="relative z-10 mx-auto w-full max-w-[78rem] px-5 py-8 sm:px-8 lg:px-12">
      <a href="#content" className="sr-only">
        Skip to content
      </a>

      <header className="rise border-b-2 border-rule-strong pb-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className="font-display text-2xl uppercase leading-none tracking-[0.005em] text-ink sm:text-3xl">
              Sound City
            </p>
            <p className="font-mono text-label uppercase tracking-[0.22em] text-signal">
              / Admin
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex min-h-9 items-center font-mono text-label uppercase tracking-[0.2em] text-ink-faint underline decoration-rule-strong underline-offset-4 transition-colors duration-150 pointer-coarse:min-h-11 hover:text-ink"
          >
            Back to dashboard
          </Link>
        </div>
      </header>

      <nav
        aria-label="Admin navigation"
        className="sticky top-0 z-30 mt-6 border-b border-rule bg-bg"
      >
        <div
          className="rise flex flex-wrap font-mono text-label uppercase tracking-[0.2em]"
          style={{ animationDelay: "70ms" }}
        >
          {adminRoutes.map((route, i) => {
            const current = isCurrentPath(pathname, route);
            return (
              <Link
                key={route.label}
                href={route.href}
                aria-current={current ? "page" : undefined}
                className={`relative flex min-h-9 min-w-0 items-center gap-x-1.5 border-r border-rule px-3 py-3 pointer-coarse:min-h-11 transition-colors duration-150 hover:bg-panel hover:text-signal focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-signal sm:px-4 ${
                  current ? "bg-panel text-signal" : "text-ink-dim"
                }`}
              >
                <span className="text-ink-faint">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span>{route.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <main
        id="content"
        tabIndex={-1}
        className="mt-10 min-w-0 scroll-mt-24 outline-none"
      >
        {children}
      </main>
    </div>
  );
}
