"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { formatAdminChange } from "@/components/ui/format";

import { AdminRequestError, type AdminSession } from "../use-admin-session";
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

export function useAdminCatalog(session: AdminSession) {
  const {
    ready,
    adminHeaders,
    announce,
    reportLoadFailure,
    reportActionFailure,
    registerLoader,
  } = session;

  const [snapshot, setSnapshot] = useState<AdminCatalogSnapshot>(emptySnapshot);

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
      const response = await fetch("/api/admin/catalog?city=chicago", {
        headers: adminHeaders(secret),
      });
      const body = (await response.json()) as AdminCatalogSnapshot & {
        error?: string;
      };
      if (!response.ok) {
        throw new AdminRequestError(
          response.status,
          body.error ?? "Admin catalog unavailable",
        );
      }
      return body;
    },
    [adminHeaders],
  );

  const loadCatalog = useCallback(
    async (secret?: string) => {
      setSnapshot(await readCatalog(secret));
    },
    [readCatalog],
  );

  useEffect(() => registerLoader(loadCatalog), [loadCatalog, registerLoader]);

  useEffect(() => {
    if (!ready) return;
    let active = true;

    announce("Loading admin catalog");
    void readCatalog()
      .then((body) => {
        if (!active) return;
        setSnapshot(body);
        announce("Admin catalog ready");
      })
      .catch((error: unknown) => {
        if (active) reportLoadFailure(error, "Admin catalog unavailable");
      });

    return () => {
      active = false;
    };
  }, [announce, readCatalog, ready, reportLoadFailure]);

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
      await loadCatalog();
      announce(change.done);
    },
    [adminHeaders, announce, loadCatalog],
  );

  const runMutation = useCallback(
    async (action: () => Promise<void>): Promise<boolean> => {
      try {
        await action();
        return true;
      } catch (error) {
        reportActionFailure(error, "Admin change failed");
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
    artistLinks,
    venueSignals,
    loadCatalog,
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
