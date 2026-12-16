"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { LoadingRows } from "@/components/ui/loading-rows";

import { CatalogProvider, useCatalogData } from "./catalog-context";
import { LightRig } from "./rig/light-rig";
import { useLights } from "./rig/use-lights";
import {
  PersonalizationProvider,
  usePersonalizationData,
} from "./personalization-context";
import { StyleFilterProvider, useStyleFilter } from "./style-filter-context";
import { readHashTargetId } from "./use-hash-anchor";

const nav = [
  { label: "For You", href: "/" },
  { label: "Events", href: "/events" },
  { label: "Artists", href: "/artists" },
  { label: "Venues", href: "/venues" },
  { label: "Saved", href: "/saved" },
];

function catalogCounts(
  events: { length: number },
  venues: { neighborhood: string }[],
) {
  const neighborhoods = new Set(
    venues
      .map((venue) => venue.neighborhood.trim())
      .filter((neighborhood) => neighborhood.length > 0),
  );
  return [
    { value: String(events.length).padStart(2, "0"), label: "Events" },
    { value: String(venues.length).padStart(2, "0"), label: "Venues" },
    {
      value: String(neighborhoods.size).padStart(2, "0"),
      label: "Neighborhoods",
    },
  ];
}

function ManifestReadout({
  align = "start",
  compact = false,
}: {
  align?: "start" | "end";
  compact?: boolean;
}) {
  const { feed, venueDirectory } = useCatalogData();
  if (feed.status !== "ready" || venueDirectory.status !== "ready") {
    return null;
  }

  const counts = catalogCounts(feed.events, venueDirectory.venues);

  return (
    <div className={align === "end" ? "shrink-0 lg:text-right" : "shrink-0"}>
      {compact ? null : (
        <p className="font-mono text-label uppercase tracking-[0.22em] text-ink-faint">
          CHI&middot;HT / VOL.01
        </p>
      )}
      <dl
        className={`flex gap-5 ${compact ? "" : "mt-3 gap-6"} ${
          align === "end" ? "lg:justify-end" : ""
        }`}
      >
        {counts.map((item) => (
          <div key={item.label}>
            <dd
              className={`font-mono font-semibold tabular-nums text-ink ${
                compact ? "text-xl leading-none" : "text-2xl"
              }`}
            >
              {item.value}
            </dd>
            <dt
              className={`font-mono text-label uppercase tracking-[0.16em] text-ink-faint ${
                compact ? "mt-1" : ""
              }`}
            >
              {item.label}
            </dt>
          </div>
        ))}
      </dl>
    </div>
  );
}

function LightsButton() {
  const { on, setOn } = useLights();
  return (
    <Button
      variant={on ? "pressed" : "quiet"}
      aria-pressed={on}
      onClick={() => setOn(!on)}
    >
      Lights
    </Button>
  );
}

function LargeMasthead() {
  return (
    <header id="dashboard" data-rig-stage className="rise scroll-mt-6 border-b-2 border-rule-strong pb-7">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="font-mono text-label uppercase tracking-[0.34em] text-signal">
            Chicago / House + Techno
          </p>
          <h1
            data-rig-zone="wordmark"
            className="mt-3 font-display text-[clamp(3.5rem,13vw,8.5rem)] uppercase leading-[0.82] tracking-[0.005em] text-ink"
          >
            Sound City
          </h1>
        </div>
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4 lg:justify-end">
          <LightsButton />
          <ManifestReadout align="end" />
        </div>
      </div>
      {/* Hazard-tape mark — one deliberate brand stripe, not decoration. */}
      <div
        aria-hidden
        data-rig-zone="stripe"
        className="mt-6 h-2"
        style={{
          background:
            "repeating-linear-gradient(135deg, var(--color-signal) 0 14px, transparent 14px 28px)",
        }}
      />
    </header>
  );
}

function CompactMasthead() {
  return (
    <header className="rise border-b-2 border-rule-strong pb-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="font-display text-4xl uppercase leading-none tracking-[0.005em] text-ink sm:text-5xl">
            Sound City
          </h1>
          <p className="font-mono text-label uppercase tracking-[0.22em] text-signal">
            Chicago / House + Techno
          </p>
        </div>
        <ManifestReadout compact />
      </div>
    </header>
  );
}

function ActionStatus() {
  const pathname = usePathname();
  const { notice, clearNotice } = usePersonalizationData();
  const seenPath = useRef(pathname);

  useEffect(() => {
    if (seenPath.current === pathname) return;
    seenPath.current = pathname;
    clearNotice();
  }, [clearNotice, pathname]);

  return (
    <div
      role="status"
      className="font-mono text-label uppercase tracking-[0.14em] text-ink"
    >
      {notice ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule py-3">
          <p>{notice.message}</p>
          {notice.undo ? (
            <Button variant="quiet" onClick={notice.undo}>
              Undo
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function viewHeadingId(pathname: string) {
  if (pathname === "/events" || pathname.startsWith("/events/")) {
    return "latest-heading";
  }
  if (pathname === "/artists" || pathname.startsWith("/artists/")) {
    return "artists-showcase-heading";
  }
  if (pathname === "/venues" || pathname.startsWith("/venues/")) {
    return "venue-heading";
  }
  if (pathname === "/saved" || pathname.startsWith("/saved/")) {
    return "saved-heading";
  }
  return "recommended-heading";
}

function isCurrentPath(pathname: string, href: string) {
  const path = href.split("?")[0] ?? href;
  if (!path || path.startsWith("#")) {
    return false;
  }
  if (path === "/") {
    return pathname === "/";
  }
  return pathname === path || pathname.startsWith(`${path}/`);
}

/** The style filter is only visible on these views, so only they carry it. */
const styleFilterRoutes = ["/events", "/artists"];

function hrefWithStyle(href: string, pathname: string, activeStyle: string) {
  if (
    activeStyle !== "all" &&
    styleFilterRoutes.includes(pathname) &&
    styleFilterRoutes.includes(href)
  ) {
    return `${href}?${new URLSearchParams({ style: activeStyle })}`;
  }
  return href;
}

function NavLinks({ activeStyle }: { activeStyle: string }) {
  const pathname = usePathname();
  const { actions } = usePersonalizationData();
  const savedCount = String(actions.savedEventIds.length).padStart(2, "0");

  return (
    <nav
      aria-label="Primary navigation"
      className="sticky top-0 z-30 mt-6 border-b border-rule bg-bg"
    >
      <div
        className="rise grid grid-cols-2 font-mono text-label uppercase tracking-[0.2em] sm:flex sm:flex-wrap sm:items-stretch"
        style={{ animationDelay: "70ms" }}
      >
        {nav.map((item, i) => {
          const href = hrefWithStyle(item.href, pathname, activeStyle);
          const current = isCurrentPath(pathname, href);
          return (
            <Link
              key={item.label}
              href={href}
              aria-current={current ? "page" : undefined}
              className={`relative flex min-h-9 min-w-0 items-center gap-x-1.5 border-r border-rule px-3 py-3 pointer-coarse:min-h-11 transition-colors duration-150 hover:bg-panel hover:text-signal focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-signal sm:px-4 ${
                item.href === "/saved" ? "col-span-2 sm:col-auto" : ""
              } ${current ? "bg-panel text-signal" : "text-ink-dim"}`}
            >
              <span className="text-ink-faint">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span>{item.label}</span>
              {item.href === "/saved" ? (
                <span>{savedCount}</span>
              ) : null}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function StyleAwareNav() {
  const { activeStyle } = useStyleFilter();
  return <NavLinks activeStyle={activeStyle} />;
}

export function PublicShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const seenPath = useRef<string | null>(null);

  useEffect(() => {
    if (seenPath.current === null) {
      seenPath.current = pathname;
      return;
    }
    if (seenPath.current === pathname) return;
    seenPath.current = pathname;
    const hashId = readHashTargetId();
    if (hashId) {
      const target = document.getElementById(hashId);
      if (target instanceof HTMLElement) {
        target.focus({ preventScroll: true });
        if (typeof target.scrollIntoView === "function") {
          target.scrollIntoView();
        }
      }
      return;
    }
    const heading = document.getElementById(viewHeadingId(pathname));
    if (heading instanceof HTMLElement) heading.focus();
  }, [pathname]);

  const isForYou = pathname === "/";

  return (
    <CatalogProvider>
      <PersonalizationProvider>
        {isForYou ? <LightRig /> : null}
        <div
          data-rig-column
          className="relative z-10 mx-auto w-full max-w-[78rem] px-5 py-8 sm:px-8 lg:px-12"
        >
          <a href="#content" className="sr-only">
            Skip to content
          </a>
          {isForYou ? (
            <>
              {/* Fly space: headroom where the rig hangs, on first paint so hydration never shifts layout. */}
              <div
                aria-hidden
                data-rig-zone="open"
                data-rig-stage
                className="h-[min(32vh,260px)] lg:h-[min(42vh,400px)]"
              />
              <LargeMasthead />
            </>
          ) : (
            <CompactMasthead />
          )}

          <Suspense fallback={<NavLinks activeStyle="all" />}>
            <StyleFilterProvider>
              <StyleAwareNav />
            </StyleFilterProvider>
          </Suspense>

          <ActionStatus />

          <main id="content" tabIndex={-1} className="mt-10 min-w-0 scroll-mt-24 outline-none">
            <Suspense
              fallback={<LoadingRows label="Loading view" variant="feed" />}
            >
              <StyleFilterProvider>{children}</StyleFilterProvider>
            </Suspense>
          </main>

          <footer className="mt-12 flex flex-col items-start gap-3 border-t-2 border-rule-strong pt-4 font-mono text-label uppercase tracking-[0.2em] text-ink-faint sm:flex-row sm:items-center sm:justify-between">
            <span>Source-verified &middot; Chicago underground</span>
            <a
              href="/admin"
              className="inline-flex min-h-9 items-center transition-colors duration-150 pointer-coarse:min-h-11 hover:text-ink"
            >
              Admin
            </a>
            <span>End of manifest</span>
          </footer>
        </div>
      </PersonalizationProvider>
    </CatalogProvider>
  );
}
