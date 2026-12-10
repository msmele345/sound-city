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

function provenance(id: string, title: string, lastVerifiedAt = "2026-05-15") {
  return { id, title, url: `https://example.com/${id}`, lastVerifiedAt };
}

function makeSnapshot({
  venueName = "smartbar",
  lastVerifiedAt = "2026-05-15",
}: { venueName?: string; lastVerifiedAt?: string } = {}) {
  return {
    cities: [{ id: "city_chicago", name: "Chicago", slug: "chicago" }],
    venues: [
      {
        id: "venue_smartbar",
        citySlug: "chicago",
        name: venueName,
        slug: "smartbar",
        neighborhood: "Wrigleyville",
        address: "3730 N Clark St",
        capacity: 400,
        source: provenance("source_smartbar", "smartbar venue page", lastVerifiedAt),
        signals: [
          {
            id: "signal_smartbar_sound",
            venueSlug: "smartbar",
            category: "sound",
            value: "Basement room with a heavy system.",
            source: provenance("source_smartbar_sound", "smartbar sound notes"),
          },
        ],
      },
      {
        id: "venue_podlasie",
        citySlug: "chicago",
        name: "Podlasie Club",
        slug: "podlasie-club",
        neighborhood: "Avondale",
        address: "2918 N Central Park Ave",
        capacity: null,
        source: provenance("source_podlasie", "Podlasie listings"),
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
        styles: ["techno", "acid"],
        showcase: true,
        source: provenance("source_posthuman", "Posthuman profile page"),
        links: [
          {
            id: "link_posthuman_ra",
            artistSlug: "posthuman",
            kind: "resident-advisor",
            label: "Resident Advisor profile",
            url: "https://example.com/posthuman-ra",
            source: provenance("source_posthuman_ra", "Resident Advisor profile"),
          },
        ],
      },
    ],
    events: [
      {
        id: "event_family_matters",
        citySlug: "chicago",
        title: "Family Matters",
        slug: "family-matters",
        startsAt: "2026-05-22T02:00:00.000Z",
        venue: { name: venueName, slug: "smartbar", neighborhood: "Wrigleyville" },
        artists: [{ name: "Posthuman", slug: "posthuman" }],
        styles: ["techno", "acid"],
        source: provenance("source_event", "Family Matters event page"),
      },
    ],
    sources: [provenance("source_event", "Family Matters event page")],
  };
}

function reply(body: unknown, ok = true) {
  return Promise.resolve({ ok, json: async () => body });
}

/** Serves the catalog and accepts every change. */
function serveCatalog(snapshot = makeSnapshot()) {
  fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
    init?.method ? reply({ ok: true }) : reply(snapshot),
  );
}

function sentBodies(method: string) {
  return fetchMock.mock.calls
    .filter(([, init]) => (init as RequestInit | undefined)?.method === method)
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)));
}

async function renderCatalog() {
  render(
    <AdminShell>
      <AdminCatalog />
    </AdminShell>,
  );
  await screen.findByRole("heading", { name: /^venues$/i });
}

const editors = [
  { row: "smartbar venue record", button: "Edit smartbar", form: "Edit smartbar" },
  { row: "Posthuman artist record", button: "Edit Posthuman", form: "Edit Posthuman" },
  { row: "Family Matters event record", button: "Edit Family Matters", form: "Edit Family Matters" },
  {
    row: "Resident Advisor profile artist link record",
    button: "Edit Resident Advisor profile",
    form: "Edit Resident Advisor profile",
  },
  {
    row: "sound venue signal record",
    button: "Edit sound signal",
    form: "Edit sound signal",
  },
] as const;

function row(name: string) {
  return screen.getByRole("listitem", { name });
}

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AdminCatalog edit forms", () => {
  it("starts every editor closed behind an Edit button naming its record", async () => {
    serveCatalog();
    await renderCatalog();

    for (const editor of editors) {
      const record = row(editor.row);
      expect(
        within(record).getByRole("button", { name: editor.button }),
      ).toHaveAttribute("aria-expanded", "false");
      expect(
        within(record).queryByRole("form", { name: editor.form }),
      ).not.toBeInTheDocument();
    }
  });

  it("opens and closes each editor from the keyboard", async () => {
    const user = userEvent.setup({ delay: null });
    serveCatalog();
    await renderCatalog();

    for (const editor of editors) {
      const record = row(editor.row);
      const toggle = within(record).getByRole("button", { name: editor.button });
      toggle.focus();
      await user.keyboard("{Enter}");
      expect(toggle).toHaveAttribute("aria-expanded", "true");
      expect(within(record).getByRole("form", { name: editor.form })).toBeVisible();

      await user.keyboard(" ");
      expect(toggle).toHaveAttribute("aria-expanded", "false");
      expect(
        within(record).queryByRole("form", { name: editor.form }),
      ).not.toBeInTheDocument();
    }
  });

  async function openEditor(user: User, editor: (typeof editors)[number]) {
    const record = row(editor.row);
    await user.click(within(record).getByRole("button", { name: editor.button }));
    return within(record).getByRole("form", { name: editor.form });
  }

  it.each([
    {
      editor: editors[0],
      ownSlug: "Venue slug",
      values: {
        "Venue name": "smartbar",
        Neighborhood: "Wrigleyville",
        Address: "3730 N Clark St",
        Capacity: 400,
        "Source title": "smartbar venue page",
        "Source URL": "https://example.com/source_smartbar",
        "Last verified": "2026-05-15",
      },
    },
    {
      editor: editors[1],
      ownSlug: "Artist slug",
      values: {
        "Artist name": "Posthuman",
        Bio: "Acid and techno artist.",
        "Source title": "Posthuman profile page",
      },
      checked: { "Showcase artist": true, techno: true, acid: true, house: false },
    },
    {
      editor: editors[2],
      ownSlug: "Event slug",
      values: {
        "Event title": "Family Matters",
        "Starts at (Chicago time)": "2026-05-21T21:00",
        Venue: "smartbar",
        "Source title": "Family Matters event page",
      },
      checked: { techno: true, acid: true, house: false },
    },
    {
      editor: editors[3],
      ownSlug: "Artist slug",
      values: {
        Label: "Resident Advisor profile",
        "Link URL": "https://example.com/posthuman-ra",
        "Source title": "Resident Advisor profile",
      },
      checked: { "Resident Advisor": true },
    },
    {
      editor: editors[4],
      ownSlug: "Venue slug",
      values: {
        Value: "Basement room with a heavy system.",
        "Source title": "smartbar sound notes",
      },
      checked: { Sound: true },
    },
  ])("prefills $editor.form with the record's current values and no $ownSlug field", async ({ editor, ownSlug, values, checked }) => {
    const user = userEvent.setup({ delay: null });
    serveCatalog();
    await renderCatalog();

    const form = within(await openEditor(user, editor));
    for (const [label, value] of Object.entries(values)) {
      expect(form.getByLabelText(label)).toHaveValue(value);
    }
    for (const [label, value] of Object.entries(checked ?? {})) {
      expect(form.getByLabelText(label)).toHaveProperty("checked", value);
    }
    expect(form.queryByLabelText(ownSlug)).not.toBeInTheDocument();
  });

  it.each([
    { stored: "2026-05-15", shown: "2026-05-15" },
    { stored: "2026-05-15 00:00:00", shown: "2026-05-15" },
    { stored: "2026-05-15T00:00:00.000Z", shown: "2026-05-15" },
    { stored: "2026-05-15 23:30:00", shown: "2026-05-15" },
  ])("shows a Last verified of $stored as the saved date $shown", async ({ stored, shown }) => {
    const user = userEvent.setup({ delay: null });
    serveCatalog(makeSnapshot({ lastVerifiedAt: stored }));
    await renderCatalog();

    const form = within(await openEditor(user, editors[0]));
    expect(form.getByLabelText("Last verified")).toHaveValue(shown);
  });

  it("sends one save while it is pending, and shows only that record as saving", async () => {
    const user = userEvent.setup({ delay: null });
    let land: (value: unknown) => void = () => {};
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (!init?.method) return reply(makeSnapshot());
      return new Promise((resolve) => {
        land = resolve;
      });
    });
    await renderCatalog();

    const venue = await openEditor(user, editors[0]);
    const artist = await openEditor(user, editors[1]);
    await user.click(within(venue).getByRole("button", { name: "Save changes" }));

    const pending = within(venue).getByRole("button", { name: /saving/i });
    expect(pending).toBeDisabled();
    await user.click(pending);
    await user.type(within(venue).getByLabelText("Address"), "{Enter}");
    expect(sentBodies("PATCH")).toHaveLength(1);
    expect(within(artist).getByRole("button", { name: "Save changes" })).toBeEnabled();
    expect(screen.getAllByRole("button", { name: /saving/i })).toHaveLength(1);

    land({ ok: true, json: async () => ({ ok: true }) });
    const toggle = within(row(editors[0].row)).getByRole("button", {
      name: editors[0].button,
    });
    await vi.waitFor(() => expect(toggle).toHaveAttribute("aria-expanded", "false"));
    expect(sentBodies("PATCH")).toHaveLength(1);
  });

  it("closes the editor after a save, updates the row, and reopens with the saved values", async () => {
    const user = userEvent.setup({ delay: null });
    let venueName = "smartbar";
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (!init?.method) return reply(makeSnapshot({ venueName }));
      // The server stores the name trimmed.
      venueName = JSON.parse(String(init.body)).input.name.trim();
      return reply({ ok: true });
    });
    await renderCatalog();

    const form = await openEditor(user, editors[0]);
    const name = within(form).getByLabelText("Venue name");
    await user.clear(name);
    await user.type(name, "smartbar chicago  ");
    await user.click(within(form).getByRole("button", { name: "Save changes" }));

    const updated = await screen.findByRole("listitem", {
      name: "smartbar chicago venue record",
    });
    const toggle = within(updated).getByRole("button", {
      name: "Edit smartbar chicago",
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
    expect(screen.getByRole("status", { name: /admin status/i })).toHaveTextContent(
      "Venue saved",
    );

    await user.click(toggle);
    expect(
      within(updated).getByRole("form", { name: "Edit smartbar chicago" }),
    ).toBeVisible();
    expect(within(updated).getByLabelText("Venue name")).toHaveValue("smartbar chicago");
  });

  it("reopens an event editor with its saved start time", async () => {
    const user = userEvent.setup({ delay: null });
    let startsAt = "2026-05-22T02:00:00.000Z";
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (!init?.method) {
        const snapshot = makeSnapshot();
        snapshot.events[0].startsAt = startsAt;
        return reply(snapshot);
      }
      startsAt = JSON.parse(String(init.body)).input.startsAt;
      return reply({ ok: true });
    });
    await renderCatalog();

    let form = within(await openEditor(user, editors[2]));
    const start = form.getByLabelText("Starts at (Chicago time)");
    await user.clear(start);
    await user.type(start, "2026-05-23T22:00");
    await user.click(form.getByRole("button", { name: "Save changes" }));

    const record = row(editors[2].row);
    expect(
      await within(record).findByText("Sat, May 23, 2026 / 10:00 PM"),
    ).toBeInTheDocument();
    await user.click(within(record).getByRole("button", { name: editors[2].button }));
    // A saved form is remounted, so look it up again.
    form = within(within(record).getByRole("form", { name: editors[2].form }));
    expect(form.getByLabelText("Starts at (Chicago time)")).toHaveValue("2026-05-23T22:00");

    // Saved again unchanged, it keeps the new moment.
    await user.click(form.getByRole("button", { name: "Save changes" }));
    await vi.waitFor(() => expect(sentBodies("PATCH")).toHaveLength(2));
    expect(sentBodies("PATCH")[1].input.startsAt).toBe("2026-05-24T03:00:00.000Z");
  });

  it.each([
    {
      failure: "the server refuses it",
      fail: () => reply({ error: "source URL must be a valid URL" }, false),
      message: /source url must be a valid url/i,
    },
    {
      failure: "the network drops",
      fail: () => Promise.reject(new TypeError("Failed to fetch")),
      message: /venue could not be saved/i,
    },
  ])("keeps the editor open with its changes when $failure, and can be sent again", async ({ fail, message }) => {
    const user = userEvent.setup({ delay: null });
    let patches = 0;
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (!init?.method) return reply(makeSnapshot());
      patches += 1;
      return patches === 1 ? fail() : reply({ ok: true });
    });
    await renderCatalog();

    const form = await openEditor(user, editors[0]);
    const field = within(form);
    await user.clear(field.getByLabelText("Neighborhood"));
    await user.type(field.getByLabelText("Neighborhood"), "Lakeview");
    await user.clear(field.getByLabelText("Last verified"));
    await user.type(field.getByLabelText("Last verified"), "2026-06-01");
    const save = field.getByRole("button", { name: "Save changes" });
    await user.click(save);

    expect(
      await screen.findByRole("alert", { name: /admin error/i }),
    ).toHaveTextContent(message);
    const toggle = within(row(editors[0].row)).getByRole("button", {
      name: editors[0].button,
    });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(field.getByLabelText("Neighborhood")).toHaveValue("Lakeview");
    expect(field.getByLabelText("Last verified")).toHaveValue("2026-06-01");
    expect(save).toBeEnabled();

    await user.click(save);

    await vi.waitFor(() => expect(toggle).toHaveAttribute("aria-expanded", "false"));
    expect(sentBodies("PATCH")).toHaveLength(2);
    expect(sentBodies("PATCH")[1]).toEqual(sentBodies("PATCH")[0]);
    expect(sentBodies("PATCH")[0].input).toMatchObject({
      neighborhood: "Lakeview",
      source: { lastVerifiedAt: "2026-06-01" },
    });
  });

  it("keeps the event editor open with its changes when the start time cannot be used", async () => {
    const user = userEvent.setup({ delay: null });
    serveCatalog();
    await renderCatalog();

    const form = within(await openEditor(user, editors[2]));
    await user.clear(form.getByLabelText("Event title"));
    await user.type(form.getByLabelText("Event title"), "Family Matters II");
    const startsAt = form.getByLabelText("Starts at (Chicago time)");
    await user.clear(startsAt);
    await user.type(startsAt, "2026-03-08T02:30");
    await user.click(form.getByRole("button", { name: "Save changes" }));

    expect(startsAt).toBeInvalid();
    expect(startsAt).toHaveAccessibleDescription(/does not exist in Chicago/i);
    expect(startsAt).toHaveFocus();
    expect(
      within(row(editors[2].row)).getByRole("button", { name: editors[2].button }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(form.getByLabelText("Event title")).toHaveValue("Family Matters II");
    expect(sentBodies("PATCH")).toHaveLength(0);

    await user.clear(startsAt);
    await user.type(startsAt, "2026-03-08T21:00");
    await user.click(form.getByRole("button", { name: "Save changes" }));
    await vi.waitFor(() => expect(sentBodies("PATCH")).toHaveLength(1));
  });

  it("closes the editor and says the venue was saved when only the list reload fails", async () => {
    const user = userEvent.setup({ delay: null });
    let saved = false;
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (init?.method) {
        saved = true;
        return reply({ ok: true });
      }
      return saved
        ? reply({ error: "Admin catalog unavailable" }, false)
        : reply(makeSnapshot());
    });
    await renderCatalog();

    const form = await openEditor(user, editors[0]);
    await user.click(within(form).getByRole("button", { name: "Save changes" }));

    const alert = await screen.findByRole("alert", { name: /admin error/i });
    await vi.waitFor(() => expect(alert).toHaveTextContent(/venue saved/i));
    expect(alert).toHaveTextContent(/list could not be reloaded/i);
    const toggle = within(row(editors[0].row)).getByRole("button", {
      name: editors[0].button,
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
    expect(sentBodies("PATCH")).toHaveLength(1);
  });

  it.each([
    {
      editor: editors[0],
      sent: {
        entity: "venue",
        id: "venue_smartbar",
        input: {
          name: "smartbar",
          neighborhood: "Wrigleyville",
          address: "3730 N Clark St",
          capacity: 400,
          source: {
            title: "smartbar venue page",
            url: "https://example.com/source_smartbar",
            lastVerifiedAt: "2026-05-15",
          },
        },
      },
    },
    {
      editor: editors[1],
      sent: {
        entity: "artist",
        id: "artist_posthuman",
        input: {
          name: "Posthuman",
          styles: ["techno", "acid"],
          bio: "Acid and techno artist.",
          showcase: true,
          source: {
            title: "Posthuman profile page",
            url: "https://example.com/source_posthuman",
            lastVerifiedAt: "2026-05-15",
          },
        },
      },
    },
    {
      editor: editors[2],
      sent: {
        entity: "event",
        id: "event_family_matters",
        input: {
          title: "Family Matters",
          startsAt: "2026-05-22T02:00:00.000Z",
          venueSlug: "smartbar",
          artistSlugs: ["posthuman"],
          styles: ["techno", "acid"],
          source: {
            title: "Family Matters event page",
            url: "https://example.com/source_event",
            lastVerifiedAt: "2026-05-15",
          },
        },
      },
    },
    {
      editor: editors[3],
      sent: {
        entity: "artistLink",
        id: "link_posthuman_ra",
        input: {
          kind: "resident-advisor",
          label: "Resident Advisor profile",
          url: "https://example.com/posthuman-ra",
          source: {
            title: "Resident Advisor profile",
            url: "https://example.com/source_posthuman_ra",
            lastVerifiedAt: "2026-05-15",
          },
        },
      },
    },
    {
      editor: editors[4],
      sent: {
        entity: "venueSignal",
        id: "signal_smartbar_sound",
        input: {
          category: "sound",
          value: "Basement room with a heavy system.",
          source: {
            title: "smartbar sound notes",
            url: "https://example.com/source_smartbar_sound",
            lastVerifiedAt: "2026-05-15",
          },
        },
      },
    },
  ])("sends $editor.form unchanged as its current update payload", async ({ editor, sent }) => {
    const user = userEvent.setup({ delay: null });
    serveCatalog();
    await renderCatalog();

    const form = await openEditor(user, editor);
    await user.click(within(form).getByRole("button", { name: "Save changes" }));

    await vi.waitFor(() => expect(sentBodies("PATCH")).toEqual([sent]));
  });

  it("sends a timestamp Last verified back as its saved date", async () => {
    const user = userEvent.setup({ delay: null });
    serveCatalog(makeSnapshot({ lastVerifiedAt: "2026-05-15 00:00:00" }));
    await renderCatalog();

    const form = await openEditor(user, editors[0]);
    await user.click(within(form).getByRole("button", { name: "Save changes" }));

    await vi.waitFor(() =>
      expect(sentBodies("PATCH")[0]?.input.source.lastVerifiedAt).toBe("2026-05-15"),
    );
  });
});

type User = ReturnType<typeof userEvent.setup>;
