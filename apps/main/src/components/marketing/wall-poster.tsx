import { type Tone } from "@/components/marketing/poster-field";
import { type FeatureSlug, getFeatureHref } from "@/lib/public/marketing-pages";
import { type ComponentProps, type ReactNode } from "react";
import { Poster } from "./poster-art";

/** A poster's width at 1440 for each span of the wall's twelve columns. */
const SPAN_WIDTH = { 12: 1200, 4: 387, 5: 488, 7: 692, 8: 793 } as const;

type WallSpan = keyof typeof SPAN_WIDTH;

/** A wall's posters are shorter than a rail's, so their pieces start higher. */
const WORDS_ROOM = [155, 155] as const;

/** One feature on the wall: its name, its line and the product at work. */
export function WallPoster({
  children,
  height = 460,
  name,
  room = WORDS_ROOM,
  slug,
  span,
  tone,
}: {
  children: ReactNode;
  height?: number;
  name: { line: string; name: string; short?: string };
  room?: ComponentProps<typeof Poster>["room"];
  slug: FeatureSlug;
  span: WallSpan;
  tone: Exclude<Tone, "paper">;
}) {
  return (
    <Poster
      height={height}
      href={getFeatureHref(slug)}
      note={name.short ?? name.line}
      room={room}
      size="goal"
      span={span}
      title={name.name}
      tone={tone}
      width={SPAN_WIDTH[span]}
    >
      {children}
    </Poster>
  );
}
