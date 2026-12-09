"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { formatAdminChange } from "@/components/ui/format";

import {
  adminLoadErrorMessage,
  AdminRequestError,
  isUnauthorizedAdminError,
  type AdminLoadState,
  type AdminSession,
} from "../use-admin-session";
import type {
  AdminCatalogEntity,
  AdminCatalogSnapshot,
  CreateArtistInput,
  CreateArtistLinkInput,
  CreateEventInput,
  CreateVenueInput,
  CreateVenueSignalInput,
  UpdateArtistInput,
  UpdateArtistLinkInput,
  UpdateEventInput,
  UpdateVenueInput,
  UpdateVenueSignalInput,
} from "./types";

const emptySnapshot: AdminCatalogSnapshot = {
  venues: [],
  artists: [],
  events: [],
  sources: [],
};

// A missing list is an empty list, so a terse reply can never crash a view.
function normalizeSnapshot(
  body: Partial<AdminCatalogSnapshot> | null | undefined,
): AdminCatalogSnapshot {
  return {
    venues: body?.venues ?? [],
    artists: body?.artists ?? [],
    events: body?.events ?? [],
    sources: body?.sources ?? [],
  };
}

export function useAdminCatalog(session: AdminSession) {
  const {
    ready,
    adminHeaders,
    announce,
    reportLoadFailure,
    reportActionFailure,
    registerLoader,
    sessionKey,
  } = session;

  const [snapshot, setSnapshot] = useState<AdminCatalogSnapshot>(emptySnapshot);
  const [catalogState, setCatalogState] = useState<AdminLoadState>({
    status: "loading",
  });
  const catalogLoaded = catalogState.status === "ready";
  const catalogLoadedRef = useRef(catalogLoaded);
  const retryingRef = useRef(false);
  const sessionKeyRef = useRef(sessionKey);
  useEffect(() => {
    catalogLoadedRef.current = catalogLoaded;
  }, [catalogLoaded]);
  useEffect(() => {
    sessionKeyRef.current = sessionKey;
    retryingRef.current = false;
  }, [sessionKey]);

  // Lock starts over: drop the old records and counts during render so they
  // never flash for the next session.
  const [loadedKey, setLoadedKey] = useState(sessionKey);
  if (loadedKey !== sessionKey) {
    setLoadedKey(sessionKey);
    setSnapshot(emptySnapshot);
    setCatalogState({ status: "loading" });
  }

  const artistLinks = useMemo(
    () => snapshot.artists.flatMap((artist) => artist.links),
    [snapshot.artists],
  );
  const venueSignals = useMemo(
    () => snapshot.venues.flatMap((venue) => venue.signals),
    [snapshot.venues],
  );

  const readCatalog = useCallback(
    async (secret?: string) => {
      let response: Response;
      try {
        response = await fetch("/api/admin/catalog?city=chicago", {
          headers: adminHeaders(secret),
        });
      } catch {
        throw new AdminRequestError(0, "Admin catalog unavailable");
      }
      let body: (Partial<AdminCatalogSnapshot> & { error?: string }) | null =
        null;
      try {
        body = (await response.json()) as Partial<AdminCatalogSnapshot> & {
          error?: string;
        };
      } catch {
        body = null;
      }
      if (!response.ok) {
        throw new AdminRequestError(
          response.status,
          body?.error ?? "Admin catalog unavailable",
        );
      }
      return normalizeSnapshot(body);
    },
    [adminHeaders],
  );

  // A reply from a session that has since been locked is dropped instead of
  // repopulating the counts.
  const loadCatalog = useCallback(
    async (secret?: string) => {
      const key = sessionKeyRef.current;
      try {
        const body = await readCatalog(secret);
        if (sessionKeyRef.current !== key) return;
        setSnapshot(body);
        setCatalogState({ status: "ready" });
      } catch (error: unknown) {
        if (
          sessionKeyRef.current === key &&
          !catalogLoadedRef.current &&
          !isUnauthorizedAdminError(error)
        ) {
          setCatalogState({
            status: "error",
            message: adminLoadErrorMessage(error, "Admin catalog unavailable"),
            retrying: false,
          });
        }
        throw error;
      }
    },
    [readCatalog],
  );

  useEffect(() => registerLoader(loadCatalog), [loadCatalog, registerLoader]);

  useEffect(() => {
    if (!ready) return;
    let active = true;

    void readCatalog()
      .then((body) => {
        if (!active) return;
        setSnapshot(body);
        setCatalogState({ status: "ready" });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (isUnauthorizedAdminError(error)) {
          reportLoadFailure(error);
          return;
        }
        setCatalogState({
          status: "error",
          message: adminLoadErrorMessage(error, "Admin catalog unavailable"),
          retrying: false,
        });
      });

    return () => {
      active = false;
    };
  }, [readCatalog, ready, reportLoadFailure, sessionKey]);

  const retryCatalog = useCallback(async (): Promise<boolean> => {
    if (retryingRef.current) return false;
    retryingRef.current = true;
    const key = sessionKeyRef.current;
    setCatalogState((current) =>
      current.status === "error" ? { ...current, retrying: true } : current,
    );
    try {
      const body = await readCatalog();
      if (sessionKeyRef.current !== key) return false;
      setSnapshot(body);
      setCatalogState({ status: "ready" });
      return true;
    } catch (error: unknown) {
      if (sessionKeyRef.current !== key) return false;
      if (isUnauthorizedAdminError(error)) {
        setCatalogState({ status: "loading" });
        reportLoadFailure(error);
        return false;
      }
      setCatalogState({
        status: "error",
        message: adminLoadErrorMessage(error, "Admin catalog unavailable"),
        retrying: false,
      });
      return false;
    } finally {
      if (sessionKeyRef.current === key) {
        retryingRef.current = false;
      }
    }
  }, [readCatalog, reportLoadFailure]);

  const mutate = useCallback(
    async (
      method: "DELETE" | "PATCH" | "POST",
      entity: AdminCatalogEntity,
      input: unknown,
      id?: string,
    ) => {
      const change = formatAdminChange(
        entity,
        method === "DELETE" ? "delete" : "save",
      );
      const key = sessionKeyRef.current;
      announce(change.pending);
      const { response, body } = await fetch("/api/admin/catalog", {
        method,
        headers: { "Content-Type": "application/json", ...adminHeaders() },
        body: JSON.stringify({ entity, id, input }),
      })
        .then(async (response) => ({
          response,
          body: (await response.json()) as { error?: string },
        }))
        .catch(() => {
          throw new AdminRequestError(0, change.failed);
        });
      if (!response.ok) {
        throw new AdminRequestError(response.status, body.error ?? change.failed);
      }
      // The change has landed. A failed reload must not read as a failed
      // change, or the maintainer would send it again.
      const reloadError = await loadCatalog().then(
        () => null,
        (error: unknown) => error,
      );
      if (sessionKeyRef.current !== key) return;
      if (reloadError === null) {
        announce(change.done);
        return;
      }
      // Still locks on a refused reload, but says the change was saved.
      const message = `${change.done}, but the list could not be reloaded. Reload the page to see the change.`;
      reportActionFailure(
        isUnauthorizedAdminError(reloadError)
          ? new AdminRequestError(401, message)
          : new Error(message),
        message,
      );
    },
    [adminHeaders, announce, loadCatalog, reportActionFailure],
  );

  const runMutation = useCallback(
    async (action: () => Promise<void>): Promise<boolean> => {
      const key = sessionKeyRef.current;
      try {
        await action();
        return true;
      } catch (error) {
        // A view that has gone (Lock) no longer speaks for the session.
        if (sessionKeyRef.current === key) {
          reportActionFailure(error, "Admin change failed");
        }
        return false;
      }
    },
    [reportActionFailure],
  );

  const createVenue = useCallback(
    (input: CreateVenueInput) =>
      runMutation(() => mutate("POST", "venue", input)),
    [mutate, runMutation],
  );

  const updateVenue = useCallback(
    (id: string, input: UpdateVenueInput) =>
      runMutation(
        () => mutate("PATCH", "venue", input, id),
      ),
    [mutate, runMutation],
  );

  const deleteVenue = useCallback(
    (id: string) =>
      runMutation(
        () => mutate("DELETE", "venue", undefined, id),
      ),
    [mutate, runMutation],
  );

  const createArtist = useCallback(
    (input: CreateArtistInput) =>
      runMutation(
        () => mutate("POST", "artist", input),
      ),
    [mutate, runMutation],
  );

  const updateArtist = useCallback(
    (id: string, input: UpdateArtistInput) =>
      runMutation(
        () => mutate("PATCH", "artist", input, id),
      ),
    [mutate, runMutation],
  );

  const deleteArtist = useCallback(
    (id: string) =>
      runMutation(
        () => mutate("DELETE", "artist", undefined, id),
      ),
    [mutate, runMutation],
  );

  const createEvent = useCallback(
    (input: CreateEventInput) =>
      runMutation(() => mutate("POST", "event", input)),
    [mutate, runMutation],
  );

  const updateEvent = useCallback(
    (id: string, input: UpdateEventInput) =>
      runMutation(
        () => mutate("PATCH", "event", input, id),
      ),
    [mutate, runMutation],
  );

  const deleteEvent = useCallback(
    (id: string) =>
      runMutation(
        () => mutate("DELETE", "event", undefined, id),
      ),
    [mutate, runMutation],
  );

  const createArtistLink = useCallback(
    (input: CreateArtistLinkInput) =>
      runMutation(
        () => mutate("POST", "artistLink", input),
      ),
    [mutate, runMutation],
  );

  const updateArtistLink = useCallback(
    (id: string, input: UpdateArtistLinkInput) =>
      runMutation(
        () => mutate("PATCH", "artistLink", input, id),
      ),
    [mutate, runMutation],
  );

  const deleteArtistLink = useCallback(
    (id: string) =>
      runMutation(
        () => mutate("DELETE", "artistLink", undefined, id),
      ),
    [mutate, runMutation],
  );

  const createVenueSignal = useCallback(
    (input: CreateVenueSignalInput) =>
      runMutation(
        () => mutate("POST", "venueSignal", input),
      ),
    [mutate, runMutation],
  );

  const updateVenueSignal = useCallback(
    (id: string, input: UpdateVenueSignalInput) =>
      runMutation(
        () => mutate("PATCH", "venueSignal", input, id),
      ),
    [mutate, runMutation],
  );

  const deleteVenueSignal = useCallback(
    (id: string) =>
      runMutation(
        () => mutate("DELETE", "venueSignal", undefined, id),
      ),
    [mutate, runMutation],
  );

  return {
    snapshot,
    catalogState,
    catalogLoaded,
    artistLinks,
    venueSignals,
    loadCatalog,
    retryCatalog,
    createVenue,
    updateVenue,
    deleteVenue,
    createArtist,
    updateArtist,
    deleteArtist,
    createEvent,
    updateEvent,
    deleteEvent,
    createArtistLink,
    updateArtistLink,
    deleteArtistLink,
    createVenueSignal,
    updateVenueSignal,
    deleteVenueSignal,
  };
}
