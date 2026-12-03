"use client";

import { useCallback, useEffect, useState } from "react";

import {
  AdminRequestError,
  isUnauthorizedAdminError,
  type AdminSession,
} from "../use-admin-session";
import type {
  ApproveReviewItemOptions,
  RefreshRunLogRecord,
  RefreshRunRecord,
  RefreshRunSnapshot,
  RefreshTargetOutcomeRecord,
  ReviewItemRecord,
} from "../review/types";
import type {
  CreateSourceOwnerInput,
  CreateSourceTargetInput,
  SourceEntity,
  SourceSnapshot,
  SourceTargetRecord,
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

type ReviewActionBody = ApproveReviewItemOptions & {
  reason?: string;
  notes?: string;
};

type ReviewActionRequest =
  | ({ action: "approve" | "reject"; id: string } & ReviewActionBody)
  | { action: "reject-expired"; city: string };

export function useAdminSources(session: AdminSession) {
  const {
    adminSecret,
    requiresSecret,
    adminHeaders,
    saveSecret,
    markLocked,
    markUnlocked,
  } = session;

  const [snapshot, setSnapshot] = useState<SourceSnapshot>(emptySnapshot);
  const [refreshSnapshot, setRefreshSnapshot] =
    useState<RefreshRunSnapshot>(emptyRefreshSnapshot);
  const [status, setStatus] = useState("Loading source targets");
  const [isRejectingExpired, setIsRejectingExpired] = useState(false);

  const readSources = useCallback(
    async (secret = adminSecret) => {
      const response = await fetch("/api/admin/source-targets?city=chicago", {
        headers: adminHeaders(secret),
      });
      const body = (await response.json()) as SourceSnapshot & {
        error?: string;
      };
      if (!response.ok) {
        throw new AdminRequestError(
          response.status,
          body.error ?? "Source targets unavailable",
        );
      }
      return body;
    },
    [adminHeaders, adminSecret],
  );

  const readRefreshRuns = useCallback(
    async (secret = adminSecret) => {
      const response = await fetch("/api/admin/refresh-runs?city=chicago", {
        headers: adminHeaders(secret),
      });
      const body = (await response.json()) as Partial<RefreshRunSnapshot> & {
        error?: string;
      };
      if (!response.ok) {
        throw new AdminRequestError(
          response.status,
          body.error ?? "Refresh runs unavailable",
        );
      }
      return {
        runs: body.runs ?? [],
        logsByRun: body.logsByRun ?? {},
        outcomesByRun: body.outcomesByRun ?? {},
        reviewItems: body.reviewItems ?? [],
      };
    },
    [adminHeaders, adminSecret],
  );

  const applySourcesSnapshot = useCallback((body: SourceSnapshot) => {
    setSnapshot({
      owners: body.owners,
      targets: body.targets,
      healthByTarget: body.healthByTarget ?? {},
    });
  }, []);

  const applyRefreshSnapshot = useCallback((refreshes: RefreshRunSnapshot) => {
    setRefreshSnapshot(refreshes);
  }, []);

  const loadSources = useCallback(
    async (secret = adminSecret) => {
      const body = await readSources(secret);
      applySourcesSnapshot(body);
      return body;
    },
    [adminSecret, applySourcesSnapshot, readSources],
  );

  const loadRefreshRuns = useCallback(
    async (secret = adminSecret) => {
      const refreshes = await readRefreshRuns(secret);
      applyRefreshSnapshot(refreshes);
      return refreshes;
    },
    [adminSecret, applyRefreshSnapshot, readRefreshRuns],
  );

  const reload = useCallback(
    async (secret = adminSecret) => {
      try {
        await loadSources(secret);
        await loadRefreshRuns(secret);
        setStatus("Source targets ready");
        markUnlocked();
      } catch (error) {
        if (isUnauthorizedAdminError(error)) {
          markLocked();
        }
        throw error;
      }
    },
    [adminSecret, loadRefreshRuns, loadSources, markLocked, markUnlocked],
  );

  useEffect(() => {
    let active = true;

    void Promise.all([readSources(adminSecret), readRefreshRuns(adminSecret)])
      .then(([body, refreshes]) => {
        if (!active) return;
        applySourcesSnapshot(body);
        applyRefreshSnapshot(refreshes);
        setStatus("Source targets ready");
        markUnlocked();
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (isUnauthorizedAdminError(error)) {
          markLocked();
        }
        setStatus(
          error instanceof Error ? error.message : "Source targets failed",
        );
      });

    return () => {
      active = false;
    };
  }, [
    adminSecret,
    applyRefreshSnapshot,
    applySourcesSnapshot,
    markLocked,
    markUnlocked,
    readRefreshRuns,
    readSources,
  ]);

  const mutate = useCallback(
    async (
      method: "DELETE" | "PATCH" | "POST",
      entity: SourceEntity,
      input: unknown,
      id?: string,
    ) => {
      const response = await fetch("/api/admin/source-targets", {
        method,
        headers: { "Content-Type": "application/json", ...adminHeaders() },
        body: JSON.stringify({ entity, id, input }),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        if (response.status === 401) {
          markLocked();
        }
        throw new Error(body.error ?? "Source target mutation failed");
      }
      setStatus(`${entity} saved`);
      await reload();
    },
    [adminHeaders, markLocked, reload],
  );

  const runMutation = useCallback(
    async (action: () => Promise<void>, fallbackMessage: string) => {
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

  const createSourceOwner = useCallback(
    (input: CreateSourceOwnerInput) =>
      runMutation(
        () => mutate("POST", "sourceOwner", input),
        "Source target mutation failed",
      ),
    [mutate, runMutation],
  );

  const createSourceTarget = useCallback(
    (input: CreateSourceTargetInput) =>
      runMutation(
        () => mutate("POST", "sourceTarget", input),
        "Source target mutation failed",
      ),
    [mutate, runMutation],
  );

  const updateSourceTarget = useCallback(
    (id: string, input: UpdateSourceTargetInput) =>
      runMutation(
        () => mutate("PATCH", "sourceTarget", input, id),
        "Source target mutation failed",
      ),
    [mutate, runMutation],
  );

  const deleteSourceOwner = useCallback(
    (id: string) =>
      runMutation(
        () => mutate("DELETE", "sourceOwner", undefined, id),
        "Deletion failed",
      ),
    [mutate, runMutation],
  );

  const deleteSourceTarget = useCallback(
    (id: string) =>
      runMutation(
        () => mutate("DELETE", "sourceTarget", undefined, id),
        "Deletion failed",
      ),
    [mutate, runMutation],
  );

  const setSourceTargetEnabled = useCallback(
    (target: SourceTargetRecord) =>
      runMutation(
        () =>
          mutate(
            "PATCH",
            "sourceTarget",
            { enabled: !target.enabled },
            target.id,
          ),
        "Toggle failed",
      ),
    [mutate, runMutation],
  );

  const runRefresh = useCallback(async () => {
    try {
      setStatus("Running refresh");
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
        if (response.status === 401) {
          markLocked();
        }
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
      setRefreshSnapshot((current) => ({
        runs: [run, ...current.runs.filter((existing) => existing.id !== run.id)],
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
      setStatus(`Refresh ${run.status}`);
      await reload();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Refresh run failed");
    }
  }, [adminHeaders, markLocked, reload]);

  const postReviewAction = useCallback(
    async (body: ReviewActionRequest, fallbackMessage: string) => {
      const response = await fetch("/api/admin/review-items", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...adminHeaders() },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as {
        reviewItem?: ReviewItemRecord;
        rejectedCount?: number;
        error?: string;
      };
      if (!response.ok) {
        if (response.status === 401) {
          markLocked();
        }
        throw new Error(payload.error ?? fallbackMessage);
      }
      return payload;
    },
    [adminHeaders, markLocked],
  );

  const decideReviewItem = useCallback(
    async (
      action: "approve" | "reject",
      itemId: string,
      extra?: ReviewActionBody,
    ) => {
      try {
        setStatus(`${action}ing review item`);
        await postReviewAction(
          { action, id: itemId, ...extra },
          "Review action failed",
        );
        setStatus(`Review item ${action}d`);
        await reload();
      } catch (error) {
        setStatus(
          error instanceof Error ? error.message : "Review action failed",
        );
      }
    },
    [postReviewAction, reload],
  );

  const approveReviewItem = useCallback(
    (itemId: string, options?: ApproveReviewItemOptions) =>
      decideReviewItem("approve", itemId, options),
    [decideReviewItem],
  );

  const rejectReviewItem = useCallback(
    (itemId: string, reason: string, notes?: string) =>
      decideReviewItem("reject", itemId, { reason, notes }),
    [decideReviewItem],
  );

  const rejectExpiredReviewItems = useCallback(async () => {
    if (isRejectingExpired) {
      return;
    }
    setIsRejectingExpired(true);
    try {
      setStatus("Rejecting expired review items");
      const payload = await postReviewAction(
        {
          action: "reject-expired",
          city: "chicago",
        },
        "Failed to reject expired review items",
      );
      const count = payload.rejectedCount ?? 0;
      await reload();
      setStatus(
        `Rejected ${count} expired review item${count === 1 ? "" : "s"}`,
      );
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "Failed to reject expired review items",
      );
    } finally {
      setIsRejectingExpired(false);
    }
  }, [isRejectingExpired, postReviewAction, reload]);

  const updateReviewDraft = useCallback(
    async (itemId: string, draft: Record<string, unknown>) => {
      try {
        setStatus("Updating draft");
        const response = await fetch("/api/admin/review-items", {
          method: "PATCH",
          headers: { "Content-Type": "application/json", ...adminHeaders() },
          body: JSON.stringify({ id: itemId, input: { normalizedDraft: draft } }),
        });
        const body = (await response.json()) as {
          reviewItem?: ReviewItemRecord;
          error?: string;
        };
        if (!response.ok) {
          if (response.status === 401) {
            markLocked();
          }
          throw new Error(body.error ?? "Draft update failed");
        }
        setStatus("Draft updated");
        await reload();
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Draft update failed");
      }
    },
    [adminHeaders, markLocked, reload],
  );

  const unlock = useCallback(
    async (secret: string) => {
      saveSecret(secret);
      setStatus("Checking admin secret");

      try {
        await reload(secret);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Admin secret failed");
      }
    },
    [reload, saveSecret],
  );

  return {
    snapshot,
    refreshSnapshot,
    status,
    requiresSecret,
    isRejectingExpired,
    readSources,
    readRefreshRuns,
    loadSources,
    loadRefreshRuns,
    reload,
    unlock,
    createSourceOwner,
    createSourceTarget,
    updateSourceTarget,
    deleteSourceOwner,
    deleteSourceTarget,
    setSourceTargetEnabled,
    runRefresh,
    approveReviewItem,
    rejectReviewItem,
    rejectExpiredReviewItems,
    updateReviewDraft,
  };
}
