import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AdminShell } from "../admin-shell";
import { AdminCatalog } from "./admin-catalog";

// Event fixtures are dated in 2026; hold the clock before all of them so the
// catalog lists them under Upcoming, its default.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-01-01T18:00:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

const fetchMock = vi.fn();

const eventProvenance = {
  id: "source_event",
  title: "Family Matters listing",
  url: "https://example.com/event",
  lastVerifiedAt: "2026-05-15",
};

function makeSnapshot(startsAt: string) {
  return {
    cities: [{ id: "city_chicago", name: "Chicago", slug: "chicago" }],
    venues: [
      {
        id: "venue_smartbar",
        citySlug: "chicago",
        name: "smartbar",
        slug: "smartbar",
        neighborhood: "Wrigleyville",
        address: "3730 N Clark St",
        capacity: 400,
        source: eventProvenance,
        signals: [],
      },
    ],
    artists: [
      {
        id: "artist_posthuman",
        citySlug: "chicago",
        name: "Posthuman",
        slug: "posthuman",
        bio: "Acid and techno artist.",
        styles: ["techno"],
        showcase: true,
        source: eventProvenance,
        links: [],
      },
    ],
    events: [
      {
        id: "event_family_matters",
        citySlug: "chicago",
        title: "Family Matters feat. Posthuman",
        slug: "family-matters-posthuman",
        startsAt,
        venue: { name: "smartbar", slug: "smartbar", neighborhood: "Wrigleyville" },
        artists: [{ name: "Posthuman", slug: "posthuman" }],
        styles: ["techno", "acid"],
        source: eventProvenance,
      },
    ],
    sources: [eventProvenance],
  };
}

function serveCatalog(startsAt: string) {
  fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
    Promise.resolve({
      ok: true,
      json: async () => (init?.method ? { ok: true } : makeSnapshot(startsAt)),
    }),
  );
}

function sentInput(method: "PATCH" | "POST") {
  const call = fetchMock.mock.calls.find(
    ([, init]) => (init as RequestInit | undefined)?.method === method,
  );
  return call ? JSON.parse(String((call[1] as RequestInit).body)).input : undefined;
}

function renderCatalog() {
  render(
    <AdminShell>
      <AdminCatalog />
    </AdminShell>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
});

describe("AdminCatalog event start times", () => {
  it("shows each event's start date and time in Chicago time", async () => {
    serveCatalog("2026-05-22T02:00:00.000Z");
    renderCatalog();

    const eventRow = await screen.findByRole("listitem", {
      name: /family matters feat\. posthuman event record/i,
    });

    expect(within(eventRow).getByText("Thu, May 21, 2026 / 9:00 PM")).toBeInTheDocument();
    expect(within(eventRow).getByText("smartbar / Posthuman")).toBeInTheDocument();
  });

  it("prefills the edit form with the Chicago date and time shown in the list", async () => {
    const user = userEvent.setup({ delay: null });
    serveCatalog("2026-05-22T02:00:00.000Z");
    renderCatalog();

    const editForm = await openEventEditor(user);

    expect(
      within(editForm).getByLabelText(/starts at \(chicago time\)/i),
    ).toHaveValue("2026-05-21T21:00");
  });

  it("creates an event with its Chicago start time sent as a UTC timestamp", async () => {
    const user = userEvent.setup({ delay: null });
    serveCatalog("2026-05-22T02:00:00.000Z");
    renderCatalog();

    await user.click(await screen.findByRole("button", { name: "New event" }));
    const createForm = screen.getByRole("form", { name: /^create event$/i });
    await fillCreateEvent(user, createForm, "2026-05-21T21:00");
    await user.click(within(createForm).getByRole("button", { name: /create/i }));

    await vi.waitFor(() =>
      expect(sentInput("POST")?.startsAt).toBe("2026-05-22T02:00:00.000Z"),
    );
  });

  it("keeps a stored Postgres start time at the same moment when saved unchanged", async () => {
    const user = userEvent.setup({ delay: null });
    serveCatalog("2026-05-22 02:00:45+00");
    renderCatalog();

    const eventRow = await screen.findByRole("listitem", {
      name: /family matters feat\. posthuman event record/i,
    });
    expect(within(eventRow).getByText("Thu, May 21, 2026 / 9:00 PM")).toBeInTheDocument();

    const editForm = await openEventEditor(user);
    await user.click(within(editForm).getByRole("button", { name: /save changes/i }));

    await vi.waitFor(() =>
      expect(sentInput("PATCH")?.startsAt).toBe("2026-05-22T02:00:45.000Z"),
    );
  });

  it("sends a changed start time as a UTC timestamp", async () => {
    const user = userEvent.setup({ delay: null });
    serveCatalog("2026-05-22T02:00:00.000Z");
    renderCatalog();

    const editForm = await openEventEditor(user);
    const startsAt = within(editForm).getByLabelText(/starts at \(chicago time\)/i);
    await user.clear(startsAt);
    await user.type(startsAt, "2026-01-14T23:00");
    await user.click(within(editForm).getByRole("button", { name: /save changes/i }));

    await vi.waitFor(() =>
      expect(sentInput("PATCH")?.startsAt).toBe("2026-01-15T05:00:00.000Z"),
    );
  });

  it("refuses a start time Chicago skips when clocks spring forward", async () => {
    const user = userEvent.setup({ delay: null });
    serveCatalog("2026-05-22T02:00:00.000Z");
    renderCatalog();

    await user.click(await screen.findByRole("button", { name: "New event" }));
    const createForm = screen.getByRole("form", { name: /^create event$/i });
    await fillCreateEvent(user, createForm, "2026-03-08T02:30");
    await user.click(within(createForm).getByRole("button", { name: /create/i }));

    const startsAt = within(createForm).getByLabelText(/starts at \(chicago time\)/i);
    expect(startsAt).toBeInvalid();
    expect(startsAt).toHaveAccessibleDescription(/does not exist in Chicago/i);
    expect(startsAt).toHaveFocus();
    expect(sentInput("POST")).toBeUndefined();
  });
});

async function openEventEditor(user: ReturnType<typeof userEvent.setup>) {
  const eventRow = await screen.findByRole("listitem", {
    name: /family matters feat\. posthuman event record/i,
  });
  await user.click(
    within(eventRow).getByRole("button", {
      name: "Edit Family Matters feat. Posthuman",
    }),
  );
  return within(eventRow).getByRole("form", {
    name: /edit family matters feat\. posthuman/i,
  });
}

async function fillCreateEvent(
  user: ReturnType<typeof userEvent.setup>,
  form: HTMLElement,
  chicagoStart: string,
) {
  const field = within(form);
  await user.type(field.getByLabelText(/event title/i), "Late Shift");
  await user.type(field.getByLabelText(/event slug/i), "late-shift");
  await user.type(field.getByLabelText(/starts at \(chicago time\)/i), chicagoStart);
  await user.selectOptions(field.getByLabelText("Venue"), "smartbar");
  await user.click(field.getByRole("checkbox", { name: "Posthuman" }));
  await user.click(within(field.getByRole("group", { name: "Styles" })).getByRole("checkbox", { name: "techno" }));
  await user.type(field.getByLabelText(/source title/i), "Late Shift listing");
  await user.type(field.getByLabelText(/source url/i), "https://example.com/late");
  await user.type(field.getByLabelText(/last verified/i), "2026-05-19");
}
