import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

const server = {
  items: [] as Item[],
  calls: [] as Call[],
  failWith: null as number | null,
  reloadFails: false,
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
    // A copy, as a real response is: the client must never hold the objects
    // the fake server later marks approved or rejected.
    const ok = (body: unknown) =>
      Promise.resolve({ ok: true, json: async () => structuredClone(body) });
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
    const user = userEvent.setup({ delay: null });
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
    const user = userEvent.setup({ delay: null });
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
    const user = userEvent.setup({ delay: null });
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
    const user = userEvent.setup({ delay: null });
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
    const user = userEvent.setup({ delay: null });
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
    const user = userEvent.setup({ delay: null });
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

describe("Draft editor", () => {
  const draft = {
    title: "Original Warehouse Night",
    venueSlug: "smartbar",
    artistSlugs: ["posthuman", "dj-two"],
    startsAt: "2099-06-13T17:00:00-05:00",
    ticketUrl: "https://tickets.test/night",
    notes: null,
    capacity: 120,
    styles: ["house"],
    meta: { door: "21+" },
  };
  const draftItem = reviewItem({ id: "item_draft", normalizedDraft: draft });

  async function openEditor(user: ReturnType<typeof userEvent.setup>) {
    mockServer([draftItem]);
    renderQueue();
    await open(user, "Original Warehouse Night");
    return screen.getByRole("form", { name: "Edit Original Warehouse Night" });
  }

  it("labels every field in plain words, one list entry per line, and the start in Chicago time", async () => {
    const user = userEvent.setup({ delay: null });
    const form = await openEditor(user);

    expect(within(form).getByLabelText("Title")).toHaveValue("Original Warehouse Night");
    expect(within(form).getByLabelText("Artists")).toHaveValue("posthuman\ndj-two");
    expect(within(form).getByLabelText("Styles")).toHaveValue("house");
    expect(within(form).getByLabelText("Starts at (Chicago time)")).toHaveValue(
      "2099-06-13T17:00",
    );
    expect(within(form).getByLabelText("Capacity")).toHaveValue(120);
    expect(within(form).getByText("Meta")).toBeInTheDocument();
    expect(within(form).getByText("Door: 21+")).toBeInTheDocument();
  });

  it("saves an untouched draft exactly as stored, start offset and key names included", async () => {
    const user = userEvent.setup({ delay: null });
    const form = await openEditor(user);

    await user.click(within(form).getByRole("button", { name: "Save draft" }));

    await waitFor(() => expect(reviewCalls()).toHaveLength(1));
    expect(reviewCalls()[0]).toEqual({
      method: "PATCH",
      body: { id: "item_draft", input: { normalizedDraft: draft } },
    });
    expect(JSON.stringify((reviewCalls()[0].body.input as Record<string, unknown>).normalizedDraft)).toBe(
      JSON.stringify(draft),
    );
  });

  it("saves the current form values: a changed Chicago start goes out as UTC and lists as arrays", async () => {
    const user = userEvent.setup({ delay: null });
    const form = await openEditor(user);

    fireEvent.change(within(form).getByLabelText("Starts at (Chicago time)"), {
      target: { value: "2099-06-13T20:30" },
    });
    await user.clear(within(form).getByLabelText("Artists"));
    await user.type(within(form).getByLabelText("Artists"), "posthuman{Enter}  {Enter}dj-three");
    await user.clear(within(form).getByLabelText("Capacity"));
    await user.type(within(form).getByLabelText("Title"), " II");

    await user.click(within(form).getByRole("button", { name: "Save draft" }));

    await waitFor(() => expect(reviewCalls()).toHaveLength(1));
    expect(reviewCalls()[0].body).toEqual({
      id: "item_draft",
      input: {
        normalizedDraft: {
          ...draft,
          title: "Original Warehouse Night II",
          startsAt: "2099-06-14T01:30:00.000Z",
          artistSlugs: ["posthuman", "dj-three"],
          capacity: null,
        },
      },
    });
  });

  it("approves with the current form values and clears the item from Pending", async () => {
    const user = userEvent.setup({ delay: null });
    const form = await openEditor(user);

    await user.clear(within(form).getByLabelText("Title"));
    await user.type(within(form).getByLabelText("Title"), "Revised Night");
    await user.click(within(form).getByRole("button", { name: "Approve with edits" }));

    await waitFor(() => expect(reviewCalls()).toHaveLength(1));
    expect(reviewCalls()[0]).toEqual({
      method: "POST",
      body: {
        action: "approve",
        id: "item_draft",
        editedDraft: { ...draft, title: "Revised Night" },
      },
    });
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Revised Night" }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("listitem", { name: "Pending reviews: 0" }),
    ).toBeInTheDocument();
  });
});

describe("Reject", () => {
  async function startReject(user: ReturnType<typeof userEvent.setup>) {
    mockServer([showA, showB]);
    renderQueue();
    await screen.findByRole("button", { name: "Alpha Night" });
    await user.click(
      within(actionsFor("Alpha Night")).getByRole("button", { name: "Reject" }),
    );
    return screen.getByRole("form", { name: "Reject review item" });
  }

  it("moves focus to Reason on open and back to Reject on Cancel", async () => {
    const user = userEvent.setup({ delay: null });
    const form = await startReject(user);

    expect(within(form).getByLabelText("Reason")).toHaveFocus();

    await user.click(within(form).getByRole("button", { name: "Cancel" }));

    expect(
      within(actionsFor("Alpha Night")).getByRole("button", { name: "Reject" }),
    ).toHaveFocus();
    expect(reviewCalls()).toHaveLength(0);
  });

  it("refuses a reason of only spaces with an error and sends nothing", async () => {
    const user = userEvent.setup({ delay: null });
    const form = await startReject(user);

    await user.type(within(form).getByLabelText("Reason"), "   ");
    await user.click(within(form).getByRole("button", { name: "Confirm" }));

    expect(within(form).getByLabelText("Reason")).toHaveAccessibleDescription(
      "Enter a reason for rejecting this item.",
    );
    expect(within(form).getByLabelText("Reason")).toHaveFocus();
    expect(reviewCalls()).toHaveLength(0);
  });

  it("sends the trimmed reason and notes, then the item leaves Pending", async () => {
    const user = userEvent.setup({ delay: null });
    const form = await startReject(user);

    await user.type(within(form).getByLabelText("Reason"), "  Not a real show ");
    await user.type(within(form).getByLabelText("Notes"), "Checked the venue calendar");
    await user.click(within(form).getByRole("button", { name: "Confirm" }));

    await waitFor(() => expectPendingCountsDropTo(1, 1));
    expect(reviewCalls()).toEqual([
      {
        method: "POST",
        body: {
          action: "reject",
          id: "item_a",
          reason: "Not a real show",
          notes: "Checked the venue calendar",
        },
      },
    ]);
  });

  it("leaves notes out when none are given", async () => {
    const user = userEvent.setup({ delay: null });
    const form = await startReject(user);

    await user.type(within(form).getByLabelText("Reason"), "Duplicate");
    await user.click(within(form).getByRole("button", { name: "Confirm" }));

    await waitFor(() => expect(reviewCalls()).toHaveLength(1));
    expect(reviewCalls()[0].body).toEqual({
      action: "reject",
      id: "item_a",
      reason: "Duplicate",
    });
  });

  it("shows Rejecting… and blocks a second confirm while the request is open", async () => {
    const user = userEvent.setup({ delay: null });
    const form = await startReject(user);
    server.hold = true;

    await user.type(within(form).getByLabelText("Reason"), "Duplicate");
    await user.click(within(form).getByRole("button", { name: "Confirm" }));

    expect(within(form).getByRole("button", { name: "Rejecting…" })).toBeDisabled();
    expect(within(form).getByRole("button", { name: "Cancel" })).toBeDisabled();
    await user.click(within(form).getByRole("button", { name: "Rejecting…" }));
    expect(reviewCalls()).toHaveLength(1);

    server.hold = false;
    releaseHeld();
    await waitFor(() => expectPendingCountsDropTo(1, 1));
  });

  it("keeps the typed reason and notes when the request fails, and sends them again on retry", async () => {
    const user = userEvent.setup({ delay: null });
    const form = await startReject(user);
    server.failWith = 500;

    await user.type(within(form).getByLabelText("Reason"), "Duplicate");
    await user.type(within(form).getByLabelText("Notes"), "See Bravo");
    await user.click(within(form).getByRole("button", { name: "Confirm" }));

    expect(await screen.findByRole("alert", { name: /admin error/i })).toHaveTextContent(
      "The review service is down",
    );
    expect(within(form).getByLabelText("Reason")).toHaveValue("Duplicate");
    expect(within(form).getByLabelText("Notes")).toHaveValue("See Bravo");

    server.failWith = null;
    await user.click(within(form).getByRole("button", { name: "Confirm" }));

    await waitFor(() => expectPendingCountsDropTo(1, 1));
    expect(reviewCalls().map((call) => call.body)).toEqual([
      { action: "reject", id: "item_a", reason: "Duplicate", notes: "See Bravo" },
      { action: "reject", id: "item_a", reason: "Duplicate", notes: "See Bravo" },
    ]);
  });
});

describe("A failed action keeps the maintainer's work", () => {
  it("keeps draft edits when Save draft fails, and a retry sends them again", async () => {
    const user = userEvent.setup({ delay: null });
    mockServer([reviewItem({ id: "item_draft", normalizedDraft: { title: "Draft Night", styles: ["house"] } })]);
    server.failWith = 500;
    renderQueue();
    const panel = await open(user, "Draft Night");
    const form = within(panel).getByRole("form", { name: "Edit Draft Night" });

    await user.type(within(form).getByLabelText("Title"), " Two");
    await user.type(within(form).getByLabelText("Styles"), "{Enter}techno");
    await user.click(within(form).getByRole("button", { name: "Save draft" }));

    expect(await screen.findByRole("alert", { name: /admin error/i })).toHaveTextContent(
      "The review service is down",
    );
    expect(within(form).getByLabelText("Title")).toHaveValue("Draft Night Two");
    expect(within(form).getByRole("button", { name: "Save draft" })).toBeEnabled();
    expect(within(form).getByRole("button", { name: "Save draft" })).toHaveFocus();

    server.failWith = null;
    await user.click(within(form).getByRole("button", { name: "Save draft" }));

    await waitFor(() => expect(reviewCalls()).toHaveLength(2));
    expect(reviewCalls()[1].body).toEqual({
      id: "item_draft",
      input: { normalizedDraft: { title: "Draft Night Two", styles: ["house", "techno"] } },
    });
    expect(screen.getByRole("status", { name: /admin status/i })).toHaveTextContent(
      "Draft saved",
    );
  });

  it("keeps the checked fields when Accept selected fails", async () => {
    const user = userEvent.setup({ delay: null });
    mockServer([update]);
    server.failWith = 500;
    renderQueue();
    const panel = await open(user, "Bunker Signal");

    await user.click(within(panel).getByRole("checkbox", { name: /^Styles/ }));
    await user.click(
      within(lane("Proposed update")).getByRole("button", { name: "Accept selected (1)" }),
    );

    await screen.findByRole("alert", { name: /admin error/i });
    expect(within(panel).getByRole("checkbox", { name: /^Styles/ })).toBeChecked();
    expect(
      within(lane("Proposed update")).getByRole("button", { name: "Accept selected (1)" }),
    ).toBeEnabled();
  });

  it("keeps the focus on Approve with edits after a failure", async () => {
    const user = userEvent.setup({ delay: null });
    mockServer([reviewItem({ id: "item_draft", normalizedDraft: { title: "Draft Night" } })]);
    server.failWith = 500;
    renderQueue();
    const panel = await open(user, "Draft Night");

    await user.click(within(panel).getByRole("button", { name: "Approve with edits" }));

    await screen.findByRole("alert", { name: /admin error/i });
    await waitFor(() =>
      expect(within(panel).getByRole("button", { name: "Approve with edits" })).toHaveFocus(),
    );
  });
});

describe("A start time that cannot be sent", () => {
  it("shows the problem on the field, focuses it, and sends nothing", async () => {
    const user = userEvent.setup({ delay: null });
    mockServer([
      reviewItem({
        id: "item_draft",
        normalizedDraft: { title: "Draft Night", startsAt: "2099-06-13T17:00:00-05:00" },
      }),
    ]);
    renderQueue();
    const panel = await open(user, "Draft Night");
    const start = within(panel).getByLabelText("Starts at (Chicago time)");

    fireEvent.change(start, { target: { value: "" } });
    await user.click(within(panel).getByRole("button", { name: "Save draft" }));

    expect(start).toHaveAccessibleDescription("Enter a start date and time.");
    expect(start).toHaveFocus();
    expect(reviewCalls()).toHaveLength(0);
  });
});

describe("After a decision", () => {
  async function approve(user: ReturnType<typeof userEvent.setup>, title: string) {
    await user.click(
      within(actionsFor(title)).getByRole("button", { name: "Approve" }),
    );
  }

  it("moves focus to the next item when the decided one leaves Pending", async () => {
    const user = userEvent.setup({ delay: null });
    mockServer([showA, showB, showC]);
    renderQueue();
    await screen.findByRole("button", { name: "Alpha Night" });

    await approve(user, "Bravo Night");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Charlie Night" })).toHaveFocus(),
    );
  });

  it("moves focus to the previous item when the last one is decided", async () => {
    const user = userEvent.setup({ delay: null });
    mockServer([showA, showB, showC]);
    renderQueue();
    await screen.findByRole("button", { name: "Alpha Night" });

    await approve(user, "Charlie Night");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Bravo Night" })).toHaveFocus(),
    );
  });

  it("moves focus to the lane heading when the lane is empty", async () => {
    const user = userEvent.setup({ delay: null });
    mockServer([showA]);
    renderQueue();
    await screen.findByRole("button", { name: "Alpha Night" });

    await approve(user, "Alpha Night");

    await waitFor(() =>
      expect(
        within(lane("New event")).getByRole("heading", { name: "New event" }),
      ).toHaveFocus(),
    );
  });

  it("keeps focus on the decided item's own button while it stays listed under All", async () => {
    const user = userEvent.setup({ delay: null });
    navigationStub.search = "?status=all";
    mockServer([showA, showB]);
    renderQueue();
    await screen.findByRole("button", { name: "Alpha Night" });

    await approve(user, "Alpha Night");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Alpha Night" })).toHaveFocus(),
    );
  });

  it("leaves focus where the maintainer moved it while the decision was in flight", async () => {
    const user = userEvent.setup({ delay: null });
    mockServer([showA, showB, showC]);
    server.hold = true;
    renderQueue();
    await screen.findByRole("button", { name: "Alpha Night" });

    await approve(user, "Alpha Night");
    await user.click(screen.getByRole("button", { name: "Charlie Night" }));
    server.hold = false;
    releaseHeld();

    await waitFor(() => expectPendingCountsDropTo(2, 2));
    expect(screen.getByRole("button", { name: "Charlie Night" })).toHaveFocus();
  });

  it("still moves focus when a second click on the pending button left it on the page", async () => {
    const user = userEvent.setup({ delay: null });
    mockServer([showA, showB]);
    server.hold = true;
    renderQueue();
    await screen.findByRole("button", { name: "Alpha Night" });

    await approve(user, "Alpha Night");
    // A click on a disabled button focuses the nearest focusable ancestor.
    screen.getByRole("main").focus();
    server.hold = false;
    releaseHeld();

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Bravo Night" })).toHaveFocus(),
    );
  });

  it("leaves focus alone when the decision fails", async () => {
    const user = userEvent.setup({ delay: null });
    mockServer([showA, showB]);
    server.failWith = 500;
    renderQueue();
    await screen.findByRole("button", { name: "Alpha Night" });

    await approve(user, "Alpha Night");

    await screen.findByRole("alert", { name: /admin error/i });
    expect(screen.getByRole("button", { name: "Alpha Night" })).not.toHaveFocus();
    expect(screen.getByRole("button", { name: "Bravo Night" })).not.toHaveFocus();
  });
});

describe("Accept selected", () => {
  it("takes the item out of Pending and drops the pending counts once it lands", async () => {
    const user = userEvent.setup({ delay: null });
    mockServer([update, showA]);
    renderQueue();
    const panel = await open(user, "Bunker Signal");

    await user.click(within(panel).getByRole("checkbox", { name: /^Ticket link/ }));
    await user.click(
      within(lane("Proposed update")).getByRole("button", { name: "Accept selected (1)" }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole("listitem", { name: "Pending reviews: 1" }),
      ).toBeInTheDocument(),
    );
    expect(
      within(lane("Proposed update")).getByText("0 shown / 0 pending"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Review Queue, 1 pending review" }),
    ).toBeInTheDocument();
    expect(reviewCalls()[0].body).toEqual({
      action: "approve",
      id: "item_update",
      acceptedFields: ["ticketUrl"],
    });
  });
});
