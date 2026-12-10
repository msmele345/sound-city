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
    const user = userEvent.setup({ delay: null });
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
    const user = userEvent.setup({ delay: null });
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

function details(title: string) {
  return screen.getByRole("region", { name: `Details for ${title}` });
}

describe("Review item disclosure", () => {
  const longTitle =
    "An Extremely Long Warehouse Night Title That Would Once Have Been Cut Off With An Ellipsis Before Anyone Could Read It";

  it("opens and closes by keyboard under the item's full title", async () => {
    const user = userEvent.setup({ delay: null });
    mockQueue([reviewItem({ id: "item_long", normalizedDraft: { title: longTitle } })]);
    renderQueue();

    const toggle = await screen.findByRole("button", { name: longTitle });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    toggle.focus();
    await user.keyboard("{Enter}");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(details(longTitle)).toBeInTheDocument();

    await user.keyboard(" ");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("region", { name: `Details for ${longTitle}` }),
    ).not.toBeInTheDocument();
  });
});

describe("Review item draft", () => {
  const draft = {
    title: "Original Warehouse Night",
    venueSlug: "smartbar",
    artistSlugs: ["posthuman"],
    startsAt: "2026-06-13T22:00:00.000Z",
    ticketUrl: "https://tickets.test/night",
    notes: "",
  };

  it("labels pending draft fields in plain words and keeps them editable", async () => {
    const user = userEvent.setup({ delay: null });
    mockQueue([reviewItem({ normalizedDraft: draft })]);
    renderQueue();

    await user.click(
      await screen.findByRole("button", { name: "Original Warehouse Night" }),
    );

    const form = screen.getByRole("form", {
      name: /edit original warehouse night/i,
    });
    const title = within(form).getByLabelText("Title");
    expect(title).toHaveValue("Original Warehouse Night");
    expect(within(form).getByLabelText("Venue")).toHaveValue("smartbar");
    expect(within(form).getByLabelText("Artists")).toHaveValue("posthuman");
    expect(within(form).getByLabelText("Starts at (Chicago time)")).toBeInTheDocument();
    expect(within(form).getByLabelText("Ticket link")).toBeInTheDocument();
    await user.clear(title);
    await user.type(title, "Renamed");
    expect(title).toHaveValue("Renamed");
  });

  it("shows an approved draft as read-only text with no form", async () => {
    const user = userEvent.setup({ delay: null });
    navigationStub.search = "?status=approved";
    mockQueue([
      reviewItem({ status: "approved", normalizedDraft: draft }),
    ]);
    renderQueue();

    await user.click(
      await screen.findByRole("button", { name: "Original Warehouse Night" }),
    );

    const panel = details("Original Warehouse Night");
    expect(within(panel).getByText("Venue")).toBeInTheDocument();
    expect(within(panel).getByText("smartbar")).toBeInTheDocument();
    expect(within(panel).getByText("posthuman")).toBeInTheDocument();
    expect(
      within(panel).getByText("Sat, Jun 13, 2026 / 5:00 PM"),
    ).toBeInTheDocument();
    expect(within(panel).queryByText("Notes")).not.toBeInTheDocument();
    expect(within(panel).queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /save draft/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /approve/i }),
    ).not.toBeInTheDocument();
  });

  it("shows a rejected draft as read-only text with no form", async () => {
    const user = userEvent.setup({ delay: null });
    navigationStub.search = "?status=rejected";
    mockQueue([
      reviewItem({ status: "rejected", normalizedDraft: draft }),
    ]);
    renderQueue();

    await user.click(
      await screen.findByRole("button", { name: "Original Warehouse Night" }),
    );

    expect(
      screen.queryByRole("form", { name: /edit original warehouse night/i }),
    ).not.toBeInTheDocument();
    expect(
      within(details("Original Warehouse Night")).getByText("smartbar"),
    ).toBeInTheDocument();
  });
});

describe("Review item field changes", () => {
  const fieldDiffs = {
    startsAt: {
      current: "2099-06-20T04:00:00.000Z",
      proposed: "2099-06-20T03:30:00.000Z",
    },
    styles: { current: ["techno"], proposed: ["techno", "hard"] },
  };

  it("offers readable checkboxes for a pending proposed update", async () => {
    const user = userEvent.setup({ delay: null });
    mockQueue([
      reviewItem({
        lane: "proposed-update",
        normalizedDraft: { title: "Bunker Signal" },
        fieldDiffs,
      }),
    ]);
    renderQueue();

    await user.click(await screen.findByRole("button", { name: "Bunker Signal" }));

    const panel = details("Bunker Signal");
    expect(within(panel).getByRole("checkbox", { name: /starts at/i })).not.toBeChecked();
    const styles = within(panel).getByRole("checkbox", { name: /styles/i });
    expect(styles).toHaveAccessibleName(/techno, hard/);
    await user.click(styles);
    await user.click(screen.getByRole("button", { name: "Accept selected (1)" }));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/review-items",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"acceptedFields":["styles"]'),
      }),
    );
  });

  it("lists decided changes as read-only text", async () => {
    const user = userEvent.setup({ delay: null });
    navigationStub.search = "?status=approved";
    mockQueue([
      reviewItem({
        lane: "proposed-update",
        status: "approved",
        normalizedDraft: { title: "Bunker Signal" },
        fieldDiffs,
      }),
    ]);
    renderQueue();

    await user.click(await screen.findByRole("button", { name: "Bunker Signal" }));

    const panel = details("Bunker Signal");
    expect(within(panel).getByText(/Styles:.*techno.*→.*techno, hard/)).toBeInTheDocument();
    expect(
      within(panel).getByText(
        "Starts at: Fri, Jun 19, 2099 / 11:00 PM → Fri, Jun 19, 2099 / 10:30 PM",
      ),
    ).toBeInTheDocument();
    expect(within(panel).queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("omits the section when an item has no changes", async () => {
    const user = userEvent.setup({ delay: null });
    mockQueue([reviewItem({ normalizedDraft: { title: "Late Shift" }, fieldDiffs: null })]);
    renderQueue();

    await user.click(await screen.findByRole("button", { name: "Late Shift" }));

    expect(
      within(details("Late Shift")).queryByText("Field changes"),
    ).not.toBeInTheDocument();
  });
});

describe("Review item evidence", () => {
  it("links every http source URL by site name with the full URL on inspection", async () => {
    const user = userEvent.setup({ delay: null });
    mockQueue([
      reviewItem({
        normalizedDraft: { title: "Late Shift" },
        evidence: {
          sourceUrls: [
            "https://ra.co/events/123",
            "https://smartbarchicago.com/calendar",
            "https://fixtures.test/third",
          ],
          excerpts: [],
          contentHashes: [],
        },
      }),
    ]);
    renderQueue();

    await user.click(await screen.findByRole("button", { name: "Late Shift" }));

    const links = within(details("Late Shift")).getAllByRole("link");
    expect(links).toHaveLength(3);
    const ra = within(details("Late Shift")).getByRole("link", {
      name: "Resident Advisor",
    });
    expect(ra).toHaveAttribute("href", "https://ra.co/events/123");
    expect(ra).toHaveAttribute("title", "https://ra.co/events/123");
    expect(ra).toHaveAttribute("target", "_blank");
    expect(ra).toHaveAttribute("rel", "noopener noreferrer");
    expect(
      within(details("Late Shift")).getByRole("link", { name: "fixtures.test" }),
    ).toHaveAttribute("href", "https://fixtures.test/third");
  });

  it("shows a value that is not an http URL as plain text", async () => {
    const user = userEvent.setup({ delay: null });
    mockQueue([
      reviewItem({
        normalizedDraft: { title: "Late Shift" },
        evidence: {
          sourceUrls: ["javascript:alert(1)", "flyer taped to the door"],
          excerpts: [],
          contentHashes: [],
        },
      }),
    ]);
    renderQueue();

    await user.click(await screen.findByRole("button", { name: "Late Shift" }));

    const panel = details("Late Shift");
    expect(within(panel).queryByRole("link")).not.toBeInTheDocument();
    expect(within(panel).getByText("javascript:alert(1)")).toBeInTheDocument();
    expect(within(panel).getByText("flyer taped to the door")).toBeInTheDocument();
  });

  it("says so when an item has no evidence", async () => {
    const user = userEvent.setup({ delay: null });
    mockQueue([
      reviewItem({
        normalizedDraft: { title: "Late Shift" },
        evidence: undefined,
      }),
    ]);
    renderQueue();

    await user.click(await screen.findByRole("button", { name: "Late Shift" }));

    expect(
      within(details("Late Shift")).getByText("No evidence links for this item."),
    ).toBeInTheDocument();
  });
});

describe("Review history", () => {
  it("reads a rejection as a status, Chicago time, reason, and published ID", async () => {
    navigationStub.search = "?status=all";
    mockQueue([
      reviewItem({
        id: "item_rejected",
        status: "rejected",
        normalizedDraft: { title: "Basement Mixer" },
        reviewedAt: "2026-06-12T15:30:00.000Z",
        rejectionReason: "Duplicate of an event already in the catalog.",
        reviewNotes: "Same night as the Friday party.",
        publishedEntityId: "event_basement_mixer",
      }),
    ]);
    renderQueue();

    const entry = await screen.findByRole("listitem", {
      name: /^basement mixer review item$/i,
    });
    expect(within(entry).getByText(/Rejected/)).toBeInTheDocument();
    expect(
      within(entry).getByText(/Reviewed Fri, Jun 12, 2026 \/ 10:30 AM/),
    ).toBeInTheDocument();
    expect(
      within(entry).getByText("Duplicate of an event already in the catalog."),
    ).toBeInTheDocument();
    expect(
      within(entry).getByText("Same night as the Friday party."),
    ).toBeInTheDocument();
    expect(within(entry).getByText("event_basement_mixer")).toBeInTheDocument();
  });

  it("leaves out labels that have no value", async () => {
    mockQueue([reviewItem({ normalizedDraft: { title: "Late Shift" } })]);
    renderQueue();

    const entry = await screen.findByRole("listitem", {
      name: /^late shift review item$/i,
    });
    expect(within(entry).getByText(/Pending/)).toBeInTheDocument();
    expect(within(entry).queryByText(/reviewed/i)).not.toBeInTheDocument();
    expect(within(entry).queryByText(/reason/i)).not.toBeInTheDocument();
    expect(within(entry).queryByText(/published/i)).not.toBeInTheDocument();
  });
});

describe("Review Queue section landmarks and index markers", () => {
  it("points every section label at a real heading and renders unique ordered index markers", async () => {
    mockQueue([pendingNewEvent]);
    renderQueue();

    await screen.findByRole("button", { name: "Late Shift Control Room" });

    const headingsById = new Map(
      screen
        .getAllByRole("heading")
        .filter((heading) => heading.id)
        .map((heading) => [heading.id, heading]),
    );
    const labelledSections = Array.from(
      document.querySelectorAll("section[aria-labelledby]"),
    );
    expect(labelledSections.length).toBeGreaterThanOrEqual(2);
    for (const section of labelledSections) {
      const headingId = section.getAttribute("aria-labelledby");
      expect(headingId).toBeTruthy();
      expect(headingId ? headingsById.has(headingId) : false).toBe(true);
    }

    expect(
      screen.getAllByText(/^Review \/ 0\d$/i).map((marker) => marker.textContent),
    ).toEqual(["Review / 01", "Review / 02"]);
  });
});
