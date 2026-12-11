"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { SectionMark } from "@/components/ui/section-mark";

import { useCatalogData } from "./catalog-context";
import { EventDiscoveryFeed } from "./event-discovery-feed";
import { hrefWithParam } from "./query-href";
import { useStyleFilter } from "./style-filter-context";
import { parseTimeWindow, type TimeWindow } from "./time-window";

export function EventsView() {
  const { activeStyle, setActiveStyle } = useStyleFilter();
  const { feed, retryFeed } = useCatalogData();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const timeWindow = parseTimeWindow(searchParams.get("when"));

  function timeWindowHref(next: TimeWindow) {
    return hrefWithParam(pathname, searchParams, "when", next === "all" ? null : next);
  }

  return (
    <section id="events" aria-labelledby="latest-heading" className="min-w-0 scroll-mt-24">
      <SectionMark
        id="latest-heading"
        title="Latest Events"
        index="Source verified / 03"
      />
      <EventDiscoveryFeed
        feed={feed}
        activeStyle={activeStyle}
        onStyleChange={setActiveStyle}
        timeWindow={timeWindow}
        timeWindowHref={timeWindowHref}
        onTimeWindowChange={(next) =>
          router.replace(timeWindowHref(next), { scroll: false })
        }
        onRetry={retryFeed}
      />
    </section>
  );
}
