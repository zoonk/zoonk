"use client";

import { type OwnMindMapView } from "@zoonk/core/mind-maps/own-map-contract";
import { DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { CreateAccountLink } from "../_components/create-account-link";
import { DetailContent } from "../_components/detail-page";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { GateWords, SubscribeGate } from "../_components/subscribe-gate";
import { useOffersSubscription } from "../learn-context";
import { LearnLink } from "../learn-link";
import { toMindMapSrc } from "./_utils/mind-map-urls";
import { type OwnMindMapLinks } from "./own-mind-map-actions";

function NearMatches({
  links,
  maps,
}: {
  links: OwnMindMapLinks;
  maps: OwnMindMapView["nearMatches"];
}) {
  const t = useExtracted();
  const titleId = useId();

  if (maps.length === 0) {
    return null;
  }

  return (
    <PageSection aria-labelledby={titleId}>
      <PageSectionHeader>
        <PageSectionTitle id={titleId}>
          {t({
            description:
              "Heading over maps already made on topics close to what the learner asked for, which they can open now while theirs can't be made.",
            message: "Maps you can open now",
          })}
        </PageSectionTitle>
      </PageSectionHeader>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {maps.map((near) => (
          <li key={near.slug}>
            <LearnLink
              className="group/near focus-visible:ring-ring/50 flex flex-col gap-2 rounded-xl outline-none focus-visible:ring-[3px]"
              href={links.publicPage(near.slug)}
            >
              {near.thumbnailUrl ? (
                // oxlint-disable-next-line next/no-img-element -- @zoonk/learn doesn't depend on next/image; thumbnails are stored, optimized webp files.
                <img
                  alt=""
                  className="outline-border bg-card aspect-square w-full rounded-xl object-cover outline -outline-offset-1"
                  decoding="async"
                  height={256}
                  src={toMindMapSrc(near.thumbnailUrl)}
                  width={256}
                />
              ) : (
                <span className="bg-muted aspect-square w-full rounded-xl" />
              )}
              <span className="text-sm font-medium text-balance group-hover/near:underline">
                {near.title}
              </span>
            </LearnLink>
          </li>
        ))}
      </ul>
    </PageSection>
  );
}

export function StopScreen({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <>
      <DetailHero>
        <DetailHeroText>
          <DetailTitle>{title}</DetailTitle>
        </DetailHeroText>
      </DetailHero>
      <DetailContent className="max-w-xl">{children}</DetailContent>
    </>
  );
}

/**
 * The learner's maps are used up and no map like theirs exists: the gate says so with its one way
 * on, and maps close to it are there to open meanwhile. Nothing offers to make it until the gate
 * lifts.
 */
export function NotDrawn({
  guest,
  links,
  map,
}: {
  guest: boolean;
  links: OwnMindMapLinks;
  map: OwnMindMapView;
}) {
  const t = useExtracted();
  const offered = useOffersSubscription();

  return (
    <StopScreen title={t("We haven’t drawn this one yet")}>
      {guest ? (
        <div className="flex flex-col items-start gap-2" data-slot="sign-up-gate" role="status">
          <GateWords
            line={t({
              description:
                "Under “We haven't drawn this one yet”, when a visitor without an account has made all the mind maps they can.",
              message: "You’ve made all the maps you can without an account.",
            })}
          />
          <CreateAccountLink href={links.signUp} />
        </div>
      ) : (
        <SubscribeGate>
          {offered
            ? t({
                description:
                  "Under “We haven't drawn this one yet”, when the learner has used their mind maps; the Subscribe button follows.",
                message: "You’ve used your mind maps. Subscribe to make this one now.",
              })
            : t("You’ve used your mind maps")}
        </SubscribeGate>
      )}

      <NearMatches links={links} maps={map.nearMatches} />
    </StopScreen>
  );
}
