"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  AdminRequestError,
  isUnauthorizedAdminError,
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

export function useAdminCatalog(session: AdminSession) {
  const { adminSecret, adminHeaders, saveSecret, markLocked, markUnlocked } =
    session;

  const [snapshot, setSnapshot] = useState<AdminCatalogSnapshot>(emptySnapshot);
  const [status, setStatus] = useState("Loading admin catalog");

  const artistLinks = useMemo(
    () => snapshot.artists.flatMap((artist) => artist.links),
    [snapshot.artists],
  );
  const venueSignals = useMemo(
    () => snapshot.venues.flatMap((venue) => venue.signals),
    [snapshot.venues],
  );

  const readCatalog = useCallback(
    async (secret = adminSecret) => {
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
    [adminHeaders, adminSecret],
  );

  const loadCatalog = useCallback(
    async (secret = adminSecret) => {
      try {
        const body = await readCatalog(secret);
        setSnapshot(body);
        setStatus("Admin catalog ready");
        markUnlocked();
      } catch (error) {
        if (isUnauthorizedAdminError(error)) {
          markLocked();
        }
        throw error;
      }
    },
    [adminSecret, markLocked, markUnlocked, readCatalog],
  );

  useEffect(() => {
    let active = true;

    void readCatalog(adminSecret)
      .then((body) => {
        if (active) {
          setSnapshot(body);
          setStatus("Admin catalog ready");
          markUnlocked();
        }
      })
      .catch((error: unknown) => {
        if (active) {
          if (isUnauthorizedAdminError(error)) {
            markLocked();
          }
          setStatus(
            error instanceof Error ? error.message : "Admin catalog failed",
          );
        }
      });

    return () => {
      active = false;
    };
  }, [adminSecret, markLocked, markUnlocked, readCatalog]);

  const mutate = useCallback(
    async (
      method: "DELETE" | "PATCH" | "POST",
      entity: AdminCatalogEntity,
      input: unknown,
      id?: string,
    ) => {
      const response = await fetch("/api/admin/catalog", {
        method,
        headers: { "Content-Type": "application/json", ...adminHeaders() },
        body: JSON.stringify({ entity, id, input }),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        if (response.status === 401) {
          markLocked();
        }
        throw new Error(body.error ?? "Admin mutation failed");
      }
      setStatus(`${entity} saved`);
      await loadCatalog();
    },
    [adminHeaders, loadCatalog, markLocked],
  );

  const runMutation = useCallback(
    async (
      action: () => Promise<void>,
      fallbackMessage: string,
    ): Promise<boolean> => {
      try {
        await action();
        return true;
      } catch (error) {
        setStatus(error instanceof Error ? error.message : fallbackMessage);
        return false;
      }
    },
    [],
  );

  const unlock = useCallback(
    async (secret: string) => {
      saveSecret(secret);
      setStatus("Checking admin secret");

      try {
        await loadCatalog(secret);
      } catch (error) {
        setStatus(
          error instanceof Error ? error.message : "Admin secret failed",
        );
      }
    },
    [loadCatalog, saveSecret],
  );

  const createVenue = useCallback(
    (input: CreateVenueInput) =>
      runMutation(() => mutate("POST", "venue", input), "Admin mutation failed"),
    [mutate, runMutation],
  );

  const updateVenue = useCallback(
    (id: string, input: UpdateVenueInput) =>
      runMutation(
        () => mutate("PATCH", "venue", input, id),
        "Admin mutation failed",
      ),
    [mutate, runMutation],
  );

  const deleteVenue = useCallback(
    (id: string) =>
      runMutation(
        () => mutate("DELETE", "venue", undefined, id),
        "Admin deletion failed",
      ),
    [mutate, runMutation],
  );

  const createArtist = useCallback(
    (input: CreateArtistInput) =>
      runMutation(
        () => mutate("POST", "artist", input),
        "Admin mutation failed",
      ),
    [mutate, runMutation],
  );

  const updateArtist = useCallback(
    (id: string, input: UpdateArtistInput) =>
      runMutation(
        () => mutate("PATCH", "artist", input, id),
        "Admin mutation failed",
      ),
    [mutate, runMutation],
  );

  const deleteArtist = useCallback(
    (id: string) =>
      runMutation(
        () => mutate("DELETE", "artist", undefined, id),
        "Admin deletion failed",
      ),
    [mutate, runMutation],
  );

  const createEvent = useCallback(
    (input: CreateEventInput) =>
      runMutation(() => mutate("POST", "event", input), "Admin mutation failed"),
    [mutate, runMutation],
  );

  const updateEvent = useCallback(
    (id: string, input: UpdateEventInput) =>
      runMutation(
        () => mutate("PATCH", "event", input, id),
        "Admin mutation failed",
      ),
    [mutate, runMutation],
  );

  const deleteEvent = useCallback(
    (id: string) =>
      runMutation(
        () => mutate("DELETE", "event", undefined, id),
        "Admin deletion failed",
      ),
    [mutate, runMutation],
  );

  const createArtistLink = useCallback(
    (input: CreateArtistLinkInput) =>
      runMutation(
        () => mutate("POST", "artistLink", input),
        "Admin mutation failed",
      ),
    [mutate, runMutation],
  );

  const updateArtistLink = useCallback(
    (id: string, input: UpdateArtistLinkInput) =>
      runMutation(
        () => mutate("PATCH", "artistLink", input, id),
        "Admin mutation failed",
      ),
    [mutate, runMutation],
  );

  const deleteArtistLink = useCallback(
    (id: string) =>
      runMutation(
        () => mutate("DELETE", "artistLink", undefined, id),
        "Admin deletion failed",
      ),
    [mutate, runMutation],
  );

  const createVenueSignal = useCallback(
    (input: CreateVenueSignalInput) =>
      runMutation(
        () => mutate("POST", "venueSignal", input),
        "Admin mutation failed",
      ),
    [mutate, runMutation],
  );

  const updateVenueSignal = useCallback(
    (id: string, input: UpdateVenueSignalInput) =>
      runMutation(
        () => mutate("PATCH", "venueSignal", input, id),
        "Admin mutation failed",
      ),
    [mutate, runMutation],
  );

  const deleteVenueSignal = useCallback(
    (id: string) =>
      runMutation(
        () => mutate("DELETE", "venueSignal", undefined, id),
        "Admin deletion failed",
      ),
    [mutate, runMutation],
  );

  return {
    snapshot,
    artistLinks,
    venueSignals,
    status,
    loadCatalog,
    unlock,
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
