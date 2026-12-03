"use client";

import Link from "next/link";
import type { FormEvent } from "react";

import { useAdminSession } from "../use-admin-session";
import { ArtistLinksList, CreateArtistLinkForm } from "./artist-links-section";
import { ArtistsList, CreateArtistForm } from "./artists-section";
import { CreateEventForm, EventsList } from "./events-section";
import {
  formValue,
  SectionHeading,
  SubmitButton,
} from "./form-primitives";
import { SourceProvenanceList } from "./provenance-section";
import { useAdminCatalog } from "./use-admin-catalog";
import {
  CreateVenueSignalForm,
  VenueSignalsList,
} from "./venue-signals-section";
import { CreateVenueForm, VenuesList } from "./venues-section";

export function AdminCatalog() {
  const session = useAdminSession();
  const catalog = useAdminCatalog(session);

  async function unlockAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const secret = formValue(form, "adminSecret");
    await catalog.unlock(secret);
  }

  return (
    <div className="relative z-10 mx-auto w-full max-w-[78rem] px-5 py-8 sm:px-8 lg:px-12">
      <header className="rise border-b-2 border-rule-strong pb-7">
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Link
            href="/"
            className="font-mono text-xs uppercase tracking-[0.24em] text-signal underline decoration-rule-strong underline-offset-4"
          >
            Back to dashboard
          </Link>
          <Link
            href="/admin/sources"
            className="font-mono text-xs uppercase tracking-[0.24em] text-signal underline decoration-rule-strong underline-offset-4"
          >
            Source targets
          </Link>
        </div>
        <h1 className="pointer-events-none mt-4 font-display text-[clamp(3rem,10vw,7rem)] uppercase leading-[0.84] text-ink">
          Admin Catalog
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink-dim">
          Controlled maintainer tools for Chicago launch data. Source fields
          are required so preview deployments stay reviewable.
        </p>
      </header>

      <p
        role="alert"
        aria-label="Admin status"
        className="mt-5 border-y border-rule py-3 font-mono text-xs uppercase tracking-[0.16em] text-ink-dim"
      >
        {catalog.status}
      </p>

      {session.requiresSecret ? (
        <form
          aria-label="Unlock admin catalog"
          className="mt-8 max-w-xl border-b border-rule pb-6"
          onSubmit={unlockAdmin}
        >
          <label className="block font-mono text-[0.68rem] uppercase tracking-[0.16em] text-ink-faint">
            Admin secret
            <input
              name="adminSecret"
              required
              type="password"
              autoComplete="current-password"
              className="mt-2 w-full border border-rule bg-bg px-3 py-2 font-sans text-sm normal-case tracking-normal text-ink"
            />
          </label>
          <div className="mt-4">
            <SubmitButton>Unlock admin</SubmitButton>
          </div>
        </form>
      ) : null}

      {session.requiresSecret ? null : (
        <main className="mt-10 grid gap-12 lg:grid-cols-[0.95fr_1.25fr]">
          <section aria-labelledby="create-heading" className="space-y-8">
            <SectionHeading title="Create Records" index="Mutations / 01" />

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

          <section aria-labelledby="lists-heading" className="space-y-10">
            <SectionHeading title="Catalog Lists" index="Review / 02" />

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
            <SourceProvenanceList sources={catalog.snapshot.sources} />
          </section>
        </main>
      )}
    </div>
  );
}
