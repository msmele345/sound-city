import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { navigationStub } from "@/test/navigation-stub";

import { AdminShell } from "../admin-shell";
import { AdminReviewQueue } from "./admin-review-queue";

const fetchMock = vi.fn();

type Item = Record<string, unknown> & { id: string; status: string };
type Call = { method: string; body: Record<string, unknown> };

const evidence = {
  sourceUrls: ["https://fixtures.test/a"],
  excerpts: [],
  contentHashes: [],
};

function reviewItem(overrides: Record<string, unknown>): Item {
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
  } as Item;
}

/**
 * A stand-in for the admin API. It keeps the review items, so a reload after a
 * decision returns what the server would: the decided item, not the old one.
 */
const server = {
  items: [] as Item[],
  calls: [] as Call[],
  /** Answer review-item requests with this status instead of applying them. */
  failWith: null as number | null,
  /** Make the review-run reload fail once a decision has landed. */
  reloadFails: false,
  /** Hold review-item requests open until released. */
  held: [] as (() => void)[],
  hold: false,
};

function mockServer(items: Item[]) {
  server.items = structuredClone(items);
  server.calls = [];
  server.failWith = null;
  server.reloadFails = false;
  server.held = [];
  server.hold = false;
  let decided = false;

  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const ok = (body: unknown) =>
      Promise.resolve({ ok: true, json: async () => body });
    if (url === "/api/admin/catalog?city=chicago") {
      return ok({ venues: [], artists: [], events: [], sources: [] });
    }
    if (url === "/api/admin/source-targets?city=chicago") {
      return ok({ owners: [], targets: [] });
    }
    if (url === "/api/admin/refresh-runs?city=chicago") {
      if (server.reloadFails && decided) {
        return Promise.resolve({
          ok: false,
          status: 500,
          json: async () => ({ error: "Refresh runs unavailable" }),
        });
      }
      return ok({ runs: [], logsByRun: {}, reviewItems: server.items });
    }
    if (url === "/api/admin/review-items") {
      const call = {
        method: init?.method ?? "GET",
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      };
      server.calls.push(call);
      const answer = () => {
        if (server.failWith !== null) {
          return Promise.resolve({
            ok: false,
            status: server.failWith,
            json: async () => ({ error: "The review service is down" }),
          });
        }
        applyToServer(call);
        decided = true;
        return ok({ reviewItem: {} });
      };
      if (server.hold) {
        return new Promise((resolve) => {
          server.held.push(() => resolve(answer()));
        });
      }
      return answer();
    }
    return Promise.reject(new Error(`Unexpected fetch ${url}`));
  });
}

function applyToServer({ method, body }: Call) {
  const item = server.items.find((candidate) => candidate.id === body.id)!;
  if (method === "PATCH") {
    const input = body.input as { normalizedDraft: Record<string, unknown> };
    item.normalizedDraft = input.normalizedDraft;
    return;
  }
  if (body.action === "approve") {
    item.status = "approved";
    if (body.editedDraft) item.normalizedDraft = body.editedDraft;
  } else {
    item.status = "rejected";
    item.rejectionReason = body.reason;
    item.reviewNotes = body.notes ?? null;
  }
}

function releaseHeld() {
  server.held.splice(0).forEach((release) => release());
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

function details(title: string) {
  return screen.getByRole("region", { name: `Details for ${title}` });
}

async function open(user: ReturnType<typeof userEvent.setup>, title: string) {
  await user.click(await screen.findByRole("button", { name: title }));
  return details(title);
}

const reviewCalls = () => server.calls;

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
  navigationStub.pathname = "/admin/review";
  navigationStub.search = "";
});

const update = reviewItem({
  id: "item_update",
  lane: "proposed-update",
  normalizedDraft: { title: "Bunker Signal" },
  fieldDiffs: {
    startsAt: {
      current: "2099-06-20T04:00:00.000Z",
      proposed: "2099-06-20T03:30:00.000Z",
    },
    styles: { current: ["techno"], proposed: ["techno", "hard"] },
    ticketUrl: { current: null, proposed: "https://tickets.test/bunker" },
    notes: { current: "", proposed: [] },
    artistSlugs: { current: {}, proposed: { headliner: "posthuman", support: "" } },
  },
});

describe("Field change chips", () => {
  it("name the field with its current and proposed values, readable when empty, a list, or an object", async () => {
    const user = userEvent.setup();
    mockServer([update]);
    renderQueue();
    const panel = await open(user, "Bunker Signal");

    const name = (field: RegExp) =>
      within(panel).getByRole("checkbox", { name: field });
    expect(name(/^Starts at/)).toHaveAccessibleName(
      /Now: Fri, Jun 19, 2099 \/ 11:00 PM.*Proposed: Fri, Jun 19, 2099 \/ 10:30 PM/,
    );
    expect(name(/^Styles/)).toHaveAccessibleName(
      /Now: techno.*Proposed: techno, hard/,
    );
    expect(name(/^Ticket link/)).toHaveAccessibleName(
      /Now: None.*Proposed: https:\/\/tickets\.test\/bunker/,
    );
    expect(name(/^Notes/)).toHaveAccessibleName(/Now: None.*Proposed: None/);
    expect(name(/^Artists/)).toHaveAccessibleName(
      /Now: None.*Proposed: Headliner: posthuman, Support: None/,
    );
  });

  it("count the chosen fields on Accept selected, which is disabled at none and sends only those fields", async () => {
    const user = userEvent.setup();
    mockServer([update]);
    renderQueue();
    const panel = await open(user, "Bunker Signal");

    const accept = () =>
      within(lane("Proposed update")).getByRole("button", {
        name: /^Accept selected/,
      });
    expect(accept()).toHaveAccessibleName("Accept selected (0)");
    expect(accept()).toBeDisabled();

    await user.click(within(panel).getByRole("checkbox", { name: /^Styles/ }));
    await user.click(within(panel).getByRole("checkbox", { name: /^Starts at/ }));
    expect(accept()).toHaveAccessibleName("Accept selected (2)");
    await user.click(within(panel).getByRole("checkbox", { name: /^Starts at/ }));
    expect(accept()).toHaveAccessibleName("Accept selected (1)");

    await user.click(accept());

    expect(reviewCalls()).toEqual([
      {
        method: "POST",
        body: { action: "approve", id: "item_update", acceptedFields: ["styles"] },
      },
    ]);
  });
});

const showA = reviewItem({
  id: "item_a",
  normalizedDraft: { title: "Alpha Night", startsAt: "2099-06-13T17:00:00-05:00" },
});
const showB = reviewItem({
  id: "item_b",
  normalizedDraft: { title: "Bravo Night", startsAt: "2099-06-14T17:00:00-05:00" },
});
const showC = reviewItem({
  id: "item_c",
  normalizedDraft: { title: "Charlie Night", startsAt: "2099-06-15T17:00:00-05:00" },
});

function actionsFor(title: string) {
  return screen.getByRole("group", { name: `Actions for ${title}` });
}

function expectPendingCountsDropTo(count: number, shown: number) {
  expect(
    screen.getByRole("link", {
      name: `Review Queue, ${count} pending review${count === 1 ? "" : "s"}`,
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("listitem", { name: `Pending reviews: ${count}` }),
  ).toBeInTheDocument();
  expect(
    within(lane("New event")).getByText(`${shown} shown / ${count} pending`),
  ).toBeInTheDocument();
}

describe("Approve", () => {
  it("sends the approval, then the item leaves Pending and every pending count drops", async () => {
    const user = userEvent.setup();
    mockServer([showA, showB]);
    renderQueue();
    await screen.findByRole("button", { name: "Alpha Night" });
    expectPendingCountsDropTo(2, 2);

    await user.click(
      within(actionsFor("Alpha Night")).getByRole("button", { name: "Approve" }),
    );

    await waitFor(() => expectPendingCountsDropTo(1, 1));
    expect(reviewCalls()).toEqual([
      { method: "POST", body: { action: "approve", id: "item_a" } },
    ]);
    expect(
      screen.queryByRole("button", { name: "Alpha Night" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("status", { name: /admin status/i })).toHaveTextContent(
      "Review item approved",
    );
  });
});

describe("An action in progress", () => {
  it("shows the pressed button as pending, disables that item's buttons, and sends one request", async () => {
    const user = userEvent.setup();
    mockServer([showA, showB]);
    server.hold = true;
    renderQueue();
    await screen.findByRole("button", { name: "Alpha Night" });

    await user.click(
      within(actionsFor("Alpha Night")).getByRole("button", { name: "Approve" }),
    );

    const pending = within(actionsFor("Alpha Night"));
    expect(pending.getByRole("button", { name: "Approving…" })).toBeDisabled();
    expect(pending.getByRole("button", { name: "Reject" })).toBeDisabled();

    await user.click(pending.getByRole("button", { name: "Approving…" }));
    expect(reviewCalls()).toHaveLength(1);

    const other = within(actionsFor("Bravo Night"));
    expect(other.getByRole("button", { name: "Approve" })).toBeEnabled();
    expect(other.getByRole("button", { name: "Reject" })).toBeEnabled();
    await user.click(other.getByRole("button", { name: "Approve" }));
    expect(reviewCalls().map((call) => call.body.id)).toEqual(["item_a", "item_b"]);

    server.hold = false;
    releaseHeld();
    await waitFor(() => expectPendingCountsDropTo(0, 0));
  });
});

describe("A failed action", () => {
  it("is announced as an alert and can be sent again", async () => {
    const user = userEvent.setup();
    mockServer([showA]);
    server.failWith = 500;
    renderQueue();
    await screen.findByRole("button", { name: "Alpha Night" });

    const approve = () =>
      within(actionsFor("Alpha Night")).getByRole("button", { name: "Approve" });
    await user.click(approve());

    expect(await screen.findByRole("alert", { name: /admin error/i })).toHaveTextContent(
      "The review service is down",
    );
    expect(approve()).toBeEnabled();

    server.failWith = null;
    await user.click(approve());
    await waitFor(() => expectPendingCountsDropTo(0, 0));
    expect(reviewCalls()).toHaveLength(2);
  });
});

describe("An action that landed but could not be reloaded", () => {
  it("says it was saved and no longer offers the decision again", async () => {
    const user = userEvent.setup();
    mockServer([showA, showB]);
    server.reloadFails = true;
    renderQueue();
    await screen.findByRole("button", { name: "Alpha Night" });

    await user.click(
      within(actionsFor("Alpha Night")).getByRole("button", { name: "Approve" }),
    );

    expect(await screen.findByRole("alert", { name: /admin error/i })).toHaveTextContent(
      "Review item approved, but the list could not be reloaded. Reload the page to see the change.",
    );
    expect(
      screen.queryByRole("group", { name: "Actions for Alpha Night" }),
    ).not.toBeInTheDocument();
    expect(reviewCalls()).toHaveLength(1);
  });
});
