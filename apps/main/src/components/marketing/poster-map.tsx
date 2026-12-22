import {
  type ExampleMindMapId,
  getExampleMindMap,
} from "@/lib/public/examples/mind-maps/example-mind-maps";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Placed, placeStyle } from "@zoonk/ui/components/poster";
import Image from "next/image";

/** One of the two real mind maps, a page laid on the field: always whole, and white in dark too. */
export async function MapPiece({
  alt = "",
  id,
  ...placed
}: Placed & { alt?: string; id: ExampleMindMapId }) {
  const { picture } = getExampleMindMap({ id, locale: await getAppLocale() });

  if (!picture) {
    return null;
  }

  return (
    <div
      className="st-piece st-piece-map"
      data-no-phone={placed.phone ? undefined : true}
      style={placeStyle(placed)}
    >
      <Image
        alt={alt}
        height={picture.height}
        sizes="(width < 64rem) 100vw, 800px"
        src={picture.url}
        width={picture.width}
      />
    </div>
  );
}
