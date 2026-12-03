"use client";

import { useCallback, useState } from "react";

export const adminSecretHeader = "x-sound-city-admin-secret";
export const adminSecretStorageKey = "sound-city.admin-secret.v1";

export class AdminRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function isUnauthorizedAdminError(error: unknown) {
  return error instanceof AdminRequestError && error.status === 401;
}

export type AdminSession = {
  adminSecret: string;
  requiresSecret: boolean;
  adminHeaders: (secret?: string) => HeadersInit;
  saveSecret: (secret: string) => void;
  markLocked: () => void;
  markUnlocked: () => void;
};

export function useAdminSession(): AdminSession {
  const [adminSecret, setAdminSecret] = useState(() => {
    if (typeof window === "undefined") {
      return "";
    }
    return window.sessionStorage.getItem(adminSecretStorageKey) ?? "";
  });
  const [requiresSecret, setRequiresSecret] = useState(false);

  const adminHeaders = useCallback(
    (secret = adminSecret): HeadersInit => {
      return secret ? { [adminSecretHeader]: secret } : {};
    },
    [adminSecret],
  );

  const saveSecret = useCallback((secret: string) => {
    setAdminSecret(secret);
    window.sessionStorage.setItem(adminSecretStorageKey, secret);
  }, []);

  const markLocked = useCallback(() => {
    setRequiresSecret(true);
  }, []);

  const markUnlocked = useCallback(() => {
    setRequiresSecret(false);
  }, []);

  return {
    adminSecret,
    requiresSecret,
    adminHeaders,
    saveSecret,
    markLocked,
    markUnlocked,
  };
}
