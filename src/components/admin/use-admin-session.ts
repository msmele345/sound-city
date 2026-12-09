"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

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

export type AdminLoadState =
  | { status: "loading" }
  | { status: "ready" }
  | { status: "error"; message: string; retrying: boolean };

export function isUnauthorizedAdminError(error: unknown) {
  return error instanceof AdminRequestError && error.status === 401;
}

export function adminLoadErrorMessage(error: unknown, fallback: string) {
  return error instanceof AdminRequestError && error.message
    ? error.message
    : fallback;
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

// The stored secret is an external store: the server (and the hydration pass)
// sees `null`, so a stored secret never makes the first client render differ.
const secretListeners = new Set<() => void>();

function subscribeToSecret(listener: () => void) {
  secretListeners.add(listener);
  return () => {
    secretListeners.delete(listener);
  };
}

function readStoredSecret() {
  return window.sessionStorage.getItem(adminSecretStorageKey) ?? "";
}

function readServerSecret() {
  return null;
}

function writeStoredSecret(secret: string | null) {
  if (secret) {
    window.sessionStorage.setItem(adminSecretStorageKey, secret);
  } else {
    window.sessionStorage.removeItem(adminSecretStorageKey);
  }
  secretListeners.forEach((listener) => listener());
}

/** Loads a view's admin data with the given secret, throwing on failure. */
export type AdminLoader = (secret: string) => Promise<void>;

export type AdminSession = {
  /** The stored secret has been read in the browser; views load after this. */
  ready: boolean;
  hasSecret: boolean;
  locked: boolean;
  checking: boolean;
  status: string;
  error: string;
  /** Changes on Lock so views start over with no loaded data. */
  sessionKey: number;
  /** Changes when the view heading should take focus (after unlock or lock). */
  focusRequest: number;
  adminHeaders: (secret?: string) => HeadersInit;
  announce: (message: string) => void;
  fail: (message: string) => void;
  reportLoadFailure: (error: unknown) => void;
  reportActionFailure: (error: unknown, fallback: string) => void;
  registerLoader: (load: AdminLoader) => () => void;
  unlock: (secret: string) => Promise<boolean>;
  lock: () => void;
};

export const AdminSessionContext = createContext<AdminSession | null>(null);

/**
 * The session as a view sees it. Messages from a view that has gone (after
 * Lock or a route change) are dropped, so a late reply can't speak for it.
 */
export function useAdminSession(): AdminSession {
  const session = useContext(AdminSessionContext);
  if (!session) {
    throw new Error("Admin views must render inside AdminShell");
  }
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const { announce, fail, reportLoadFailure, reportActionFailure } = session;
  const messages = useMemo(() => {
    function whileMounted<Args extends unknown[]>(
      report: (...args: Args) => void,
    ) {
      return (...args: Args) => {
        if (mounted.current) report(...args);
      };
    }
    return {
      announce: whileMounted(announce),
      fail: whileMounted(fail),
      reportLoadFailure: whileMounted(reportLoadFailure),
      reportActionFailure: whileMounted(reportActionFailure),
    };
  }, [announce, fail, reportActionFailure, reportLoadFailure]);

  return { ...session, ...messages };
}

export function useAdminSessionState(): AdminSession {
  const pathname = usePathname();
  const storedSecret = useSyncExternalStore(
    subscribeToSecret,
    readStoredSecret,
    readServerSecret,
  );
  const [locked, setLocked] = useState(false);
  const [checking, setChecking] = useState(false);
  const [sessionKey, setSessionKey] = useState(0);
  const [focusRequest, setFocusRequest] = useState(0);
  const [messages, setMessages] = useState({ status: "", error: "" });
  const [messagesPath, setMessagesPath] = useState(pathname);
  const loaders = useRef(new Set<AdminLoader>());
  // Bumped by Lock so an unlock check that is still running can't undo it.
  const lockCount = useRef(0);

  // Old messages belong to the previous route. Clearing during render (not in
  // an effect) lets the new view's own load message survive.
  if (messagesPath !== pathname) {
    setMessagesPath(pathname);
    setMessages({ status: "", error: "" });
  }

  const adminHeaders = useCallback((secret?: string): HeadersInit => {
    const value = secret ?? readStoredSecret();
    return value ? { [adminSecretHeader]: value } : {};
  }, []);

  // A status and an error never show together: each replaces the other.
  const announce = useCallback((status: string) => {
    setMessages({ status, error: "" });
  }, []);

  const fail = useCallback((error: string) => {
    setMessages({ status: "", error });
  }, []);

  const reportLoadFailure = useCallback(
    (error: unknown) => {
      if (isUnauthorizedAdminError(error)) {
        // The unlock form explains itself, so a locked load is not an alarm.
        setLocked(true);
        announce("Admin secret required");
      }
      // Non-401 load failures are announced once by the region that needs the
      // data, not duplicated in the shell error bar.
    },
    [announce],
  );

  const reportActionFailure = useCallback(
    (error: unknown, fallback: string) => {
      if (isUnauthorizedAdminError(error)) {
        setLocked(true);
      }
      fail(errorMessage(error, fallback));
    },
    [fail],
  );

  const registerLoader = useCallback((load: AdminLoader) => {
    loaders.current.add(load);
    return () => {
      loaders.current.delete(load);
    };
  }, []);

  const unlock = useCallback(
    async (secret: string) => {
      if (!secret.trim()) {
        fail("Enter the admin secret to unlock");
        return false;
      }
      const locksBefore = lockCount.current;
      setChecking(true);
      announce("Checking admin secret");
      try {
        const results = await Promise.allSettled(
          [...loaders.current].map((load) => load(secret)),
        );
        if (lockCount.current !== locksBefore) return false;

        const failures = results.flatMap((result) =>
          result.status === "rejected" ? [result.reason as unknown] : [],
        );
        if (failures.some(isUnauthorizedAdminError)) {
          fail("Admin secret was not accepted. Check it and try again.");
          return false;
        }

        // Any other failure still means the secret got past the gate. Each
        // dataset's own region announces its load failure with Retry.
        writeStoredSecret(secret);
        setLocked(false);
        setFocusRequest((request) => request + 1);
        announce("Admin unlocked");
        return true;
      } finally {
        setChecking(false);
      }
    },
    [announce, fail],
  );

  const lock = useCallback(() => {
    lockCount.current += 1;
    writeStoredSecret(null);
    setLocked(false);
    setSessionKey((key) => key + 1);
    setFocusRequest((request) => request + 1);
    announce("Admin locked");
  }, [announce]);

  return useMemo(
    () => ({
      ready: storedSecret !== null,
      hasSecret: Boolean(storedSecret),
      locked,
      checking,
      status: messages.status,
      error: messages.error,
      sessionKey,
      focusRequest,
      adminHeaders,
      announce,
      fail,
      reportLoadFailure,
      reportActionFailure,
      registerLoader,
      unlock,
      lock,
    }),
    [
      storedSecret,
      locked,
      checking,
      messages,
      sessionKey,
      focusRequest,
      adminHeaders,
      announce,
      fail,
      reportLoadFailure,
      reportActionFailure,
      registerLoader,
      unlock,
      lock,
    ],
  );
}
