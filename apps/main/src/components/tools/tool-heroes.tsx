import { CHIP_CLASS } from "@/components/marketing/chip-class";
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
import { AskBox } from "./ask-box";
import { MapMaker } from "./map-maker";

const EXAMPLE_MAPS: readonly ExampleMindMapId[] = ["atom", "percent"];

function FreeNote({ children }: { children: string }) {
  return <p className="text-muted-foreground text-compact -mt-1">{children}</p>;
}

/**
 * The Mind map maker page's hero: the box, then real maps anyone can open, as links, so a visitor
 * sees a finished map before they make one and a crawler reaches the map pages.
 */
export async function MapMakerHero() {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const titles = EXAMPLE_MAPS.map((id) => getExampleMindMap({ id, locale }).outline.title);

  return (
    <div className="flex flex-col gap-4">
      <MapMaker id="map-maker" standalone />
      <FreeNote>{t("Free, no account needed.")}</FreeNote>
      <nav aria-label={t("Example maps")} className="flex flex-wrap items-center gap-2">
        {titles.map((title) => (
          <Link
            className={cn(CHIP_CLASS, "gap-2")}
            href={`/map/${encodeURIComponent(toSlug(title))}`}
            key={title}
          >
            <NetworkIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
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
