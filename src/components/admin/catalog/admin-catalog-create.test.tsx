import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AdminShell } from "../admin-shell";
import { AdminCatalog } from "./admin-catalog";

const fetchMock = vi.fn();

const provenance = {
  id: "source_smartbar",
  title: "smartbar venue page",
  url: "https://example.com/smartbar",
  lastVerifiedAt: "2026-05-15",
};

const smartbar = {
  id: "venue_smartbar",
  citySlug: "chicago",
  name: "smartbar",
  slug: "smartbar",
  neighborhood: "Wrigleyville",
  address: "3730 N Clark St",
  capacity: 400,
  source: provenance,
  signals: [],
};

const arielZetina = {
  id: "artist_ariel_zetina",
  citySlug: "chicago",
  name: "Ariel Zetina",
  slug: "ariel-zetina",
  bio: "Chicago DJ.",
  styles: ["techno"],
  showcase: false,
  source: provenance,
  links: [],
};

const posthuman = {
  id: "artist_posthuman",
  citySlug: "chicago",
  name: "Posthuman",
  slug: "posthuman",
  bio: "Acid and techno artist.",
  styles: ["techno", "acid"],
  showcase: true,
  source: provenance,
  links: [],
};

function makeSnapshot(venues: unknown[] = [smartbar]) {
  return {
    cities: [{ id: "city_chicago", name: "Chicago", slug: "chicago" }],
    venues,
    artists: [posthuman, arielZetina],
    events: [],
    sources: [provenance],
  };
}

function reply(body: unknown, ok = true) {
  return Promise.resolve({ ok, json: async () => body });
}

/** Serves the catalog and accepts every change. */
function serveCatalog() {
  fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
    init?.method ? reply({ ok: true }) : reply(makeSnapshot()),
  );
}

function sentBodies(method: string) {
  return fetchMock.mock.calls
    .filter(([, init]) => (init as RequestInit | undefined)?.method === method)
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)));
}

function renderCatalog() {
  render(
    <AdminShell>
      <AdminCatalog />
    </AdminShell>,
  );
}

const createForms = [
  { button: "New venue", form: "Create venue" },
  { button: "New artist", form: "Create artist" },
  { button: "New event", form: "Create event" },
  { button: "New artist link", form: "Create artist link" },
  { button: "New venue signal", form: "Create venue signal" },
] as const;

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AdminCatalog create forms", () => {
  it("starts every create form closed behind its own button", async () => {
    serveCatalog();
    renderCatalog();
    await screen.findByRole("heading", { name: /^venues$/i });

    for (const { button, form } of createForms) {
      expect(screen.getByRole("button", { name: button })).toHaveAttribute(
        "aria-expanded",
        "false",
      );
      expect(screen.queryByRole("form", { name: form })).not.toBeInTheDocument();
    }
  });

  it("opens and closes each create form from the keyboard", async () => {
    const user = userEvent.setup({ delay: null });
    serveCatalog();
    renderCatalog();
    await screen.findByRole("heading", { name: /^venues$/i });

    for (const { button, form } of createForms) {
      const toggle = screen.getByRole("button", { name: button });
      toggle.focus();
      await user.keyboard("{Enter}");
      expect(toggle).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByRole("form", { name: form })).toBeVisible();

      await user.keyboard(" ");
      expect(toggle).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByRole("form", { name: form })).not.toBeInTheDocument();
    }
  });

  it("clears and closes the form after a venue is created, and lists the venue", async () => {
    const user = userEvent.setup({ delay: null });
    const venues: unknown[] = [smartbar];
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (!init?.method) return reply(makeSnapshot([...venues]));
      venues.push({ ...smartbar, id: "venue_admin_loft", name: "Admin Loft", slug: "admin-loft" });
      return reply({ ok: true });
    });
    renderCatalog();
    await screen.findByRole("heading", { name: /^venues$/i });

    const toggle = screen.getByRole("button", { name: "New venue" });
    await user.click(toggle);
    const form = screen.getByRole("form", { name: "Create venue" });
    await fillVenue(user, form);
    await user.click(within(form).getByRole("button", { name: "Create" }));

    expect(
      await screen.findByRole("listitem", { name: /admin loft venue record/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status", { name: /admin status/i })).toHaveTextContent(
      "Venue saved",
    );
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();

    await user.click(toggle);
    // A saved form is remounted, so look it up again.
    const reopened = screen.getByRole("form", { name: "Create venue" });
    expect(within(reopened).getByLabelText(/venue name/i)).toHaveValue("");
    expect(within(reopened).getByLabelText(/source url/i)).toHaveValue("");
    expect(sentBodies("POST")).toEqual([
      {
        entity: "venue",
        input: {
          citySlug: "chicago",
          name: "Admin Loft",
          slug: "admin-loft",
          neighborhood: "Pilsen",
          address: "123 Admin Ave",
          capacity: 180,
          source: {
            title: "Admin Loft calendar",
            url: "https://example.com/admin-loft",
            lastVerifiedAt: "2026-05-19",
          },
        },
      },
    ]);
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
  ])("keeps everything entered when $failure, and can be sent again", async ({ fail, message }) => {
    const user = userEvent.setup({ delay: null });
    let posts = 0;
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (!init?.method) return reply(makeSnapshot());
      posts += 1;
      return posts === 1 ? fail() : reply({ ok: true });
    });
    renderCatalog();
    await screen.findByRole("heading", { name: /^venues$/i });

    const toggle = screen.getByRole("button", { name: "New venue" });
    await user.click(toggle);
    const form = screen.getByRole("form", { name: "Create venue" });
    await fillVenue(user, form);
    const create = within(form).getByRole("button", { name: "Create" });
    await user.click(create);

    expect(
      await screen.findByRole("alert", { name: /admin error/i }),
    ).toHaveTextContent(message);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(within(form).getByLabelText(/venue name/i)).toHaveValue("Admin Loft");
    expect(within(form).getByLabelText(/capacity/i)).toHaveValue(180);
    expect(within(form).getByLabelText(/last verified/i)).toHaveValue("2026-05-19");
    expect(create).toBeEnabled();

    await user.click(create);

    await vi.waitFor(() => expect(toggle).toHaveAttribute("aria-expanded", "false"));
    expect(sentBodies("POST")).toHaveLength(2);
    expect(sentBodies("POST")[1]).toEqual(sentBodies("POST")[0]);
  });

  it("sends one create while it is pending, however often it is submitted", async () => {
    const user = userEvent.setup({ delay: null });
    let land: (value: unknown) => void = () => {};
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (!init?.method) return reply(makeSnapshot());
      return new Promise((resolve) => {
        land = resolve;
      });
    });
    renderCatalog();
    await screen.findByRole("heading", { name: /^venues$/i });

    await user.click(screen.getByRole("button", { name: "New venue" }));
    const form = screen.getByRole("form", { name: "Create venue" });
    await fillVenue(user, form);
    await user.click(within(form).getByRole("button", { name: "Create" }));

    const pending = within(form).getByRole("button", { name: /creating/i });
    expect(pending).toBeDisabled();
    await user.click(pending);
    await user.type(within(form).getByLabelText(/address/i), "{Enter}");
    expect(sentBodies("POST")).toHaveLength(1);

    land({ ok: true, json: async () => ({ ok: true }) });
    await vi.waitFor(() =>
      expect(
        screen.getByRole("button", { name: "New venue" }),
      ).toHaveAttribute("aria-expanded", "false"),
    );
    expect(sentBodies("POST")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "New venue" }));
    expect(
      within(screen.getByRole("form", { name: "Create venue" })).getByRole("button", {
        name: "Create",
      }),
    ).toBeEnabled();
  });

  it("closes the form and says the venue was saved when only the list reload fails", async () => {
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
    renderCatalog();
    await screen.findByRole("heading", { name: /^venues$/i });

    const toggle = screen.getByRole("button", { name: "New venue" });
    await user.click(toggle);
    const form = screen.getByRole("form", { name: "Create venue" });
    await fillVenue(user, form);
    await user.click(within(form).getByRole("button", { name: "Create" }));

    const alert = await screen.findByRole("alert", { name: /admin error/i });
    await vi.waitFor(() => expect(alert).toHaveTextContent(/venue saved/i));
    expect(alert).toHaveTextContent(/list could not be reloaded/i);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
    expect(sentBodies("POST")).toHaveLength(1);
  });

  it("groups each create form's provenance fields under one label", async () => {
    const user = userEvent.setup({ delay: null });
    serveCatalog();
    renderCatalog();
    await screen.findByRole("heading", { name: /^venues$/i });

    for (const { button, form } of createForms) {
      await user.click(screen.getByRole("button", { name: button }));
      const group = within(screen.getByRole("form", { name: form })).getByRole(
        "group",
        { name: /^provenance$/i },
      );
      expect(within(group).getByLabelText(/source title/i)).toBeRequired();
      expect(within(group).getByLabelText(/source url/i)).toBeRequired();
      expect(within(group).getByLabelText(/last verified/i)).toBeRequired();
    }
  });

  it("asks for the secret again when the reload after a save is refused, saying the venue was saved", async () => {
    const user = userEvent.setup({ delay: null });
    let saved = false;
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (init?.method) {
        saved = true;
        return reply({ ok: true });
      }
      return saved
        ? Promise.resolve({ ok: false, status: 401, json: async () => ({ error: "Admin secret required" }) })
        : reply(makeSnapshot());
    });
    renderCatalog();
    await screen.findByRole("heading", { name: /^venues$/i });

    await user.click(screen.getByRole("button", { name: "New venue" }));
    const form = screen.getByRole("form", { name: "Create venue" });
    await fillVenue(user, form);
    await user.click(within(form).getByRole("button", { name: "Create" }));

    expect(await screen.findByRole("form", { name: /unlock admin/i })).toBeInTheDocument();
    expect(screen.getByRole("alert", { name: /admin error/i })).toHaveTextContent(
      /venue saved/i,
    );
    expect(sentBodies("POST")).toHaveLength(1);
  });

  it("keeps unsaved input when a form is closed and opened again", async () => {
    const user = userEvent.setup({ delay: null });
    serveCatalog();
    renderCatalog();
    await screen.findByRole("heading", { name: /^venues$/i });

    const toggle = screen.getByRole("button", { name: "New artist" });
    await user.click(toggle);
    const form = screen.getByRole("form", { name: "Create artist" });
    await user.type(within(form).getByLabelText(/artist name/i), "Ariel Zetina");
    await user.type(within(form).getByLabelText(/^bio$/i), "Chicago DJ.");
    await user.click(within(form).getByLabelText(/showcase artist/i));

    await user.click(toggle);
    expect(screen.queryByRole("form", { name: "Create artist" })).not.toBeInTheDocument();
    await user.click(toggle);

    expect(within(form).getByLabelText(/artist name/i)).toHaveValue("Ariel Zetina");
    expect(within(form).getByLabelText(/^bio$/i)).toHaveValue("Chicago DJ.");
    expect(within(form).getByLabelText(/showcase artist/i)).toBeChecked();
    expect(sentBodies("POST")).toHaveLength(0);
  });

  const provenanceInput = {
    title: "Listing page",
    url: "https://example.com/listing",
    lastVerifiedAt: "2026-05-19",
  };

  it.each([
    {
      button: "New artist",
      form: "Create artist",
      fill: async (user: User, form: HTMLElement) => {
        const field = within(form);
        await user.type(field.getByLabelText(/artist name/i), "Ariel Zetina");
        await user.type(field.getByLabelText(/artist slug/i), "ariel-zetina");
        const styles = within(field.getByRole("group", { name: "Styles" }));
        await user.click(styles.getByRole("checkbox", { name: "techno" }));
        await user.type(field.getByLabelText("Custom style"), "ballroom");
        await user.click(field.getByRole("button", { name: "Add style" }));
        await user.type(field.getByLabelText(/^bio$/i), "Chicago DJ.");
        await user.click(field.getByLabelText(/showcase artist/i));
      },
      sent: {
        entity: "artist",
        input: {
          citySlug: "chicago",
          name: "Ariel Zetina",
          slug: "ariel-zetina",
          styles: ["techno", "ballroom"],
          bio: "Chicago DJ.",
          showcase: true,
          source: provenanceInput,
        },
      },
    },
    {
      button: "New event",
      form: "Create event",
      fill: async (user: User, form: HTMLElement) => {
        const field = within(form);
        await user.type(field.getByLabelText(/event title/i), "Night Shift");
        await user.type(field.getByLabelText(/event slug/i), "night-shift");
        await user.type(
          field.getByLabelText(/starts at \(chicago time\)/i),
          "2026-05-21T21:00",
        );
        await user.selectOptions(field.getByLabelText("Venue"), "smartbar");
        await user.click(field.getByRole("checkbox", { name: "Posthuman" }));
        await user.click(field.getByRole("checkbox", { name: "Ariel Zetina" }));
        await user.click(
          within(field.getByRole("group", { name: "Styles" })).getByRole("checkbox", { name: "acid" }),
        );
      },
      sent: {
        entity: "event",
        input: {
          citySlug: "chicago",
          title: "Night Shift",
          slug: "night-shift",
          startsAt: "2026-05-22T02:00:00.000Z",
          venueSlug: "smartbar",
          artistSlugs: ["posthuman", "ariel-zetina"],
          styles: ["acid"],
          source: provenanceInput,
        },
      },
    },
    {
      button: "New artist link",
      form: "Create artist link",
      fill: async (user: User, form: HTMLElement) => {
        const field = within(form);
        await user.selectOptions(field.getByLabelText("Artist"), "Posthuman");
        await user.click(field.getByRole("radio", { name: "Bandcamp" }));
        await user.type(field.getByLabelText(/^label$/i), "Bandcamp");
        await user.type(field.getByLabelText(/^link url$/i), "https://example.com/bc");
      },
      sent: {
        entity: "artistLink",
        input: {
          artistSlug: "posthuman",
          kind: "bandcamp",
          label: "Bandcamp",
          url: "https://example.com/bc",
          source: provenanceInput,
        },
      },
    },
    {
      button: "New venue signal",
      form: "Create venue signal",
      fill: async (user: User, form: HTMLElement) => {
        const field = within(form);
        await user.selectOptions(field.getByLabelText("Venue"), "smartbar");
        await user.click(field.getByRole("radio", { name: "Crowd" }));
        await user.type(field.getByLabelText(/^value$/i), "Dancers up front.");
      },
      sent: {
        entity: "venueSignal",
        input: {
          venueSlug: "smartbar",
          category: "crowd",
          value: "Dancers up front.",
          source: provenanceInput,
        },
      },
    },
  ])("sends the values entered in $form as its create payload", async ({ button, form: name, fill, sent }) => {
    const user = userEvent.setup({ delay: null });
    serveCatalog();
    renderCatalog();
    await screen.findByRole("heading", { name: /^venues$/i });

    const toggle = screen.getByRole("button", { name: button });
    await user.click(toggle);
    const form = screen.getByRole("form", { name });
    await fill(user, form);
    const field = within(form);
    await user.type(field.getByLabelText(/source title/i), provenanceInput.title);
    await user.type(field.getByLabelText(/source url/i), provenanceInput.url);
    await user.type(field.getByLabelText(/last verified/i), provenanceInput.lastVerifiedAt);
    await user.click(field.getByRole("button", { name: "Create" }));

    await vi.waitFor(() => expect(toggle).toHaveAttribute("aria-expanded", "false"));
    expect(sentBodies("POST")).toEqual([sent]);
  });
});

type User = ReturnType<typeof userEvent.setup>;

async function fillVenue(user: User, form: HTMLElement) {
  const field = within(form);
  await user.type(field.getByLabelText(/venue name/i), "Admin Loft");
  await user.type(field.getByLabelText(/venue slug/i), "admin-loft");
  await user.type(field.getByLabelText(/neighborhood/i), "Pilsen");
  await user.type(field.getByLabelText(/address/i), "123 Admin Ave");
  await user.type(field.getByLabelText(/capacity/i), "180");
  await user.type(field.getByLabelText(/source title/i), "Admin Loft calendar");
  await user.type(
    field.getByLabelText(/source url/i),
    "https://example.com/admin-loft",
  );
  await user.type(field.getByLabelText(/last verified/i), "2026-05-19");
}
