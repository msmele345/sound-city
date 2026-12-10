"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";

import {
  AdminDataProvider,
  useAdminCounts,
  useAdminLoadStatus,
} from "./admin-data";
import { Field } from "./form-primitives";
import {
  useAdminSessionState,
  type AdminSession,
} from "./use-admin-session";

const adminRoutes = [
  { label: "Catalog", href: "/admin" },
  { label: "Review Queue", href: "/admin/review" },
  { label: "Sources", href: "/admin/sources" },
] as const;

function isCurrentPath(pathname: string, href: string) {
  return href === "/admin"
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
}

// The first visible view heading: a locked view keeps its own heading hidden
// behind the shared unlock form.
function focusViewHeading() {
  const headings = document.querySelectorAll<HTMLElement>("#content h1");
  const visible = [...headings].find((heading) => !heading.closest("[hidden]"));
  if (!visible) return false;
  visible.focus();
  return true;
}

function focusViewHeadingWhenReady() {
  if (focusViewHeading()) return () => {};
  const content = document.getElementById("content");
  if (!content) return () => {};
  const observer = new MutationObserver(() => {
    if (focusViewHeading()) observer.disconnect();
  });
  observer.observe(content, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["hidden"],
  });
  return () => observer.disconnect();
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const session = useAdminSessionState();
  const seenPath = useRef<string | null>(null);

  useEffect(() => {
    if (seenPath.current === null) {
      seenPath.current = pathname;
      return;
    }
    if (seenPath.current === pathname) return;
    seenPath.current = pathname;
    return focusViewHeadingWhenReady();
  }, [pathname]);

  useEffect(() => {
    if (session.focusRequest > 0) return focusViewHeadingWhenReady();
  }, [session.focusRequest]);

  return (
    <AdminDataProvider session={session}>
      <AdminFrame pathname={pathname} session={session}>
        {children}
      </AdminFrame>
    </AdminDataProvider>
  );
}

function AdminFrame({
  pathname,
  session,
  children,
}: {
  pathname: string;
  session: AdminSession;
  children: ReactNode;
}) {
  const counts = useAdminCounts();
  const { ready, announce } = session;
  const { catalogLoaded, sourcesLoaded, refreshLoaded } = useAdminLoadStatus();
  const allLoaded = catalogLoaded && sourcesLoaded && refreshLoaded;

  // The shell owns the load, so it speaks for every dataset at once instead of
  // letting a dataset the current view does not use report first.
  useEffect(() => {
    if (ready && allLoaded) announce("Admin data ready");
  }, [allLoaded, ready, announce]);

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
        <AdminCounts counts={counts} />
      </header>

      <div className="sticky top-0 z-30 mt-6 border-b border-rule bg-bg">
        <nav aria-label="Admin navigation">
          <div
            className="rise flex flex-wrap font-mono text-label uppercase tracking-[0.2em]"
            style={{ animationDelay: "70ms" }}
          >
            {adminRoutes.map((route, i) => {
              const current = isCurrentPath(pathname, route.href);
              const pending =
                route.href === "/admin/review" ? counts.pendingReviews : null;
              const badgeLabel =
                pending === null
                  ? undefined
                  : `${route.label}, ${pending} pending review${
                      pending === 1 ? "" : "s"
                    }`;
              return (
                <Link
                  key={route.label}
                  href={route.href}
                  aria-label={badgeLabel}
                  aria-current={current ? "page" : undefined}
                  className={`relative flex min-h-9 min-w-0 items-center gap-x-1.5 border-r border-rule px-3 py-3 pointer-coarse:min-h-11 transition-colors duration-150 hover:bg-panel hover:text-signal focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-signal sm:px-4 ${
                    current ? "bg-panel text-signal" : "text-ink-dim"
                  }`}
                >
                  <span className="text-ink-faint">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span>{route.label}</span>
                  {pending === null ? null : (
                    <span aria-hidden="true" className="text-ink tabular-nums">
                      {pending}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </nav>

        <AdminMessages status={session.status} error={session.error} />
      </div>

      <main
        id="content"
        tabIndex={-1}
        className="mt-10 min-w-0 scroll-mt-24 outline-none"
      >
        {session.locked ? <AdminUnlock session={session} /> : null}
        <div key={session.sessionKey} hidden={session.locked}>
          {children}
        </div>
      </main>

      <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t-2 border-rule-strong pt-4 font-mono text-label uppercase tracking-[0.2em] text-ink-faint">
        <span>Maintainer tools &middot; Chicago</span>
        {session.hasSecret ? (
          <span className="flex flex-wrap items-center gap-3">
            <span>Secret stored for this session</span>
            <Button onClick={session.lock}>Lock</Button>
          </span>
        ) : null}
      </footer>
    </div>
  );
}

// A spec-sheet readout: rows that have no answer yet are left out, so a failed
// load never reads as zero.
function AdminCounts({
  counts,
}: {
  counts: ReturnType<typeof useAdminCounts>;
}) {
  const rows = [
    { label: "Catalog records", value: counts.catalogRecords },
    { label: "Enabled sources", value: counts.enabledSources },
    { label: "Pending reviews", value: counts.pendingReviews },
  ].filter(
    (row): row is { label: string; value: number } => row.value !== null,
  );

  if (rows.length === 0) return null;

  return (
    <ul
      aria-label="Live admin counts"
      className="mt-4 flex flex-wrap gap-x-8 gap-y-2 border-t border-rule pt-3"
    >
      {rows.map((row) => (
        <li
          key={row.label}
          aria-label={`${row.label}: ${row.value}`}
          className="flex items-baseline gap-2"
        >
          <span
            aria-hidden="true"
            className="font-mono text-label uppercase tracking-[0.2em] text-ink-faint"
          >
            {row.label}
          </span>
          <span aria-hidden="true" className="font-mono text-label text-ink tabular-nums">
            {row.value}
          </span>
        </li>
      ))}
    </ul>
  );
}

// Both regions stay mounted so screen readers pick up new messages. Routine
// progress is polite; only failures interrupt.
function AdminMessages({ status, error }: { status: string; error: string }) {
  return (
    <div className="font-sans text-meta">
      <p
        role="status"
        aria-label="Admin status"
        className="text-ink-dim [&:not(:empty)]:border-t [&:not(:empty)]:border-rule [&:not(:empty)]:py-2"
      >
        {status}
      </p>
      <p
        role="alert"
        aria-label="Admin error"
        className="text-ink [&:not(:empty)]:border-t [&:not(:empty)]:border-rule-strong [&:not(:empty)]:py-2"
      >
        {error ? (
          <>
            <span className="mr-2 font-mono text-label uppercase tracking-[0.16em] text-ink-faint">
              Error
            </span>
            {error}
          </>
        ) : null}
      </p>
    </div>
  );
}

function AdminUnlock({ session }: { session: AdminSession }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const { checking, unlock } = session;

  // The fieldset drops focus while checking; put the user back in the field.
  useEffect(() => {
    if (failedAttempts > 0) inputRef.current?.select();
  }, [failedAttempts]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const secret = String(
      new FormData(event.currentTarget).get("adminSecret") ?? "",
    );
    const unlocked = await unlock(secret);
    if (!unlocked) setFailedAttempts((attempts) => attempts + 1);
  }

  return (
    <section aria-labelledby="admin-unlock-heading" className="max-w-xl">
      <h1
        id="admin-unlock-heading"
        tabIndex={-1}
        className="scroll-mt-24 font-display text-4xl uppercase leading-[0.9] text-ink sm:text-5xl"
      >
        Admin locked
      </h1>
      <p className="mt-4 text-body text-ink-dim">
        This deployment is protected. Enter the maintainer secret once to open
        every admin view for this browser session.
      </p>
      <form
        aria-label="Unlock admin"
        className="mt-6 border-b border-rule pb-6"
        onSubmit={submit}
      >
        <fieldset disabled={checking} className="min-w-0">
          <Field
            label="Admin secret"
            name="adminSecret"
            type="password"
            autoComplete="current-password"
            inputRef={inputRef}
          />
          <div className="mt-4">
            <Button type="submit">Unlock admin</Button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
