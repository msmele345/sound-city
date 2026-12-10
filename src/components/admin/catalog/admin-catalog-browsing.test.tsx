import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { navigationStub } from "@/test/navigation-stub";

import { AdminShell } from "../admin-shell";
import { AdminCatalog } from "./admin-catalog";

const fetchMock = vi.fn();

const readableSource = {
  id: "source_ra",
  title: "Resident Advisor listing",
  url: "https://ra.co/events/1",
  lastVerifiedAt: "2024-05-15",
};

function makeSnapshot(source = readableSource) {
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
        source,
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
        showcase: false,
        source,
        links: [],
      },
    ],
    events: [
      {
        id: "event_family_matters",
        citySlug: "chicago",
        title: "Family Matters feat. Posthuman",
        slug: "family-matters-posthuman",
        startsAt: "2026-05-22T02:00:00.000Z",
        venue: {
          name: "smartbar",
          slug: "smartbar",
          neighborhood: "Wrigleyville",
        },
        artists: [{ name: "Posthuman", slug: "posthuman" }],
        styles: ["techno", "acid"],
        source,
      },
    ],
    sources: [source],
  };
}

function emptySnapshot() {
  return {
    cities: [{ id: "city_chicago", name: "Chicago", slug: "chicago" }],
    venues: [],
    artists: [],
    events: [],
    sources: [],
  };
}

function renderCatalog() {
  return render(
    <AdminShell>
      <AdminCatalog />
    </AdminShell>,
  );
}

const listHeadings = [
  /^venues$/i,
  /^artists$/i,
  /^events$/i,
  /^artist links$/i,
  /^venue signals$/i,
  /^source provenance$/i,
];

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AdminCatalog browsing", () => {
  it("lists catalog records before the create forms", async () => {
    navigationStub.pathname = "/admin";
    fetchMock.mockResolvedValue({ ok: true, json: async () => makeSnapshot() });

    renderCatalog();

    const venuesHeading = await screen.findByRole("heading", {
      name: /^venues$/i,
    });
    const newVenue = screen.getByRole("button", { name: "New venue" });

    expect(
      venuesHeading.compareDocumentPosition(newVenue) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("defaults to All and shows every list section", async () => {
    navigationStub.pathname = "/admin";
    fetchMock.mockResolvedValue({ ok: true, json: async () => makeSnapshot() });

    renderCatalog();

    await screen.findByRole("heading", { name: /^venues$/i });
    for (const heading of listHeadings) {
      expect(
        screen.getByRole("heading", { name: heading }),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByRole("radio", { name: /^all$/i }),
    ).toBeChecked();
  });

  it("filters to one section from the URL", async () => {
    navigationStub.pathname = "/admin";
    navigationStub.search = "?section=artists";
    fetchMock.mockResolvedValue({ ok: true, json: async () => makeSnapshot() });

    renderCatalog();

    expect(
      await screen.findByRole("heading", { name: /^artists$/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /^venues$/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^artists$/i })).toBeChecked();
  });

  it("shows All for an unknown section value", async () => {
    navigationStub.pathname = "/admin";
    navigationStub.search = "?section=bogus";
    fetchMock.mockResolvedValue({ ok: true, json: async () => makeSnapshot() });

    renderCatalog();

    await screen.findByRole("heading", { name: /^venues$/i });
    expect(
      screen.getByRole("heading", { name: /^artists$/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^all$/i })).toBeChecked();
  });

  it("stores the chosen section in the URL", async () => {
    const user = userEvent.setup({ delay: null });
    navigationStub.pathname = "/admin";
    fetchMock.mockResolvedValue({ ok: true, json: async () => makeSnapshot() });

    renderCatalog();
    await screen.findByRole("heading", { name: /^venues$/i });

    await user.click(screen.getByRole("radio", { name: /^venues$/i }));

    expect(navigationStub.replace).toHaveBeenCalledWith(
      "/admin?section=venues",
      { scroll: false },
    );
  });

  it("removes the section parameter for All while keeping other parameters", async () => {
    const user = userEvent.setup({ delay: null });
    navigationStub.pathname = "/admin";
    navigationStub.search = "?section=venues&utm=x";
    fetchMock.mockResolvedValue({ ok: true, json: async () => makeSnapshot() });

    renderCatalog();
    await screen.findByRole("heading", { name: /^venues$/i });

    await user.click(screen.getByRole("radio", { name: /^all$/i }));

    expect(navigationStub.replace).toHaveBeenCalledWith("/admin?utm=x", {
      scroll: false,
    });
  });

  it("explains an empty section only after a successful load", async () => {
    navigationStub.pathname = "/admin";
    fetchMock.mockResolvedValue({ ok: true, json: async () => emptySnapshot() });

    renderCatalog();

    expect(await screen.findByText("No venues yet.")).toBeInTheDocument();
    expect(screen.getByText("No artists yet.")).toBeInTheDocument();
    expect(screen.getByText("No events yet.")).toBeInTheDocument();
    expect(screen.getByText("No artist links yet.")).toBeInTheDocument();
    expect(screen.getByText("No venue signals yet.")).toBeInTheDocument();
    expect(screen.getByText("No source provenance yet.")).toBeInTheDocument();
  });

  it("does not explain an empty section while the load is pending", () => {
    navigationStub.pathname = "/admin";
    fetchMock.mockReturnValue(new Promise(() => {}));

    renderCatalog();

    expect(screen.queryByText("No venues yet.")).not.toBeInTheDocument();
  });

  it("does not explain an empty section after a failed load", async () => {
    navigationStub.pathname = "/admin";
    fetchMock.mockRejectedValue(new Error("network down"));

    renderCatalog();

    expect(
      await screen.findByRole("alert", { name: /admin error/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText("No venues yet.")).not.toBeInTheDocument();
  });

  it("shows readable provenance on record rows and provenance entries", async () => {
    navigationStub.pathname = "/admin";
    fetchMock.mockResolvedValue({ ok: true, json: async () => makeSnapshot() });

    renderCatalog();

    const venueRow = await screen.findByRole("listitem", {
      name: /smartbar venue record/i,
    });
    const rowLink = within(venueRow).getByRole("link", {
      name: "Resident Advisor",
    });
    expect(rowLink).toHaveAttribute("href", "https://ra.co/events/1");
    expect(rowLink).toHaveAttribute("target", "_blank");
    expect(rowLink).toHaveAttribute("rel", "noreferrer");
    expect(
      within(venueRow).getByText(/^verified may 15, 2024$/i),
    ).toBeInTheDocument();

    const provenanceSection = screen.getByRole("region", {
      name: /source provenance/i,
    });
    expect(
      within(provenanceSection).getByRole("link", { name: "Resident Advisor" }),
    ).toHaveAttribute("href", "https://ra.co/events/1");
    expect(
      within(provenanceSection).getByText(/^verified may 15, 2024$/i),
    ).toBeInTheDocument();
    expect(
      within(provenanceSection).queryByRole("heading", {
        name: /resident advisor listing/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      within(provenanceSection).queryByText(/^source url$/i),
    ).not.toBeInTheDocument();
    expect(
      within(provenanceSection).queryByText(/2024-05-15/),
    ).not.toBeInTheDocument();
  });

  it("renders a non-http provenance value as plain text", async () => {
    navigationStub.pathname = "/admin";
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () =>
        makeSnapshot({
          ...readableSource,
          url: "javascript:alert(1)",
        }),
    });

    renderCatalog();

    const venueRow = await screen.findByRole("listitem", {
      name: /smartbar venue record/i,
    });
    expect(within(venueRow).getByText("Resident Advisor")).toBeInTheDocument();
    expect(
      within(venueRow).queryByRole("link", { name: /resident advisor/i }),
    ).not.toBeInTheDocument();

    const provenanceSection = screen.getByRole("region", {
      name: /source provenance/i,
    });
    expect(
      within(provenanceSection).getByText("Resident Advisor"),
    ).toBeInTheDocument();
    expect(within(provenanceSection).queryByRole("link")).not.toBeInTheDocument();
  });

  it("keeps every section label pointed at a real heading and section index markers unique and in order", async () => {
    navigationStub.pathname = "/admin";
    fetchMock.mockResolvedValue({ ok: true, json: async () => makeSnapshot() });

    renderCatalog();

    await screen.findByRole("heading", { name: /^venues$/i });
    const headingsById = new Map(
      screen
        .getAllByRole("heading")
        .filter((heading) => heading.id)
        .map((heading) => [heading.id, heading]),
    );
    const labelledSections = Array.from(
      document.querySelectorAll("section[aria-labelledby]"),
    );
    expect(labelledSections.length).toBeGreaterThanOrEqual(8);
    for (const section of labelledSections) {
      const headingId = section.getAttribute("aria-labelledby");
      expect(headingId).toBeTruthy();
      expect(headingId ? headingsById.has(headingId) : false).toBe(true);
    }

    const markers = screen.getAllByText(/^catalog \/ 0\d$/i);

    expect(markers.map((marker) => marker.textContent)).toEqual([
      "Catalog / 01",
      "Catalog / 02",
    ]);
  });
});
