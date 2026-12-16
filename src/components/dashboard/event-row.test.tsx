import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { EventRow } from "./event-row";
import type { CatalogEvent } from "./types";

const event: CatalogEvent = {
  id: "event_lemtom",
  title: "Lemtom",
  startsAt: "2026-05-24T03:00:00.000Z",
  venue: {
    name: "Spybar",
    neighborhood: "River West",
    capacity: 200,
  },
  artists: [{ name: "Lemtom" }],
  styles: ["house"],
  source: {
    title: "Resident Advisor listing",
    url: "https://example.com/lemtom",
    lastVerifiedAt: "2026-05-15",
  },
};

function renderRow(variant: "recommendation" | "feed" | "compact", compact?: "venue" | "artist") {
  return render(
    <ol>
      <EventRow
        event={event}
        variant={variant}
        compact={compact}
        reason="House match."
        score={0.8}
      />
    </ol>,
  );
}

function expectSourceTitleLink() {
  const title = screen.getByRole("link", { name: /^lemtom$/i });
  expect(title).toHaveAttribute("href", "https://example.com/lemtom");
  expect(title).toHaveAttribute("target", "_blank");
  expect(screen.getByRole("heading", { name: /^lemtom$/i })).toBeInTheDocument();
}

describe("event row", () => {
  it("shows the match score as a percentage and keeps the spoken text", () => {
    renderRow("recommendation");
    expect(screen.getByText("80% match")).toBeInTheDocument();
    expect(screen.getByText("Match 80 percent")).toBeInTheDocument();
    expect(screen.queryByText("0.80")).not.toBeInTheDocument();
  });

  it("does not link a title when the source url is not http or https", () => {
    render(
      <ol>
        <EventRow
          event={{
            ...event,
            source: { ...event.source, url: "javascript:alert(1)" },
          }}
          variant="feed"
        />
      </ol>,
    );

    expect(screen.queryByRole("link", { name: /^lemtom$/i })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^lemtom$/i })).toBeInTheDocument();
  });

  it("links a recommendation title to the source page in a new tab", () => {
    renderRow("recommendation");
    expectSourceTitleLink();
  });

  it("links a feed title to the source page in a new tab", () => {
    renderRow("feed");
    expectSourceTitleLink();
  });

  it("links a compact venue title to the source page in a new tab", () => {
    renderRow("compact", "venue");
    expectSourceTitleLink();
  });

  it("links a compact artist title to the source page in a new tab", () => {
    renderRow("compact", "artist");
    expectSourceTitleLink();
  });

  it("shows a quiet Calendar button on recommendation, feed, and saved rows and triggers onCalendar", async () => {
    const user = userEvent.setup({ delay: null });

    for (const variant of ["recommendation", "feed", "saved"] as const) {
      const onCalendar = vi.fn();
      const { unmount } = render(
        <ol>
          <EventRow
            event={event}
            variant={variant}
            reason="House match."
            score={0.8}
            onCalendar={onCalendar}
          />
        </ol>,
      );

      const button = screen.getByRole("button", { name: /^add lemtom to calendar$/i });
      expect(button).toHaveTextContent(/^Calendar$/);
      expect(button).toHaveAttribute("type", "button");

      await user.click(button);
      expect(onCalendar).toHaveBeenCalledTimes(1);
      unmount();
    }
  });

  it("omits the Calendar button on compact rows and dismissed rows", () => {
    const onCalendar = vi.fn();

    for (const props of [
      { variant: "compact" as const, compact: "venue" as const },
      { variant: "compact" as const, compact: "artist" as const },
      { variant: "feed" as const, dismissed: true },
      { variant: "saved" as const, dismissed: true },
    ]) {
      const { unmount } = render(
        <ol>
          <EventRow event={event} {...props} onCalendar={onCalendar} />
        </ol>,
      );

      expect(
        screen.queryByRole("button", { name: /calendar/i }),
      ).not.toBeInTheDocument();
      unmount();
    }
  });
});
