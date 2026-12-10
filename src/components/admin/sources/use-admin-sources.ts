"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  formatAdminChange,
  formatRefreshResult,
  type AdminChangeAction,
} from "@/components/ui/format";

import {
  adminLoadErrorMessage,
  AdminRequestError,
  isUnauthorizedAdminError,
  type AdminLoadState,
  type AdminSession,
} from "../use-admin-session";
import type {
  RefreshRunLogRecord,
  RefreshRunRecord,
  RefreshRunSnapshot,
  RefreshTargetOutcomeRecord,
  ReviewItemAction,
  ReviewItemRecord,
  ReviewItemRequest,
} from "../review/types";
import type {
  CreateSourceOwnerInput,
  CreateSourceTargetInput,
  SourceEntity,
  SourceSnapshot,
  SourceTargetRecord,
  SourceTargetToggleAction,
  UpdateSourceTargetInput,
} from "./types";

const emptySnapshot: SourceSnapshot = {
  owners: [],
  targets: [],
  healthByTarget: {},
};

const emptyRefreshSnapshot: RefreshRunSnapshot = {
  runs: [],
  logsByRun: {},
  outcomesByRun: {},
  reviewItems: [],
};

function normalizeSources(
  body: Partial<SourceSnapshot> | null | undefined,
): SourceSnapshot {
  return {
    owners: body?.owners ?? [],
    targets: body?.targets ?? [],
    healthByTarget: body?.healthByTarget ?? {},
  };
}

type ReviewItemWire = {
  method: "PATCH" | "POST";
  body: Record<string, unknown>;
};

function reviewItemWire(id: string, request: ReviewItemRequest): ReviewItemWire {
  switch (request.kind) {
    case "approve":
      return { method: "POST", body: { action: "approve", id } };
    case "accept-selected":
      return {
        method: "POST",
        body: { action: "approve", id, acceptedFields: request.acceptedFields },
      };
    case "approve-with-edits":
      return {
        method: "POST",
        body: { action: "approve", id, editedDraft: request.editedDraft },
      };
    case "reject":
      return {
        method: "POST",
        body: { action: "reject", id, reason: request.reason, notes: request.notes },
      };
    case "save-draft":
      return {
        method: "PATCH",
        body: { id, input: { normalizedDraft: request.normalizedDraft } },
      };
  }
}

function reviewItemCopy(request: ReviewItemRequest) {
  if (request.kind === "save-draft") {
    return {
      pending: "Saving draft",
      done: "Draft saved",
      failed: "Draft update failed",
    };
  }
  return formatAdminChange(
    "reviewItem",
    request.kind === "reject" ? "reject" : "approve",
  );
}

function shownBeforeReload(
  item: ReviewItemRecord,
  request: ReviewItemRequest,
): ReviewItemRecord {
  if (request.kind === "reject") {
    return {
      ...item,
      status: "rejected",
      rejectionReason: request.reason,
      reviewNotes: request.notes ?? null,
    };
  }
  return { ...item, status: "approved" };
}

export function useAdminSources(session: AdminSession) {
  const {
    ready,
    adminHeaders,
    announce,
    fail,
    reportLoadFailure,
    reportActionFailure,
    registerLoader,
    sessionKey,
  } = session;

  const [snapshot, setSnapshot] = useState<SourceSnapshot>(emptySnapshot);
  const [refreshSnapshot, setRefreshSnapshot] =
    useState<RefreshRunSnapshot>(emptyRefreshSnapshot);
  const [sourcesState, setSourcesState] = useState<AdminLoadState>({
    status: "loading",
  });
  const [refreshState, setRefreshState] = useState<AdminLoadState>({
    status: "loading",
  });
  const sourcesLoaded = sourcesState.status === "ready";
  const refreshLoaded = refreshState.status === "ready";
  const sourcesLoadedRef = useRef(sourcesLoaded);
  const refreshLoadedRef = useRef(refreshLoaded);
  const retryingSourcesRef = useRef(false);
  const retryingRefreshRef = useRef(false);
  const [isRejectingExpired, setIsRejectingExpired] = useState(false);
  const rejectingExpiredRef = useRef(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const refreshingRef = useRef(false);
  const targetTogglesInFlight = useRef(new Set<string>());
  const [targetToggleActions, setTargetToggleActions] = useState<
    Record<string, SourceTargetToggleAction>
  >({});
  const sessionKeyRef = useRef(sessionKey);
  useEffect(() => {
    sourcesLoadedRef.current = sourcesLoaded;
  }, [sourcesLoaded]);
  useEffect(() => {
    refreshLoadedRef.current = refreshLoaded;
  }, [refreshLoaded]);
  useEffect(() => {
    sessionKeyRef.current = sessionKey;
    targetTogglesInFlight.current.clear();
    retryingSourcesRef.current = false;
    retryingRefreshRef.current = false;
    rejectingExpiredRef.current = false;
  }, [sessionKey]);

  // Lock starts over: drop the old sources and review data during render so
  // the counts hide immediately.
  const [loadedKey, setLoadedKey] = useState(sessionKey);
  if (loadedKey !== sessionKey) {
    setLoadedKey(sessionKey);
    setSnapshot(emptySnapshot);
    setRefreshSnapshot(emptyRefreshSnapshot);
    setSourcesState({ status: "loading" });
    setRefreshState({ status: "loading" });
    setTargetToggleActions({});
  }

  const readSources = useCallback(
    async (secret?: string) => {
      let response: Response;
      try {
        response = await fetch("/api/admin/source-targets?city=chicago", {
          headers: adminHeaders(secret),
        });
      } catch {
        throw new AdminRequestError(0, "Source targets unavailable");
      }
      let body: (Partial<SourceSnapshot> & { error?: string }) | null = null;
      try {
        body = (await response.json()) as Partial<SourceSnapshot> & {
          error?: string;
        };
      } catch {
        body = null;
      }
      if (!response.ok) {
        throw new AdminRequestError(
          response.status,
          body?.error ?? "Source targets unavailable",
        );
      }
      return normalizeSources(body);
    },
    [adminHeaders],
  );

  const readRefreshRuns = useCallback(
    async (secret?: string) => {
      let response: Response;
      try {
        response = await fetch("/api/admin/refresh-runs?city=chicago", {
          headers: adminHeaders(secret),
        });
      } catch {
        throw new AdminRequestError(0, "Refresh runs unavailable");
      }
      let body: (Partial<RefreshRunSnapshot> & { error?: string }) | null =
        null;
      try {
        body = (await response.json()) as Partial<RefreshRunSnapshot> & {
          error?: string;
        };
      } catch {
        body = null;
      }
      if (!response.ok) {
        throw new AdminRequestError(
          response.status,
          body?.error ?? "Refresh runs unavailable",
        );
      }
      return {
        runs: body?.runs ?? [],
        logsByRun: body?.logsByRun ?? {},
        outcomesByRun: body?.outcomesByRun ?? {},
        reviewItems: body?.reviewItems ?? [],
      };
    },
    [adminHeaders],
  );

  const applySourcesSnapshot = useCallback((body: SourceSnapshot) => {
    setSnapshot(normalizeSources(body));
    setSourcesState({ status: "ready" });
  }, []);

  const applyRefreshSnapshot = useCallback((body: RefreshRunSnapshot) => {
    setRefreshSnapshot(body);
    setRefreshState({ status: "ready" });
  }, []);

  const loadSources = useCallback(
    async (secret?: string) => {
      const key = sessionKeyRef.current;
      try {
        const body = await readSources(secret);
        if (sessionKeyRef.current !== key) return body;
        applySourcesSnapshot(body);
        return body;
      } catch (error: unknown) {
        if (
          sessionKeyRef.current === key &&
          !sourcesLoadedRef.current &&
          !isUnauthorizedAdminError(error)
        ) {
          setSourcesState({
            status: "error",
            message: adminLoadErrorMessage(error, "Source targets unavailable"),
            retrying: false,
          });
        }
        throw error;
      }
    },
    [applySourcesSnapshot, readSources],
  );

  const loadRefreshRuns = useCallback(
    async (secret?: string) => {
      const key = sessionKeyRef.current;
      try {
        const refreshes = await readRefreshRuns(secret);
        if (sessionKeyRef.current !== key) return refreshes;
        applyRefreshSnapshot(refreshes);
        return refreshes;
      } catch (error: unknown) {
        if (
          sessionKeyRef.current === key &&
          !refreshLoadedRef.current &&
          !isUnauthorizedAdminError(error)
        ) {
          setRefreshState({
            status: "error",
            message: adminLoadErrorMessage(error, "Refresh runs unavailable"),
            retrying: false,
          });
        }
        throw error;
      }
    },
    [applyRefreshSnapshot, readRefreshRuns],
  );

  const reload = useCallback(
    async (secret?: string) => {
      const results = await Promise.allSettled([
        loadSources(secret),
        loadRefreshRuns(secret),
      ]);
      const rejected = results.find(
        (result): result is PromiseRejectedResult =>
          result.status === "rejected",
      );
      if (rejected) throw rejected.reason;
    },
    [loadRefreshRuns, loadSources],
  );

  const loadSourcesForUnlock = useCallback(
    async (secret: string) => {
      await loadSources(secret);
    },
    [loadSources],
  );

  const loadRefreshForUnlock = useCallback(
    async (secret: string) => {
      await loadRefreshRuns(secret);
    },
    [loadRefreshRuns],
  );

  useEffect(
    () => registerLoader(loadSourcesForUnlock),
    [loadSourcesForUnlock, registerLoader],
  );
  useEffect(
    () => registerLoader(loadRefreshForUnlock),
    [loadRefreshForUnlock, registerLoader],
  );

  useEffect(() => {
    if (!ready) return;
    let active = true;

    void readSources()
      .then((body) => {
        if (!active) return;
        applySourcesSnapshot(body);
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (isUnauthorizedAdminError(error)) {
          reportLoadFailure(error);
          return;
        }
        setSourcesState({
          status: "error",
          message: adminLoadErrorMessage(error, "Source targets unavailable"),
          retrying: false,
        });
      });

    void readRefreshRuns()
      .then((refreshes) => {
        if (!active) return;
        applyRefreshSnapshot(refreshes);
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (isUnauthorizedAdminError(error)) {
          reportLoadFailure(error);
          return;
        }
        setRefreshState({
          status: "error",
          message: adminLoadErrorMessage(error, "Refresh runs unavailable"),
          retrying: false,
        });
      });

    return () => {
      active = false;
    };
  }, [
    applyRefreshSnapshot,
    applySourcesSnapshot,
    readRefreshRuns,
    readSources,
    ready,
    reportLoadFailure,
    sessionKey,
  ]);

  const retrySources = useCallback(async (): Promise<boolean> => {
    if (retryingSourcesRef.current) return false;
    retryingSourcesRef.current = true;
    const key = sessionKeyRef.current;
    setSourcesState((current) =>
      current.status === "error" ? { ...current, retrying: true } : current,
    );
    try {
      const body = await readSources();
      if (sessionKeyRef.current !== key) return false;
      applySourcesSnapshot(body);
      return true;
    } catch (error: unknown) {
      if (sessionKeyRef.current !== key) return false;
      if (isUnauthorizedAdminError(error)) {
        setSourcesState({ status: "loading" });
        reportLoadFailure(error);
        return false;
      }
      setSourcesState({
        status: "error",
        message: adminLoadErrorMessage(error, "Source targets unavailable"),
        retrying: false,
      });
      return false;
    } finally {
      if (sessionKeyRef.current === key) {
        retryingSourcesRef.current = false;
      }
    }
  }, [applySourcesSnapshot, readSources, reportLoadFailure]);

  const retryRefresh = useCallback(async (): Promise<boolean> => {
    if (retryingRefreshRef.current) return false;
    retryingRefreshRef.current = true;
    const key = sessionKeyRef.current;
    setRefreshState((current) =>
      current.status === "error" ? { ...current, retrying: true } : current,
    );
    try {
      const refreshes = await readRefreshRuns();
      if (sessionKeyRef.current !== key) return false;
      applyRefreshSnapshot(refreshes);
      return true;
    } catch (error: unknown) {
      if (sessionKeyRef.current !== key) return false;
      if (isUnauthorizedAdminError(error)) {
        setRefreshState({ status: "loading" });
        reportLoadFailure(error);
        return false;
      }
      setRefreshState({
        status: "error",
        message: adminLoadErrorMessage(error, "Refresh runs unavailable"),
        retrying: false,
      });
      return false;
    } finally {
      if (sessionKeyRef.current === key) {
        retryingRefreshRef.current = false;
      }
    }
  }, [applyRefreshSnapshot, readRefreshRuns, reportLoadFailure]);

  const reloadAfterChange = useCallback(
    async (
      key: number,
      done: string,
      refresh: () => Promise<unknown> = reload,
    ) => {
      const reloadError = await refresh().then(
        () => null,
        (error: unknown) => error,
      );
      if (sessionKeyRef.current !== key) return;
      if (reloadError === null) {
        announce(done);
        return;
      }
      const message = `${done}, but the list could not be reloaded. Reload the page to see the change.`;
      reportActionFailure(
        isUnauthorizedAdminError(reloadError)
          ? new AdminRequestError(401, message)
          : new Error(message),
        message,
      );
    },
    [announce, reload, reportActionFailure],
  );

  const mutate = useCallback(
    async (
      method: "DELETE" | "PATCH" | "POST",
      entity: SourceEntity,
      input: unknown,
      id?: string,
      action: AdminChangeAction = method === "DELETE" ? "delete" : "save",
      onWritten?: () => void,
    ) => {
      const change = formatAdminChange(entity, action);
      const key = sessionKeyRef.current;
      announce(change.pending);
      const { response, body } = await fetch("/api/admin/source-targets", {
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
      if (sessionKeyRef.current === key) onWritten?.();
      await reloadAfterChange(key, change.done, loadSources);
    },
    [adminHeaders, announce, loadSources, reloadAfterChange],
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

  const createSourceOwner = useCallback(
    (input: CreateSourceOwnerInput) =>
      runMutation(
        () => mutate("POST", "sourceOwner", input),
      ),
    [mutate, runMutation],
  );

  const createSourceTarget = useCallback(
    (input: CreateSourceTargetInput) =>
      runMutation(
        () => mutate("POST", "sourceTarget", input),
      ),
    [mutate, runMutation],
  );

  const updateSourceTarget = useCallback(
    (id: string, input: UpdateSourceTargetInput) =>
      runMutation(
        () => mutate("PATCH", "sourceTarget", input, id),
      ),
    [mutate, runMutation],
  );

  const deleteSourceOwner = useCallback(
    (id: string) =>
      runMutation(
        () => mutate("DELETE", "sourceOwner", undefined, id),
      ),
    [mutate, runMutation],
  );

  const deleteSourceTarget = useCallback(
    (id: string) =>
      runMutation(
        () => mutate("DELETE", "sourceTarget", undefined, id),
      ),
    [mutate, runMutation],
  );

  const setSourceTargetEnabled = useCallback(
    async (target: SourceTargetRecord): Promise<boolean> => {
      if (targetTogglesInFlight.current.has(target.id)) return false;
      const key = sessionKeyRef.current;
      const nextEnabled = !target.enabled;
      const action: SourceTargetToggleAction = target.enabled
        ? "disable"
        : "enable";
      targetTogglesInFlight.current.add(target.id);
      setTargetToggleActions((current) => ({
        ...current,
        [target.id]: action,
      }));
      try {
        return await runMutation(() =>
          mutate(
            "PATCH",
            "sourceTarget",
            { enabled: nextEnabled },
            target.id,
            action,
            () => {
              setSnapshot((current) => ({
                ...current,
                targets: current.targets.map((candidate) =>
                  candidate.id === target.id
                    ? { ...candidate, enabled: nextEnabled }
                    : candidate,
                ),
              }));
            },
          ),
        );
      } finally {
        if (sessionKeyRef.current === key) {
          targetTogglesInFlight.current.delete(target.id);
          setTargetToggleActions((current) =>
            Object.fromEntries(
              Object.entries(current).filter(([id]) => id !== target.id),
            ),
          );
        }
      }
    },
    [mutate, runMutation],
  );

  const runRefresh = useCallback(async () => {
    // State lags a fast second click; the ref does not.
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setIsRefreshing(true);
    const key = sessionKeyRef.current;
    let completedRun: RefreshRunRecord;
    try {
      announce("Running refresh");
      const response = await fetch("/api/admin/refresh-runs?city=chicago", {
        method: "POST",
        headers: adminHeaders(),
      });
      const body = (await response.json()) as {
        run?: RefreshRunRecord;
        logs?: RefreshRunLogRecord[];
        outcomes?: RefreshTargetOutcomeRecord[];
        reviewItems?: ReviewItemRecord[];
        error?: string;
        activeRunId?: string;
      };
      if (!response.ok || !body.run) {
        if (response.status === 409 && body.activeRunId) {
          throw new AdminRequestError(
            response.status,
            `Refresh already active — active run ${body.activeRunId}`,
          );
        }
        throw new AdminRequestError(
          response.status,
          body.error ?? "Refresh run failed",
        );
      }

      const run = body.run;
      completedRun = run;
      setRefreshSnapshot((current) => ({
        runs: [
          run,
          ...current.runs.filter((existing) => existing.id !== run.id),
        ],
        logsByRun: {
          ...current.logsByRun,
          [run.id]: body.logs ?? [],
        },
        outcomesByRun: {
          ...current.outcomesByRun,
          [run.id]: body.outcomes ?? [],
        },
        reviewItems: [
          ...(body.reviewItems ?? []),
          ...current.reviewItems.filter((item) => item.runId !== run.id),
        ],
      }));
    } catch (error) {
      if (sessionKeyRef.current === key) {
        reportActionFailure(error, "Refresh run failed");
      }
      return;
    } finally {
      refreshingRef.current = false;
      setIsRefreshing(false);
    }

    // The run has landed and is on screen. A failed reload must not read as
    // a failed run, or the maintainer would start another.
    const reloadError = await reload().then(
      () => null,
      (error: unknown) => error,
    );
    if (sessionKeyRef.current !== key) return;
    const result = formatRefreshResult(completedRun.status);
    if (reloadError === null) {
      if (result.failed) {
        fail(result.message);
      } else {
        announce(result.message);
      }
      return;
    }
    const message = `${result.message.replace(/\.?$/, ".")} The review data could not be reloaded. Reload the page to see the latest.`;
    reportActionFailure(
      isUnauthorizedAdminError(reloadError)
        ? new AdminRequestError(401, message)
        : new Error(message),
      message,
    );
  }, [adminHeaders, announce, fail, reload, reportActionFailure]);

  const postReviewAction = useCallback(
    async (
      body: Record<string, unknown>,
      fallbackMessage: string,
      method: "PATCH" | "POST" = "POST",
    ) => {
      const response = await fetch("/api/admin/review-items", {
        method,
        headers: { "Content-Type": "application/json", ...adminHeaders() },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as {
        rejectedCount?: number;
        error?: string;
      };
      if (!response.ok) {
        throw new AdminRequestError(
          response.status,
          payload.error ?? fallbackMessage,
        );
      }
      return payload;
    },
    [adminHeaders],
  );

  const itemsInFlight = useRef(new Set<string>());
  const [reviewItemActions, setReviewItemActions] = useState<
    Record<string, ReviewItemAction>
  >({});

  const actOnReviewItem = useCallback(
    async (itemId: string, request: ReviewItemRequest): Promise<boolean> => {
      if (itemsInFlight.current.has(itemId)) return false;
      itemsInFlight.current.add(itemId);
      setReviewItemActions((current) => ({ ...current, [itemId]: request.kind }));
      const key = sessionKeyRef.current;
      const copy = reviewItemCopy(request);
      try {
        announce(copy.pending);
        const { method, body } = reviewItemWire(itemId, request);
        await postReviewAction(body, copy.failed, method);
        if (sessionKeyRef.current === key && request.kind !== "save-draft") {
          setRefreshSnapshot((current) => ({
            ...current,
            reviewItems: current.reviewItems.map((item) =>
              item.id === itemId ? shownBeforeReload(item, request) : item,
            ),
          }));
        }
        await reloadAfterChange(key, copy.done, loadRefreshRuns);
        return true;
      } catch (error) {
        if (sessionKeyRef.current === key) {
          reportActionFailure(error, copy.failed);
        }
        return false;
      } finally {
        itemsInFlight.current.delete(itemId);
        setReviewItemActions((current) =>
          Object.fromEntries(
            Object.entries(current).filter(([id]) => id !== itemId),
          ),
        );
      }
    },
    [
      announce,
      loadRefreshRuns,
      postReviewAction,
      reloadAfterChange,
      reportActionFailure,
    ],
  );

  const rejectExpiredReviewItems = useCallback(async (): Promise<boolean> => {
    if (rejectingExpiredRef.current) {
      return false;
    }
    rejectingExpiredRef.current = true;
    setIsRejectingExpired(true);
    const key = sessionKeyRef.current;
    try {
      announce("Rejecting expired review items");
      const payload = await postReviewAction(
        {
          action: "reject-expired",
          city: "chicago",
        },
        "Failed to reject expired review items",
      );
      const count = payload.rejectedCount ?? 0;
      await reloadAfterChange(
        key,
        `Rejected ${count} expired review item${count === 1 ? "" : "s"}`,
        loadRefreshRuns,
      );
      return true;
    } catch (error) {
      if (sessionKeyRef.current === key) {
        reportActionFailure(error, "Failed to reject expired review items");
      }
      return false;
    } finally {
      rejectingExpiredRef.current = false;
      setIsRejectingExpired(false);
    }
  }, [
    announce,
    loadRefreshRuns,
    postReviewAction,
    reloadAfterChange,
    reportActionFailure,
  ]);

  return {
    snapshot,
    refreshSnapshot,
    sourcesState,
    refreshState,
    sourcesLoaded,
    refreshLoaded,
    isRejectingExpired,
    isRefreshing,
    readSources,
    readRefreshRuns,
    loadSources,
    loadRefreshRuns,
    retrySources,
    retryRefresh,
    reload,
    createSourceOwner,
    createSourceTarget,
    updateSourceTarget,
    deleteSourceOwner,
    deleteSourceTarget,
    targetToggleActions,
    setSourceTargetEnabled,
    runRefresh,
    reviewItemActions,
    actOnReviewItem,
    rejectExpiredReviewItems,
  };
}
