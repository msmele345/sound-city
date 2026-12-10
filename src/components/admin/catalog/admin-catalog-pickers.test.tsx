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

/** The stored artist order (Ariel, Posthuman) differs from catalog order. */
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

/** Serves `catalog` (read live, so tests can change it) and answers writes. */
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

async function fillEventBasics(user: User, form: ReturnType<typeof within>) {
  await user.type(form.getByLabelText(/event title/i), "Late Shift");
  await user.type(form.getByLabelText(/event slug/i), "late-shift");
  await user.type(form.getByLabelText(/starts at \(chicago time\)/i), "2026-05-21T21:00");
  await user.click(within(form.getByRole("group", { name: "Styles" })).getByRole("checkbox", { name: "techno" }));
  await fillProvenance(user, form);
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

describe("AdminCatalog relationship pickers", () => {
  it("creates an event from a chosen venue and artists, in the order clicked", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openCreate(user, "New event", "Create event");
    await fillEventBasics(user, form);
    await user.selectOptions(form.getByLabelText("Venue"), "Podlasie Club");
    await user.click(form.getByRole("checkbox", { name: "Ariel Zetina" }));
    await user.click(form.getByRole("checkbox", { name: "Posthuman" }));
    await user.click(form.getByRole("button", { name: "Create" }));

    await vi.waitFor(() => expect(sentBodies("POST")).toHaveLength(1));
    expect(sentBodies("POST")[0].input).toMatchObject({
      venueSlug: "podlasie-club",
      artistSlugs: ["ariel-zetina", "posthuman"],
    });
  });

  it("lists catalog artists as named checkboxes in catalog order", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openCreate(user, "New event", "Create event");
    const group = form.getByRole("group", { name: "Artists" });
    expect(
      within(group).getAllByRole("checkbox").map((box) => (box as HTMLInputElement).labels?.[0]?.textContent),
    ).toEqual(["Posthuman", "Ariel Zetina"]);
  });

  it("starts the event editor on its venue and artists and saves them unchanged in stored order", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openEdit(user, "Family Matters event record", "Edit Family Matters");
    expect(form.getByLabelText("Venue")).toHaveValue("podlasie-club");
    expect(form.getByRole("checkbox", { name: "Posthuman" })).toBeChecked();
    expect(form.getByRole("checkbox", { name: "Ariel Zetina" })).toBeChecked();
    await user.click(form.getByRole("button", { name: "Save changes" }));

    await vi.waitFor(() => expect(sentBodies("PATCH")).toHaveLength(1));
    expect(sentBodies("PATCH")[0].input).toMatchObject({
      venueSlug: "podlasie-club",
      artistSlugs: ["ariel-zetina", "posthuman"],
    });
  });

  it("creates an artist link for the chosen artist", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openCreate(user, "New artist link", "Create artist link");
    await user.selectOptions(form.getByLabelText("Artist"), "Ariel Zetina");
    await user.type(form.getByLabelText(/^label$/i), "Bandcamp");
    await user.type(form.getByLabelText(/^link url$/i), "https://example.com/bc");
    await fillProvenance(user, form);
    await user.click(form.getByRole("button", { name: "Create" }));

    await vi.waitFor(() => expect(sentBodies("POST")).toHaveLength(1));
    expect(sentBodies("POST")[0].input).toMatchObject({ artistSlug: "ariel-zetina" });
  });

  it("creates a venue signal for the chosen venue", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openCreate(user, "New venue signal", "Create venue signal");
    await user.selectOptions(form.getByLabelText("Venue"), "Podlasie Club");
    await user.type(form.getByLabelText(/^value$/i), "Dancers up front.");
    await fillProvenance(user, form);
    await user.click(form.getByRole("button", { name: "Create" }));

    await vi.waitFor(() => expect(sentBodies("POST")).toHaveLength(1));
    expect(sentBodies("POST")[0].input).toMatchObject({ venueSlug: "podlasie-club" });
  });

  it("shows an artist link's artist read-only and sends no artist slug on save", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openEdit(user, "RA profile artist link record", "Edit RA profile");
    expect(form.getByText("Artist")).toBeInTheDocument();
    expect(form.getByText("Posthuman")).toBeInTheDocument();
    expect(form.queryByRole("combobox", { name: "Artist" })).not.toBeInTheDocument();
    await user.click(form.getByRole("button", { name: "Save changes" }));

    await vi.waitFor(() => expect(sentBodies("PATCH")).toHaveLength(1));
    expect(sentBodies("PATCH")[0].input).not.toHaveProperty("artistSlug");
  });

  it("shows a venue signal's venue read-only and sends no venue slug on save", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openEdit(user, "sound venue signal record", "Edit sound signal");
    expect(form.getByText("Venue")).toBeInTheDocument();
    expect(form.getByText("smartbar")).toBeInTheDocument();
    expect(form.queryByRole("combobox", { name: "Venue" })).not.toBeInTheDocument();
    await user.click(form.getByRole("button", { name: "Save changes" }));

    await vi.waitFor(() => expect(sentBodies("PATCH")).toHaveLength(1));
    expect(sentBodies("PATCH")[0].input).not.toHaveProperty("venueSlug");
  });

  it.each([
    {
      case: "no venues and no artists",
      catalog: { venues: [], artists: [], events: [] },
      button: "New event",
      form: "Create event",
      message: "Create a venue and an artist before adding an event.",
    },
    {
      case: "no venues",
      catalog: { ...fullCatalog(), venues: [], events: [] },
      button: "New event",
      form: "Create event",
      message: "Create a venue before adding an event.",
    },
    {
      case: "no artists",
      catalog: { ...fullCatalog(), artists: [], events: [] },
      button: "New event",
      form: "Create event",
      message: "Create an artist before adding an event.",
    },
    {
      case: "no artists",
      catalog: { ...fullCatalog(), artists: [], events: [] },
      button: "New artist link",
      form: "Create artist link",
      message: "Create an artist before adding an artist link.",
    },
    {
      case: "no venues",
      catalog: { ...fullCatalog(), venues: [], events: [] },
      button: "New venue signal",
      form: "Create venue signal",
      message: "Create a venue before adding a venue signal.",
    },
  ])("says to create records first when the catalog has $case ($button)", async ({ catalog, button, form, message }) => {
    const user = userEvent.setup({ delay: null });
    serve(catalog);
    await renderCatalog();

    await user.click(screen.getByRole("button", { name: button }));

    expect(screen.getByText(message)).toBeVisible();
    expect(screen.queryByRole("form", { name: form })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create" })).not.toBeInTheDocument();
  });

  it("offers a newly created venue and artist in the pickers without a reload", async () => {
    const user = userEvent.setup({ delay: null });
    const catalog = fullCatalog();
    serve(catalog, () => {
      catalog.venues.push(venue("Admin Loft", "admin-loft"));
      catalog.artists.push(artist("Nova", "nova"));
      return reply({ ok: true });
    });
    await renderCatalog();

    const venueForm = await openCreate(user, "New venue", "Create venue");
    await user.type(venueForm.getByLabelText(/venue name/i), "Admin Loft");
    await user.type(venueForm.getByLabelText(/venue slug/i), "admin-loft");
    await user.type(venueForm.getByLabelText(/neighborhood/i), "Pilsen");
    await user.type(venueForm.getByLabelText(/address/i), "123 Admin Ave");
    await user.type(venueForm.getByLabelText(/capacity/i), "180");
    await fillProvenance(user, venueForm);
    await user.click(venueForm.getByRole("button", { name: "Create" }));
    await screen.findByRole("listitem", { name: /admin loft venue record/i });

    const eventForm = await openCreate(user, "New event", "Create event");
    expect(
      within(eventForm.getByLabelText("Venue")).getByRole("option", { name: "Admin Loft" }),
    ).toBeInTheDocument();
    expect(eventForm.getByRole("checkbox", { name: "Nova" })).toBeInTheDocument();
  });

  it("asks for at least one artist and sends nothing when an event has none", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openCreate(user, "New event", "Create event");
    await fillEventBasics(user, form);
    await user.selectOptions(form.getByLabelText("Venue"), "smartbar");
    await user.click(form.getByRole("button", { name: "Create" }));

    expect(form.getByText("Choose at least one artist.")).toBeVisible();
    expect(form.getByRole("group", { name: "Artists" })).toHaveAccessibleDescription(
      "Choose at least one artist.",
    );
    expect(form.getByRole("checkbox", { name: "Posthuman" })).toHaveFocus();
    expect(sentBodies("POST")).toHaveLength(0);

    await user.click(form.getByRole("checkbox", { name: "Posthuman" }));
    expect(form.queryByText("Choose at least one artist.")).not.toBeInTheDocument();
  });

  it("sends nothing when an event has no venue chosen", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openCreate(user, "New event", "Create event");
    await fillEventBasics(user, form);
    await user.click(form.getByRole("checkbox", { name: "Posthuman" }));
    await user.click(form.getByRole("button", { name: "Create" }));

    expect(form.getByLabelText("Venue")).toBeInvalid();
    expect(form.getByLabelText("Venue")).toHaveAccessibleDescription("Choose a venue.");
    expect(sentBodies("POST")).toHaveLength(0);

    await user.selectOptions(form.getByLabelText("Venue"), "smartbar");
    expect(form.queryByText("Choose a venue.")).not.toBeInTheDocument();
  });

  it.each([
    { button: "New artist link", name: "Create artist link", label: "Artist", message: "Choose an artist." },
    { button: "New venue signal", name: "Create venue signal", label: "Venue", message: "Choose a venue." },
  ])("says $message and sends nothing when $name has no $label chosen", async ({ button, name, label, message }) => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const form = await openCreate(user, button, name);
    await user.click(form.getByRole("button", { name: "Create" }));

    expect(form.getByLabelText(label)).toHaveAccessibleDescription(message);
    expect(sentBodies("POST")).toHaveLength(0);
  });

  it("puts the pickers back to unset after a successful create", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog());
    await renderCatalog();

    const toggle = screen.getByRole("button", { name: "New event" });
    const form = await openCreate(user, "New event", "Create event");
    await fillEventBasics(user, form);
    await user.selectOptions(form.getByLabelText("Venue"), "smartbar");
    await user.click(form.getByRole("checkbox", { name: "Posthuman" }));
    await user.click(form.getByRole("button", { name: "Create" }));
    await vi.waitFor(() => expect(toggle).toHaveAttribute("aria-expanded", "false"));

    await user.click(toggle);
    const reopened = within(screen.getByRole("form", { name: "Create event" }));
    expect(reopened.getByLabelText("Venue")).toHaveValue("");
    expect(reopened.getByRole("checkbox", { name: "Posthuman" })).not.toBeChecked();
  });

  it("keeps the chosen venue and artists after a failed create", async () => {
    const user = userEvent.setup({ delay: null });
    serve(fullCatalog(), () => reply({ error: "Server refused it" }, false));
    await renderCatalog();

    const form = await openCreate(user, "New event", "Create event");
    await fillEventBasics(user, form);
    await user.selectOptions(form.getByLabelText("Venue"), "smartbar");
    await user.click(form.getByRole("checkbox", { name: "Posthuman" }));
    await user.click(form.getByRole("button", { name: "Create" }));
    await vi.waitFor(() => expect(sentBodies("POST")).toHaveLength(1));
    await screen.findByText(/server refused it/i);

    expect(form.getByLabelText("Venue")).toHaveValue("smartbar");
    expect(form.getByRole("checkbox", { name: "Posthuman" })).toBeChecked();
  });
});
