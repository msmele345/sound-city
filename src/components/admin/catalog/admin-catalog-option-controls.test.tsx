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

type User = ReturnType<typeof userEvent.setup>;

function provenance(id: string) {
  return {
    id,
    title: `${id} page`,
    url: `https://example.com/${id}`,
    lastVerifiedAt: "2026-05-15",
  };
}

function venue(name: string, slug: string, signals: unknown[] = []) {
  return {
    id: `venue_${slug}`,
    citySlug: "chicago",
    name,
    slug,
    neighborhood: "Wrigleyville",
    address: "3730 N Clark St",
    capacity: 400,
    source: provenance(`source_${slug}`),
    signals,
  };
}

function artist(name: string, slug: string, links: unknown[] = []) {
  return {
    id: `artist_${slug}`,
    citySlug: "chicago",
    name,
    slug,
    bio: "Bio.",
    styles: ["techno"],
    showcase: false,
    source: provenance(`source_${slug}`),
    links,
  };
}

const signal = {
  id: "signal_smartbar_sound",
  venueSlug: "smartbar",
  category: "sound",
  value: "Heavy system.",
  source: provenance("source_signal"),
};

const link = {
  id: "link_posthuman_ra",
  artistSlug: "posthuman",
  kind: "resident-advisor",
  label: "RA profile",
  url: "https://example.com/ra",
  source: provenance("source_link"),
};

const storedEvent = {
  id: "event_family_matters",
  citySlug: "chicago",
  title: "Family Matters",
  slug: "family-matters",
  startsAt: "2026-05-22T02:00:00.000Z",
  venue: { name: "Podlasie Club", slug: "podlasie-club", neighborhood: "Avondale" },
  artists: [
    { name: "Ariel Zetina", slug: "ariel-zetina" },
    { name: "Posthuman", slug: "posthuman" },
  ],
  styles: ["techno"],
  source: provenance("source_event"),
};

type Catalog = { venues: unknown[]; artists: unknown[]; events: unknown[] };

function fullCatalog(): Catalog {
  return {
    venues: [venue("smartbar", "smartbar", [signal]), venue("Podlasie Club", "podlasie-club")],
    artists: [artist("Posthuman", "posthuman", [link]), artist("Ariel Zetina", "ariel-zetina")],
    events: [storedEvent],
  };
}

function reply(body: unknown, ok = true) {
  return Promise.resolve({ ok, json: async () => body });
}

function serve(catalog: Catalog, write: () => Promise<unknown> = () => reply({ ok: true })) {
  fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
    init?.method
      ? write()
      : reply({
          cities: [{ id: "city_chicago", name: "Chicago", slug: "chicago" }],
          ...catalog,
          sources: [],
        }),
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

async function openCreate(user: User, button: string, form: string) {
  await user.click(screen.getByRole("button", { name: button }));
  return within(screen.getByRole("form", { name: form }));
}

async function fillProvenance(user: User, form: ReturnType<typeof within>) {
  await user.type(form.getByLabelText(/source title/i), "Listing");
  await user.type(form.getByLabelText(/source url/i), "https://example.com/listing");
  await user.type(form.getByLabelText(/last verified/i), "2026-05-19");
}

async function openEdit(user: User, rowName: string, button: string) {
  const record = screen.getByRole("listitem", { name: rowName });
  await user.click(within(record).getByRole("button", { name: button }));
  return within(within(record).getByRole("form", { name: button }));
}

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const kinds = ["Official", "SoundCloud", "Bandcamp", "YouTube", "Resident Advisor"];
const categories = ["Sound", "Crowd", "Room", "Door", "Layout"];

function radioNames(group: HTMLElement) {
  return within(group).getAllByRole("radio").map((radio) => (radio as HTMLInputElement).labels?.[0]?.textContent);
}

describe("catalog segmented controls", () => {
  it("creates an artist link with the chosen kind, defaulting to official", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openCreate(user, "New artist link", "Create artist link");
    expect(radioNames(form.getByRole("radiogroup", { name: "Kind" }))).toEqual(kinds);
    expect(form.getByRole("radio", { name: "Official" })).toBeChecked();
    await user.selectOptions(form.getByLabelText("Artist"), "Posthuman");
    await user.type(form.getByLabelText("Label"), "Bandcamp page");
    await user.type(form.getByLabelText("Link URL"), "https://example.com/bc");
    await fillProvenance(user, form);
    await user.click(form.getByRole("button", { name: "Create" }));
    await vi.waitFor(() => expect(sentBodies("POST")).toHaveLength(1));
    expect(sentBodies("POST")[0].input.kind).toBe("official");

    await user.click(screen.getByRole("button", { name: "New artist link" }));
    const again = within(screen.getByRole("form", { name: "Create artist link" }));
    expect(again.getByRole("radio", { name: "Official" })).toBeChecked();
    await user.selectOptions(again.getByLabelText("Artist"), "Posthuman");
    await user.type(again.getByLabelText("Label"), "Bandcamp page");
    await user.type(again.getByLabelText("Link URL"), "https://example.com/bc");
    await fillProvenance(user, again);
    await user.click(again.getByRole("radio", { name: "Bandcamp" }));
    await user.click(again.getByRole("button", { name: "Create" }));
    await vi.waitFor(() => expect(sentBodies("POST")).toHaveLength(2));
    expect(sentBodies("POST")[1].input.kind).toBe("bandcamp");
  });

  it("starts the link editor on its kind and saves it unchanged", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openEdit(user, "RA profile artist link record", "Edit RA profile");
    expect(form.getByRole("radio", { name: "Resident Advisor" })).toBeChecked();
    await user.click(form.getByRole("button", { name: "Save changes" }));
    await vi.waitFor(() => expect(sentBodies("PATCH")).toHaveLength(1));
    expect(sentBodies("PATCH")[0].input.kind).toBe("resident-advisor");
  });

  it("creates a venue signal with the chosen category, defaulting to sound", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openCreate(user, "New venue signal", "Create venue signal");
    expect(radioNames(form.getByRole("radiogroup", { name: "Category" }))).toEqual(categories);
    expect(form.getByRole("radio", { name: "Sound" })).toBeChecked();
    await user.selectOptions(form.getByLabelText("Venue"), "smartbar");
    await user.type(form.getByLabelText("Value"), "Tight queue.");
    await fillProvenance(user, form);
    await user.click(form.getByRole("radio", { name: "Door" }));
    await user.click(form.getByRole("button", { name: "Create" }));
    await vi.waitFor(() => expect(sentBodies("POST")).toHaveLength(1));
    expect(sentBodies("POST")[0].input.category).toBe("door");
  });

  it("starts the signal editor on its category and saves it unchanged", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openEdit(user, "sound venue signal record", "Edit sound signal");
    expect(form.getByRole("radio", { name: "Sound" })).toBeChecked();
    await user.click(form.getByRole("button", { name: "Save changes" }));
    await vi.waitFor(() => expect(sentBodies("PATCH")).toHaveLength(1));
    expect(sentBodies("PATCH")[0].input.category).toBe("sound");
  });

  it("keeps each open Kind group independent, with unique ids in the document", async () => {
    const user = userEvent.setup({ delay: null });
    const catalog = fullCatalog();
    catalog.artists = [
      artist("Posthuman", "posthuman", [link, { ...link, id: "link_two", label: "Other link", kind: "official" }]),
    ];
    serve(catalog);
    await renderCatalog();

    const first = await openEdit(user, "RA profile artist link record", "Edit RA profile");
    const second = await openEdit(user, "Other link artist link record", "Edit Other link");
    await user.click(screen.getByRole("button", { name: "New artist link" }));
    const create = within(screen.getByRole("form", { name: "Create artist link" }));

    await user.click(second.getByRole("radio", { name: "YouTube" }));
    expect(second.getByRole("radio", { name: "YouTube" })).toBeChecked();
    expect(first.getByRole("radio", { name: "Resident Advisor" })).toBeChecked();
    expect(create.getByRole("radio", { name: "Official" })).toBeChecked();

    const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps the chosen kind after a failed create", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog(), () => reply({ error: "Server refused it" }, false));
    await renderCatalog();

    const form = await openCreate(user, "New artist link", "Create artist link");
    await user.selectOptions(form.getByLabelText("Artist"), "Posthuman");
    await user.type(form.getByLabelText("Label"), "Page");
    await user.type(form.getByLabelText("Link URL"), "https://example.com/bc");
    await fillProvenance(user, form);
    await user.click(form.getByRole("radio", { name: "YouTube" }));
    await user.click(form.getByRole("button", { name: "Create" }));
    await vi.waitFor(() => expect(sentBodies("POST")).toHaveLength(1));
    await vi.waitFor(() => expect(form.getByRole("button", { name: "Create" })).toBeEnabled());
    expect(form.getByRole("radio", { name: "YouTube" })).toBeChecked();
  });
});

describe("catalog showcase chip", () => {
  async function fillArtist(user: User, form: ReturnType<typeof within>) {
    await user.type(form.getByLabelText(/artist name/i), "Ariel Zetina");
    await user.type(form.getByLabelText(/artist slug/i), "ariel-zetina");
    await user.type(form.getByLabelText(/^bio$/i), "Chicago DJ.");
    await fillProvenance(user, form);
  }

  it("sends showcase false until the chip is checked, then true", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openCreate(user, "New artist", "Create artist");
    expect(form.getByRole("checkbox", { name: "Showcase artist" })).not.toBeChecked();
    await fillArtist(user, form);
    await user.click(form.getByRole("button", { name: "Create" }));
    await vi.waitFor(() => expect(sentBodies("POST")).toHaveLength(1));
    expect(sentBodies("POST")[0].input.showcase).toBe(false);

    await user.click(screen.getByRole("button", { name: "New artist" }));
    const again = within(screen.getByRole("form", { name: "Create artist" }));
    await fillArtist(user, again);
    await user.click(again.getByRole("checkbox", { name: "Showcase artist" }));
    await user.click(again.getByRole("button", { name: "Create" }));
    await vi.waitFor(() => expect(sentBodies("POST")).toHaveLength(2));
    expect(sentBodies("POST")[1].input.showcase).toBe(true);
  });

  it("starts the editor on the record's showcase and sends it unchanged", async () => {
    const user = userEvent.setup({ delay: null });
    const catalog = fullCatalog();
    catalog.artists = [{ ...artist("Posthuman", "posthuman"), showcase: true }];
    serve(catalog);
    await renderCatalog();

    const form = await openEdit(user, "Posthuman artist record", "Edit Posthuman");
    expect(form.getByRole("checkbox", { name: "Showcase artist" })).toBeChecked();
    await user.click(form.getByRole("button", { name: "Save changes" }));
    await vi.waitFor(() => expect(sentBodies("PATCH")).toHaveLength(1));
    expect(sentBodies("PATCH")[0].input.showcase).toBe(true);
  });

  it("resets to unchecked after a create and keeps the choice after a failed one", async () => {
    const user = userEvent.setup({ delay: null });
    let ok = false;
    serve(fullCatalog(), () => reply(ok ? { ok: true } : { error: "No" }, ok));
    await renderCatalog();

    const form = await openCreate(user, "New artist", "Create artist");
    await fillArtist(user, form);
    await user.click(form.getByRole("checkbox", { name: "Showcase artist" }));
    await user.click(form.getByRole("button", { name: "Create" }));
    await vi.waitFor(() => expect(sentBodies("POST")).toHaveLength(1));
    await vi.waitFor(() => expect(form.getByRole("button", { name: "Create" })).toBeEnabled());
    expect(form.getByRole("checkbox", { name: "Showcase artist" })).toBeChecked();

    ok = true;
    await user.click(form.getByRole("button", { name: "Create" }));
    await vi.waitFor(() => expect(sentBodies("POST")).toHaveLength(2));
    await vi.waitFor(() =>
      expect(screen.queryByRole("form", { name: "Create artist" })).not.toBeInTheDocument(),
    );
    await user.click(screen.getByRole("button", { name: "New artist" }));
    const reopened = within(screen.getByRole("form", { name: "Create artist" }));
    expect(reopened.getByRole("checkbox", { name: "Showcase artist" })).not.toBeChecked();
  });
});

async function fillEvent(user: User, form: ReturnType<typeof within>) {
  await user.type(form.getByLabelText(/event title/i), "Late Shift");
  await user.type(form.getByLabelText(/event slug/i), "late-shift");
  await user.type(form.getByLabelText(/starts at \(chicago time\)/i), "2026-05-21T21:00");
  await user.selectOptions(form.getByLabelText("Venue"), "Podlasie Club");
  await user.click(form.getByRole("checkbox", { name: "Posthuman" }));
  await fillProvenance(user, form);
}

async function fillArtistBasics(user: User, form: ReturnType<typeof within>) {
  await user.type(form.getByLabelText(/artist name/i), "Ariel Zetina");
  await user.type(form.getByLabelText(/artist slug/i), "ariel-zetina");
  await user.type(form.getByLabelText(/^bio$/i), "Chicago DJ.");
  await fillProvenance(user, form);
}

function styleGroup(form: ReturnType<typeof within>) {
  return within(form.getByRole("group", { name: "Styles" }));
}

async function addCustom(user: User, form: ReturnType<typeof within>, text: string) {
  await user.type(form.getByLabelText("Custom style"), text);
  await user.click(form.getByRole("button", { name: "Add style" }));
}

const createForms = [
  {
    entity: "artist",
    open: "New artist",
    form: "Create artist",
    fill: fillArtistBasics,
  },
  { entity: "event", open: "New event", form: "Create event", fill: fillEvent },
] as const;

describe.each(createForms)("catalog style picker on $form", (kind) => {
  it("sends chosen Chicago styles then a custom style in the order chosen", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openCreate(user, kind.open, kind.form);
    await kind.fill(user, form);
    const group = styleGroup(form);
    expect(group.getByRole("checkbox", { name: "techno" })).not.toBeChecked();
    expect(group.getByRole("checkbox", { name: "acid" })).not.toBeChecked();
    await user.click(group.getByRole("checkbox", { name: "techno" }));
    await user.click(group.getByRole("checkbox", { name: "acid" }));
    await addCustom(user, form, "ballroom");
    expect(group.getByRole("checkbox", { name: "ballroom" })).toBeChecked();
    expect(form.getByLabelText("Custom style")).toHaveValue("");
    await user.click(form.getByRole("button", { name: "Create" }));

    await vi.waitFor(() => expect(sentBodies("POST")).toHaveLength(1));
    expect(sentBodies("POST")[0].input.styles).toEqual(["techno", "acid", "ballroom"]);
  });

  it("does not send duplicates", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openCreate(user, kind.open, kind.form);
    await kind.fill(user, form);
    await user.click(styleGroup(form).getByRole("checkbox", { name: "techno" }));
    await user.click(styleGroup(form).getByRole("checkbox", { name: "acid" }));
    await addCustom(user, form, "Techno");
    await addCustom(user, form, "ballroom");
    await addCustom(user, form, "Ballroom ");
    await user.type(form.getByLabelText("Custom style"), "acid");
    expect(styleGroup(form).getAllByRole("checkbox", { name: /ballroom/i })).toHaveLength(1);
    await user.click(form.getByRole("button", { name: "Create" }));

    await vi.waitFor(() => expect(sentBodies("POST")).toHaveLength(1));
    expect(sentBodies("POST")[0].input.styles).toEqual(["techno", "acid", "ballroom"]);
  });

  it("adds a custom style on Enter without sending the form", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openCreate(user, kind.open, kind.form);
    await kind.fill(user, form);
    await user.type(form.getByLabelText("Custom style"), "ballroom{Enter}");

    expect(styleGroup(form).getByRole("checkbox", { name: "ballroom" })).toBeChecked();
    expect(sentBodies("POST")).toHaveLength(0);
  });

  it("sends custom text that was typed but not added", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openCreate(user, kind.open, kind.form);
    await kind.fill(user, form);
    await user.click(styleGroup(form).getByRole("checkbox", { name: "house" }));
    await user.type(form.getByLabelText("Custom style"), "ballroom");
    await user.click(form.getByRole("button", { name: "Create" }));

    await vi.waitFor(() => expect(sentBodies("POST")).toHaveLength(1));
    expect(sentBodies("POST")[0].input.styles).toEqual(["house", "ballroom"]);
  });

  it("resets the chosen styles after a create and keeps them after a failed one", async () => {
    const user = userEvent.setup({ delay: null });
    let ok = false;
    serve(fullCatalog(), () => reply(ok ? { ok: true } : { error: "No" }, ok));
    await renderCatalog();

    const form = await openCreate(user, kind.open, kind.form);
    await kind.fill(user, form);
    await user.click(styleGroup(form).getByRole("checkbox", { name: "techno" }));
    await addCustom(user, form, "ballroom");
    await user.click(form.getByRole("button", { name: "Create" }));
    await vi.waitFor(() => expect(sentBodies("POST")).toHaveLength(1));
    await vi.waitFor(() => expect(form.getByRole("button", { name: "Create" })).toBeEnabled());
    expect(styleGroup(form).getByRole("checkbox", { name: "techno" })).toBeChecked();
    expect(styleGroup(form).getByRole("checkbox", { name: "ballroom" })).toBeChecked();

    ok = true;
    await user.click(form.getByRole("button", { name: "Create" }));
    await vi.waitFor(() =>
      expect(screen.queryByRole("form", { name: kind.form })).not.toBeInTheDocument(),
    );
    await user.click(screen.getByRole("button", { name: kind.open }));
    const reopened = within(screen.getByRole("form", { name: kind.form }));
    expect(styleGroup(reopened).getByRole("checkbox", { name: "techno" })).not.toBeChecked();
    expect(styleGroup(reopened).queryByRole("checkbox", { name: "ballroom" })).not.toBeInTheDocument();
  });
});

describe("catalog style picker on edit", () => {
  const stored = ["acid", "ballroom", "techno"];

  it.each([
    { row: "Posthuman artist record", button: "Edit Posthuman" },
    { row: "Family Matters event record", button: "Edit Family Matters" },
  ])("keeps stored styles and order on an unchanged save of $button", async ({ row, button }) => {
    const user = userEvent.setup({ delay: null });
    const catalog = fullCatalog();
    catalog.artists = [{ ...artist("Posthuman", "posthuman"), styles: stored }];
    catalog.events = [{ ...storedEvent, styles: stored }];
    serve(catalog);
    await renderCatalog();

    const form = await openEdit(user, row, button);
    expect(styleGroup(form).getByRole("checkbox", { name: "ballroom" })).toBeChecked();
    expect(styleGroup(form).getByRole("checkbox", { name: "house" })).not.toBeChecked();
    await user.click(form.getByRole("button", { name: "Save changes" }));
    await vi.waitFor(() => expect(sentBodies("PATCH")).toHaveLength(1));
    expect(sentBodies("PATCH")[0].input.styles).toEqual(stored);
  });

  describe("with stored styles that differ in case, spacing, or repeat", () => {
    const messy = ["Techno", "ballroom ", "techno"];

    async function openMessyEditor(user: User) {
      const catalog = fullCatalog();
      catalog.artists = [{ ...artist("Posthuman", "posthuman"), styles: messy }];
      serve(catalog);
      await renderCatalog();
      return openEdit(user, "Posthuman artist record", "Edit Posthuman");
    }

    async function savedStyles(user: User, form: ReturnType<typeof within>) {
      await user.click(form.getByRole("button", { name: "Save changes" }));
      await vi.waitFor(() => expect(sentBodies("PATCH")).toHaveLength(1));
      return sentBodies("PATCH")[0].input.styles;
    }

    it("sends them exactly as stored on an unchanged save", async () => {
      const user = userEvent.setup({ delay: null });
      const form = await openMessyEditor(user);

      expect(styleGroup(form).getByRole("checkbox", { name: "techno" })).toBeChecked();
      expect(styleGroup(form).getByRole("checkbox", { name: "ballroom" })).toBeChecked();
      expect(await savedStyles(user, form)).toEqual(messy);
    });

    it("keeps them as stored when another style is chosen", async () => {
      const user = userEvent.setup({ delay: null });
      const form = await openMessyEditor(user);

      await user.click(styleGroup(form).getByRole("checkbox", { name: "house" }));
      expect(await savedStyles(user, form)).toEqual([...messy, "house"]);
    });

    it("does not send an added or typed style that is already stored", async () => {
      const user = userEvent.setup({ delay: null });
      const form = await openMessyEditor(user);

      await addCustom(user, form, "TECHNO");
      await user.type(form.getByLabelText("Custom style"), "Ballroom");
      expect(await savedStyles(user, form)).toEqual(messy);
    });
  });

  it("drops a custom style the maintainer unchecks and lets them check it again", async () => {
    const user = userEvent.setup({ delay: null });
    const catalog = fullCatalog();
    catalog.artists = [{ ...artist("Posthuman", "posthuman"), styles: stored }];
    serve(catalog);
    await renderCatalog();

    const form = await openEdit(user, "Posthuman artist record", "Edit Posthuman");
    await user.click(styleGroup(form).getByRole("checkbox", { name: "ballroom" }));
    expect(styleGroup(form).getByRole("checkbox", { name: "ballroom" })).not.toBeChecked();
    await user.click(form.getByRole("button", { name: "Save changes" }));
    await vi.waitFor(() => expect(sentBodies("PATCH")).toHaveLength(1));
    expect(sentBodies("PATCH")[0].input.styles).toEqual(["acid", "techno"]);
  });

  it("does not send a stored style twice when it is added again", async () => {
    const user = userEvent.setup({ delay: null });
    const catalog = fullCatalog();
    catalog.artists = [{ ...artist("Posthuman", "posthuman"), styles: stored }];
    serve(catalog);
    await renderCatalog();

    const form = await openEdit(user, "Posthuman artist record", "Edit Posthuman");
    await addCustom(user, form, "BALLROOM");
    await user.click(form.getByRole("button", { name: "Save changes" }));
    await vi.waitFor(() => expect(sentBodies("PATCH")).toHaveLength(1));
    expect(sentBodies("PATCH")[0].input.styles).toEqual(stored);
  });
});
