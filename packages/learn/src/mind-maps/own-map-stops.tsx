"use client";

import { type OwnMindMapView } from "@zoonk/core/mind-maps/own-map-contract";
import { DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { useExtracted } from "next-intl";
import { DetailContent } from "../_components/detail-page";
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

  if (maps.length === 0) {
    return null;
  }

  return (
    <ul aria-label={t("Maps close to it")} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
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

/** Near matches first, free to open; the account second; the words stay in the box. */
export function NotDrawn({
  guest,
  links,
  maker: Maker,
  map,
}: {
  guest: boolean;
  links: OwnMindMapLinks;
  maker: React.ComponentType<{ words: string | null }>;
  map: OwnMindMapView;
}) {
  const t = useExtracted();

  return (
    <StopScreen title={t("We haven't drawn this one yet")}>
      <NearMatches links={links} maps={map.nearMatches} />

      <p className="text-muted-foreground text-sm">
        <LearnLink
          className="text-foreground font-medium underline underline-offset-4"
          href={guest ? links.signUp : links.upgrade}
        >
          {guest ? t("Create a free account") : t("Subscribe")}
        </LearnLink>{" "}
        {guest
          ? t({
              description:
                "After the link “Create a free account”, when a visitor's map isn't drawn yet and they have no account.",
              message: "to make more maps.",
            })
          : t({
              description: "After the link “Subscribe”, when a learner's map isn't drawn yet.",
              message: "to make more maps now.",
            })}
      </p>

      <Maker words={map.words} />
    </StopScreen>
  );
}
