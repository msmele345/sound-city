import { act, type ReactElement } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { waitFor, within } from "@testing-library/react";

import { navigationStub } from "@/test/navigation-stub";

import { AdminShell } from "./admin-shell";
import { AdminCatalog } from "./catalog/admin-catalog";
import { adminSecretHeader, adminSecretStorageKey } from "./use-admin-session";

const catalogSnapshot = { venues: [], artists: [], events: [], sources: [] };

function renderToStringOnServer(element: ReactElement) {
  const previousWindow = globalThis.window;
  Reflect.deleteProperty(globalThis, "window");
  try {
    if (typeof window !== "undefined") {
      throw new Error("window is still defined during the server render");
    }
    return renderToString(element);
  } finally {
    globalThis.window = previousWindow;
  }
}

beforeEach(() => {
  window.sessionStorage.clear();
  document.body.replaceChildren();
});

describe("admin shell hydration", () => {
  it("matches the server markup when a secret is stored, then offers Lock", async () => {
    navigationStub.pathname = "/admin";
    window.sessionStorage.setItem(adminSecretStorageKey, "door-code");
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => catalogSnapshot,
    }));
    global.fetch = fetchMock as unknown as typeof fetch;

    const app = (
      <AdminShell>
        <AdminCatalog />
      </AdminShell>
    );
    const serverHtml = renderToStringOnServer(app);

    const container = document.createElement("div");
    document.body.appendChild(container);
    container.innerHTML = serverHtml;

    const reported: string[] = [];
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation((...args: unknown[]) => {
        reported.push(args.map((arg) => String(arg)).join(" "));
      });

    let root: Root | undefined;
    try {
      await act(async () => {
        root = hydrateRoot(container, app, {
          onRecoverableError(error) {
            reported.push(error instanceof Error ? error.message : String(error));
          },
        });
      });

      expect(reported).toEqual([]);
      expect(
        await within(container).findByRole("button", { name: /^lock$/i }),
      ).toBeInTheDocument();
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
      // The first load waits for the stored secret instead of firing without
      // it, and every dataset is read exactly once with that secret.
      const calls = fetchMock.mock.calls as unknown as [
        string,
        RequestInit,
      ][];
      expect(calls.map(([url]) => String(url)).sort()).toEqual([
        "/api/admin/catalog?city=chicago",
        "/api/admin/refresh-runs?city=chicago",
        "/api/admin/source-targets?city=chicago",
      ]);
      for (const [, init] of calls) {
        expect(new Headers(init.headers).get(adminSecretHeader)).toBe(
          "door-code",
        );
      }
    } finally {
      await act(async () => {
        root?.unmount();
      });
      consoleError.mockRestore();
      container.remove();
    }
  });
});
