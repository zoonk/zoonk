import { type FeatureSlug, getFeatureHref } from "@/lib/public/marketing-pages";
import { FEATURE_LOOKS } from "@/lib/public/tones";
import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { PosterRail } from "@zoonk/ui/components/poster-rail";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { getFeatureNames } from "./marketing-names";
import { Cast, Piece, Poster } from "./poster-art";
import { MapPiece } from "./poster-map";

/** What lies on each feature's poster: the product at work, 350 wide, under its two lines of words. */
const SCENES: Readonly<Record<FeatureSlug, ReactNode>> = {
  certificates: (
    <>
      <Piece at={[10, 215, 330, -4]} name="certificatePhysics" phone={[10, 205, 330, -4]} />
      <Cast at={[80, 440, 200, 0]} layer={4} name="zu-proud" phone={[80, 390, 190, 0]} />
    </>
  ),
  "conversation-practice": <Piece at={[25, 205, 300]} name="call" phone={[25, 195, 300]} />,
  "hands-on-practice": (
    <Piece at={[25, 210, 300, 3]} name="lessonWaves" phone={[25, 200, 300, 3]} />
  ),
  "mind-maps": <MapPiece at={[-40, 215, 420, -4]} id="percent" phone={[-30, 205, 400, -4]} />,
  "mistake-review": <Piece at={[25, 210, 300, 2]} name="notebook" phone={[25, 200, 300, 2]} />,
  "mock-exams": <Piece at={[30, 205, 290]} name="mock" phone={[30, 195, 290]} />,
  "personal-page": (
    <>
      <Piece at={[25, 210, 300, 3]} name="personPage" phone={[25, 200, 300, 3]} />
      <Cast at={[-10, 440, 180, -6]} layer={4} name="zu-proud" phone={[-10, 420, 170, -6]} />
    </>
  ),
  "personal-tutor": (
    <>
      <Piece at={[10, 200, 240, -8]} name="drawingMolecule" phone={[10, 190, 230, -8]} />
      <Cast at={[170, 170, 190, 8]} layer={3} name="zu-kind" phone={[170, 155, 180, 8]} />
      <Piece at={[20, 365, 310]} layer={4} name="tutorMolecule" phone={[20, 335, 310]} />
    </>
  ),
  "short-lessons": <Piece at={[30, 205, 290]} name="earth" phone={[30, 195, 290]} />,
  "skip-what-you-know": (
    <>
      <Piece at={[20, 215, 310, -3]} name="testOut" phone={[20, 205, 310, -3]} />
      <Cast at={[80, 440, 200, 4]} layer={4} name="zu-cheer" phone={[80, 395, 190, 4]} />
    </>
  ),
  "spaced-review": <Piece at={[25, 215, 300, -2]} name="lessonReview" phone={[25, 205, 300, -2]} />,
  "study-plan": <Piece at={[25, 210, 300, 2]} name="planPhysics" phone={[25, 200, 300, 2]} />,
  "study-reminders": (
    <>
      <Piece at={[15, 215, 320, -3]} name="reminders" phone={[15, 205, 320, -3]} />
      <Cast at={[80, 410, 200, -4]} layer={4} name="zu-sleepy" phone={[80, 380, 190, -4]} />
    </>
  ),
  trickster: <Cast at={[0, 190, 350, 3]} name="trickster-sly" phone={[10, 180, 330, 3]} />,
  "writing-feedback": (
    <Piece at={[25, 215, 300, -2]} name="writingResult" phone={[25, 205, 300, -2]} />
  ),
  "your-own-material": (
    <Piece at={[25, 215, 300, 2]} name="understoodBiology" phone={[25, 205, 300, 2]} />
  ),
};

/** A feature's poster in a rail: its name, its line and the product at work. */
async function FeaturePoster({ slug }: { slug: FeatureSlug }) {
  const names = await getFeatureNames();

  return (
    <Poster
      href={getFeatureHref(slug)}
      note={names[slug].line}
      title={names[slug].name}
      tone={FEATURE_LOOKS[slug].tone}
    >
      {SCENES[slug]}
    </Poster>
  );
}

/** The other features a page leads to, under its own heading when a page names it. */
export async function RelatedPosters({
  slugs,
  title,
}: {
  slugs: readonly FeatureSlug[];
  title?: string;
}) {
  const t = await getExtracted("marketing");
  const heading = title ?? t("See also");

  return (
    <Field aria-labelledby="see-also" tone="paper">
      <div className="st-wrap st-rail-head">
        <Headline id="see-also" size="small">
          {heading}
        </Headline>
      </div>
      <PosterRail label={heading}>
        {slugs.map((slug) => (
          <FeaturePoster key={slug} slug={slug} />
        ))}
      </PosterRail>
      <div className="st-rail-foot" />
    </Field>
  );
}
