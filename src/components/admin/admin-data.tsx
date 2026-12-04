"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";

import { useAdminCatalog } from "./catalog/use-admin-catalog";
import { useAdminSources } from "./sources/use-admin-sources";
import type { AdminSession } from "./use-admin-session";

// One shell, one copy of each dataset. The masthead, the nav badge, and every
// view read the same hooks, so a route change never re-fetches.
type AdminData = {
  catalog: ReturnType<typeof useAdminCatalog>;
  sources: ReturnType<typeof useAdminSources>;
};

const AdminDataContext = createContext<AdminData | null>(null);

export function AdminDataProvider({
  session,
  children,
}: {
  session: AdminSession;
  children: ReactNode;
}) {
  const catalog = useAdminCatalog(session);
  const sources = useAdminSources(session);

  return (
    <AdminDataContext.Provider value={{ catalog, sources }}>
      {children}
    </AdminDataContext.Provider>
  );
}

function useAdminData() {
  const data = useContext(AdminDataContext);
  if (!data) {
    throw new Error("Admin data must render inside AdminShell");
  }
  return data;
}

export function useAdminCatalogData() {
  return useAdminData().catalog;
}

export function useAdminSourcesData() {
  return useAdminData().sources;
}

/** Which datasets have finished their first successful load. */
export function useAdminLoadStatus() {
  const { catalog, sources } = useAdminData();
  return {
    catalogLoaded: catalog.catalogLoaded,
    sourcesLoaded: sources.sourcesLoaded,
    refreshLoaded: sources.refreshLoaded,
  };
}

export type AdminCounts = {
  /** Null while the catalog is loading or its first load failed. */
  catalogRecords: number | null;
  /** Null while source targets are loading or their first load failed. */
  enabledSources: number | null;
  /** Null while refresh review data is loading or its first load failed. */
  pendingReviews: number | null;
};

export function useAdminCounts(): AdminCounts {
  const { catalog, sources } = useAdminData();

  return useMemo(
    () => ({
      // Provenance entries are pages behind a record, not records.
      catalogRecords: catalog.catalogLoaded
        ? catalog.snapshot.venues.length +
          catalog.snapshot.artists.length +
          catalog.snapshot.events.length +
          catalog.artistLinks.length +
          catalog.venueSignals.length
        : null,
      enabledSources: sources.sourcesLoaded
        ? sources.snapshot.targets.filter((target) => target.enabled).length
        : null,
      pendingReviews: sources.refreshLoaded
        ? sources.refreshSnapshot.reviewItems.filter(
            (item) => item.status === "pending",
          ).length
        : null,
    }),
    [catalog, sources],
  );
}
