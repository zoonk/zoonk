import { type Placed, placeStyle } from "@/components/marketing/poster";
import { NoSessionNote } from "@/components/public/no-account-note";
import {
  type ExampleMindMapId,
  getExampleMindMap,
} from "@/lib/public/examples/mind-maps/example-mind-maps";
import { findFinishedPublicMindMapSlug } from "@zoonk/core/mind-maps/public-mind-maps";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { getExtracted } from "next-intl/server";
import Image from "next/image";
import { AskBox, MapMaker } from "./lazy-tool-boxes";

/** A guest's free maps and questions run out, so only a visitor reads it, from the first frame. */
function ToolNote({ children }: { children: string }) {
  return <NoSessionNote className="st-note">{children}</NoSessionNote>;
}

/** The Mind map maker page's box, as the bar, with its note under it. */
export async function MapMakerHero() {
  const t = await getExtracted("marketing");

  return (
    <div className="st-start st-tool-hero">
      <MapMaker
        bar
        id="map-maker"
        note={<ToolNote>{t("No account needed.")}</ToolNote>}
        standalone
      />
    </div>
  );
}

/** The Ask a question page's box: a question or a photo of a page, explained as a short lesson. */
export async function AskHero() {
  const t = await getExtracted("marketing");

  return (
    <div className="st-start st-tool-hero">
      <AskBox bar id="ask-box" note={<ToolNote>{t("No account needed.")}</ToolNote>} />
    </div>
  );
}

/**
 * A real map the maker drew, a page laid on the field: always whole, and white in dark too. Once
 * staff seeded it as a public map, it opens that map's own page, so a visitor can look closer and a
 * crawler reaches it.
 */
export async function HeroMap({
  id,
  priority = false,
  ...placed
}: Placed & { id: ExampleMindMapId; priority?: boolean }) {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const { outline, picture } = getExampleMindMap({ id, locale });

  if (!picture) {
    return null;
  }

  const slug = await findFinishedPublicMindMapSlug({ language: locale, title: outline.title });

  const image = (
    <Image
      alt={
        slug
          ? t({
              description:
                "Describes a mind map the maker drew, for screen readers; the link opens the map's own page.",
              message: "A mind map of {title}. Open the map",
              values: { title: outline.title },
            })
          : `${t("A mind map of")} ${outline.title}`
      }
      height={picture.height}
      // In the hero: on screen from the first frame.
      loading={priority ? "eager" : undefined}
      fetchPriority={priority ? "high" : undefined}
      sizes="(width < 64rem) 100vw, 800px"
      src={picture.url}
      width={picture.width}
    />
  );

  return slug ? (
    <Link
      className="st-piece st-piece-map st-map-door"
      href={`/map/${encodeURIComponent(slug)}`}
      style={placeStyle(placed)}
    >
      {image}
    </Link>
  ) : (
    <div className="st-piece st-piece-map" style={placeStyle(placed)}>
      {image}
    </div>
  );
}
