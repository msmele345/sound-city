import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { navigationStub } from "@/test/navigation-stub";

import { AdminShell } from "../admin-shell";
import { AdminReviewQueue } from "./admin-review-queue";

const fetchMock = vi.fn();

const evidence = {
  sourceUrls: ["https://fixtures.test/a"],
  excerpts: [],
  contentHashes: [],
};

function reviewItem(overrides: Record<string, unknown>) {
  return {
    id: "review_item",
    runId: "run_1",
    lane: "new-event",
    status: "pending",
    priority: 50,
    confidence: 80,
    normalizedDraft: { title: "Untitled" },
    evidence,
    ...overrides,
  };
}

const pendingNewEvent = reviewItem({
  id: "item_pending",
  normalizedDraft: { title: "Late Shift Control Room" },
});
const approvedNewEvent = reviewItem({
  id: "item_approved",
  status: "approved",
  normalizedDraft: { title: "Warehouse Reopening" },
  reviewedAt: "2026-06-12T15:30:00.000Z",
  publishedEntityId: "event_warehouse_reopening",
});
const rejectedNewEvent = reviewItem({
  id: "item_rejected",
  status: "rejected",
  normalizedDraft: { title: "Basement Mixer" },
  reviewedAt: "2026-06-12T15:30:00.000Z",
  rejectionReason: "Duplicate of an event already in the catalog.",
});
const pendingUpdate = reviewItem({
  id: "item_update",
  lane: "proposed-update",
  normalizedDraft: { title: "Bunker Signal" },
});

function mockQueue(reviewItems: unknown[]) {
  fetchMock.mockImplementation((url: string) => {
    if (url === "/api/admin/catalog?city=chicago") {
      return Promise.resolve({
        ok: true,
        json: async () => ({ venues: [], artists: [], events: [], sources: [] }),
      });
    }
    if (url === "/api/admin/source-targets?city=chicago") {
      return Promise.resolve({
        ok: true,
        json: async () => ({ owners: [], targets: [] }),
      });
    }
    if (url === "/api/admin/refresh-runs?city=chicago") {
      return Promise.resolve({
        ok: true,
        json: async () => ({ runs: [], logsByRun: {}, reviewItems }),
      });
    }
    return Promise.reject(new Error(`Unexpected fetch ${url}`));
  });
}

function renderQueue() {
  return render(
    <AdminShell>
      <AdminReviewQueue />
    </AdminShell>,
  );
}

function lane(name: string) {
  return screen.getByRole("region", { name: `${name} lane` });
}

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
  navigationStub.pathname = "/admin/review";
});

const allItems = [
  pendingNewEvent,
  approvedNewEvent,
  rejectedNewEvent,
  pendingUpdate,
];

describe("Review status filter", () => {
  it("shows Pending checked by default and lists only pending items", async () => {
    mockQueue(allItems);
    renderQueue();

    expect(await screen.findByRole("radio", { name: "Pending" })).toBeChecked();
    expect(
      screen.getByRole("button", { name: "Late Shift Control Room" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Warehouse Reopening" }),
    ).not.toBeInTheDocument();
  });

  it("reads the status from the URL", async () => {
    navigationStub.search = "?status=rejected";
    mockQueue(allItems);
    renderQueue();

    expect(await screen.findByRole("radio", { name: "Rejected" })).toBeChecked();
    expect(
      screen.getByRole("button", { name: "Basement Mixer" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Late Shift Control Room" }),
    ).not.toBeInTheDocument();
  });

  it("shows Pending for an unknown status", async () => {
    navigationStub.search = "?status=bogus";
    mockQueue(allItems);
    renderQueue();

    expect(await screen.findByRole("radio", { name: "Pending" })).toBeChecked();
  });

  it("writes the selection to the URL and keeps other parameters", async () => {
    const user = userEvent.setup();
    navigationStub.search = "?utm=x";
    mockQueue(allItems);
    renderQueue();

    await user.click(await screen.findByRole("radio", { name: "Approved" }));

    expect(navigationStub.replace).toHaveBeenCalledWith(
      "/admin/review?utm=x&status=approved",
      { scroll: false },
    );
  });

  it("removes the parameter when Pending is chosen", async () => {
    const user = userEvent.setup();
    navigationStub.search = "?status=all&utm=x";
    mockQueue(allItems);
    renderQueue();

    await user.click(await screen.findByRole("radio", { name: "Pending" }));

    expect(navigationStub.replace).toHaveBeenCalledWith("/admin/review?utm=x", {
      scroll: false,
    });
  });

  it("shows every status under All", async () => {
    navigationStub.search = "?status=all";
    mockQueue(allItems);
    renderQueue();

    expect(
      await screen.findByRole("button", { name: "Warehouse Reopening" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Late Shift Control Room" }),
    ).toBeInTheDocument();
  });
});

describe("Review lane progress", () => {
  it("counts items shown and pending in all five lanes", async () => {
    navigationStub.search = "?status=approved";
    mockQueue(allItems);
    renderQueue();

    await screen.findByRole("button", { name: "Warehouse Reopening" });
    expect(lane("New event")).toHaveTextContent("1 shown / 1 pending");
    expect(lane("Proposed update")).toHaveTextContent("0 shown / 1 pending");
    expect(lane("Possible duplicate")).toHaveTextContent("0 shown / 0 pending");
    expect(lane("Stale task")).toHaveTextContent("0 shown / 0 pending");
    expect(lane("Source health")).toHaveTextContent("0 shown / 0 pending");
  });

  it("explains an empty lane in terms of the current filter", async () => {
    navigationStub.search = "?status=rejected";
    mockQueue(allItems);
    renderQueue();

    await screen.findByRole("button", { name: "Basement Mixer" });
    expect(
      within(lane("Stale task")).getByText("No rejected items in this lane."),
    ).toBeInTheDocument();
  });

  it("explains an empty lane under the default filter", async () => {
    mockQueue([]);
    renderQueue();

    expect(
      await within(await screen.findByRole("region", { name: "Stale task lane" }))
        .findByText("No pending items in this lane."),
    ).toBeInTheDocument();
  });
});
