"use client";

import { Fragment, Suspense, type ReactNode } from "react";

import { LoadError } from "@/components/ui/load-error";
import { LoadingRows } from "@/components/ui/loading-rows";
import { SectionMark } from "@/components/ui/section-mark";
import { SegmentedControl } from "@/components/ui/segmented-control";

import { useAdminCatalogData } from "../admin-data";
import { useQueryChoice } from "../use-query-choice";
import { ArtistLinksList, CreateArtistLinkForm } from "./artist-links-section";
import { ArtistsList, CreateArtistForm } from "./artists-section";
import {
  catalogListSections,
  catalogSectionParam,
  catalogSections,
  type CatalogListSection,
} from "./catalog-sections";
import { CreateEventForm, EventsList } from "./events-section";
import { SourceProvenanceList } from "./provenance-section";
import {
  CreateVenueSignalForm,
  VenueSignalsList,
} from "./venue-signals-section";
import { CreateVenueForm, VenuesList } from "./venues-section";

function CatalogListsContent() {
  const catalog = useAdminCatalogData();
  const [section, setSection] = useQueryChoice(
    catalogSectionParam,
    catalogSections,
    "all",
  );
  const loaded = catalog.catalogLoaded;
  const { catalogState } = catalog;

  async function handleRetryCatalog() {
    const recovered = await catalog.retryCatalog();
    if (recovered) {
      document.getElementById("admin-catalog-lists-heading")?.focus();
    }
  }

  const lists: Record<CatalogListSection, ReactNode> = {
    venues: (
      <VenuesList
        venues={catalog.snapshot.venues}
        loaded={loaded}
        onUpdate={catalog.updateVenue}
        onDelete={catalog.deleteVenue}
      />
    ),
    artists: (
      <ArtistsList
        artists={catalog.snapshot.artists}
        loaded={loaded}
        onUpdate={catalog.updateArtist}
        onDelete={catalog.deleteArtist}
      />
    ),
    events: (
      <EventsList
        events={catalog.snapshot.events}
        venues={catalog.snapshot.venues}
        artists={catalog.snapshot.artists}
        loaded={loaded}
        onUpdate={catalog.updateEvent}
        onDelete={catalog.deleteEvent}
      />
    ),
    links: (
      <ArtistLinksList
        artistLinks={catalog.artistLinks}
        artists={catalog.snapshot.artists}
        loaded={loaded}
        onUpdate={catalog.updateArtistLink}
        onDelete={catalog.deleteArtistLink}
      />
    ),
    signals: (
      <VenueSignalsList
        venueSignals={catalog.venueSignals}
        venues={catalog.snapshot.venues}
        loaded={loaded}
        onUpdate={catalog.updateVenueSignal}
        onDelete={catalog.deleteVenueSignal}
      />
    ),
    sources: (
      <SourceProvenanceList
        records={catalog.snapshot.sources}
        loaded={loaded}
      />
    ),
  };

  return (
    <>
      <SegmentedControl
        label="Catalog section"
        name="catalog-section"
        options={catalogSections}
        value={section}
        onChange={setSection}
      />

      {catalogState.status === "loading" ? (
        <LoadingRows
          label="Loading catalog"
          variant="admin-record"
          count={4}
        />
      ) : catalogState.status === "error" ? (
        <LoadError
          message={catalogState.message}
          retrying={catalogState.retrying}
          onRetry={handleRetryCatalog}
        />
      ) : section === "all" ? (
        catalogListSections.map((value) => (
          <Fragment key={value}>{lists[value]}</Fragment>
        ))
      ) : (
        lists[section]
      )}
    </>
  );
}

export function AdminCatalog() {
  const catalog = useAdminCatalogData();

  return (
    <>
      <header className="rise border-b-2 border-rule-strong pb-7">
        <h1
          id="admin-catalog-heading"
          tabIndex={-1}
          className="scroll-mt-24 font-display text-4xl uppercase leading-[0.9] text-ink sm:text-5xl"
        >
          Admin Catalog
        </h1>
        <p className="mt-4 max-w-2xl text-body text-ink-dim">
          Controlled maintainer tools for Chicago launch data. Source fields are
          required so preview deployments stay reviewable.
        </p>
      </header>

      <div className="mt-10 space-y-14">
        <section
          aria-labelledby="admin-catalog-lists-heading"
          className="space-y-10"
        >
          <SectionMark
            id="admin-catalog-lists-heading"
            title="Catalog Lists"
            index="Catalog / 01"
          />

          <Suspense
            fallback={
              <LoadingRows
                label="Loading catalog"
                variant="admin-record"
                count={4}
              />
            }
          >
            <CatalogListsContent />
          </Suspense>
        </section>

        <section aria-labelledby="admin-catalog-create-heading">
          <SectionMark
            id="admin-catalog-create-heading"
            title="Create Records"
            index="Catalog / 02"
          />

          <div className="divide-y divide-rule border-b border-rule">
            <CreateVenueForm onCreate={catalog.createVenue} />
            <CreateArtistForm onCreate={catalog.createArtist} />
            <CreateEventForm
              venues={catalog.snapshot.venues}
              artists={catalog.snapshot.artists}
              onCreate={catalog.createEvent}
            />
            <CreateArtistLinkForm
              artists={catalog.snapshot.artists}
              onCreate={catalog.createArtistLink}
            />
            <CreateVenueSignalForm
              venues={catalog.snapshot.venues}
              onCreate={catalog.createVenueSignal}
            />
          </div>
        </section>
      </div>
    </>
  );
}
