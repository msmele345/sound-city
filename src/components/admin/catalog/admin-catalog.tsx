"use client";

import { useAdminCatalogData } from "../admin-data";
import { ArtistLinksList, CreateArtistLinkForm } from "./artist-links-section";
import { ArtistsList, CreateArtistForm } from "./artists-section";
import { CreateEventForm, EventsList } from "./events-section";
import { SectionHeading } from "../form-primitives";
import { SourceProvenanceList } from "./provenance-section";
import {
  CreateVenueSignalForm,
  VenueSignalsList,
} from "./venue-signals-section";
import { CreateVenueForm, VenuesList } from "./venues-section";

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
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink-dim">
          Controlled maintainer tools for Chicago launch data. Source fields are
          required so preview deployments stay reviewable.
        </p>
      </header>

      <div className="mt-10 grid gap-12 lg:grid-cols-[0.95fr_1.25fr]">
        <section
          aria-labelledby="admin-catalog-create-heading"
          className="space-y-8"
        >
          <SectionHeading
            id="admin-catalog-create-heading"
            title="Create Records"
            index="Catalog / 01"
          />

          <CreateVenueForm onCreate={catalog.createVenue} />
          <CreateArtistForm onCreate={catalog.createArtist} />
          <CreateEventForm onCreate={catalog.createEvent} />
          <CreateArtistLinkForm
            defaultArtistSlug={catalog.snapshot.artists[0]?.slug}
            onCreate={catalog.createArtistLink}
          />
          <CreateVenueSignalForm
            defaultVenueSlug={catalog.snapshot.venues[0]?.slug}
            onCreate={catalog.createVenueSignal}
          />
        </section>

        <section
          aria-labelledby="admin-catalog-lists-heading"
          className="space-y-10"
        >
          <SectionHeading
            id="admin-catalog-lists-heading"
            title="Catalog Lists"
            index="Catalog / 02"
          />

          <VenuesList
            venues={catalog.snapshot.venues}
            onUpdate={catalog.updateVenue}
            onDelete={catalog.deleteVenue}
          />
          <ArtistsList
            artists={catalog.snapshot.artists}
            onUpdate={catalog.updateArtist}
            onDelete={catalog.deleteArtist}
          />
          <EventsList
            events={catalog.snapshot.events}
            onUpdate={catalog.updateEvent}
            onDelete={catalog.deleteEvent}
          />
          <ArtistLinksList
            artistLinks={catalog.artistLinks}
            onUpdate={catalog.updateArtistLink}
            onDelete={catalog.deleteArtistLink}
          />
          <VenueSignalsList
            venueSignals={catalog.venueSignals}
            onUpdate={catalog.updateVenueSignal}
            onDelete={catalog.deleteVenueSignal}
          />
          <SourceProvenanceList records={catalog.snapshot.sources} />
        </section>
      </div>
    </>
  );
}
