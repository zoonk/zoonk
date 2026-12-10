import { CHIP_CLASS } from "@/components/marketing/chip-class";
import { NoSessionNote } from "@/components/public/no-account-note";
import { getAppLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import {
  type ExampleMindMapId,
  getExampleMindMap,
} from "@/lib/public/examples/mind-maps/example-mind-maps";
import { cn } from "@zoonk/ui/lib/utils";
import { toSlug } from "@zoonk/utils/string";
import { NetworkIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import Image from "next/image";
import { AskBox, MapMaker } from "./lazy-tool-boxes";

const EXAMPLE_MAPS: readonly ExampleMindMapId[] = ["atom", "percent"];

/** The chip's mark is the map itself, small; the icon stands in where its picture failed its check. */
function MapThumbnail({ url }: { url: string | null }) {
  if (!url) {
    return <NetworkIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />;
  }

  return (
    <Image
      alt=""
      className="bg-background ring-border size-8 shrink-0 rounded-full object-cover ring-1"
      height={32}
      // In the hero, beside the box: on screen from the first frame.
      loading="eager"
      sizes="32px"
      src={url}
      width={32}
    />
  );
}

/** A guest's free maps and questions run out, so only a visitor reads it, from the first frame. */
function FreeNote({ children }: { children: string }) {
  return (
    <NoSessionNote className="text-muted-foreground text-compact -mt-1">{children}</NoSessionNote>
  );
}

/**
 * The Mind map maker page's hero: the box, then real maps anyone can open, as links, so a visitor
 * sees a finished map before they make one and a crawler reaches the map pages.
 */
export async function MapMakerHero() {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const maps = EXAMPLE_MAPS.map((id) => getExampleMindMap({ id, locale }));

  return (
    <div className="flex flex-col gap-4">
      <MapMaker id="map-maker" standalone />
      <FreeNote>{t("Free, no account needed.")}</FreeNote>
      <nav aria-label={t("Example maps")} className="flex flex-wrap items-center gap-2">
        {maps.map(({ outline: { title }, picture }) => (
          <Link
            className={cn(CHIP_CLASS, "gap-2", picture && "ps-1.5")}
            href={`/map/${encodeURIComponent(toSlug(title))}`}
            key={title}
          >
            <MapThumbnail url={picture?.url ?? null} />
            <span className="min-w-0 truncate">{title}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** The Ask a question page's hero: a question or a photo of a page, explained as a short lesson. */
export async function AskHero() {
  const t = await getExtracted("marketing");

  return (
    <div className="flex flex-col gap-4">
      <AskBox id="ask-box" />
      <FreeNote>{t("Free, no account needed.")}</FreeNote>
    </div>
  );
}
