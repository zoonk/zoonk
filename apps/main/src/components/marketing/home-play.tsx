import { getFeatureHref } from "@/lib/public/marketing-pages";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { Play, Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { HomeLessons } from "./home-lessons";
import { getFeatureNames } from "./marketing-names";
import { PlayableCurve } from "./playables/playable-curve";
import { PlayablePiano } from "./playables/playable-piano";
import { PlayableTriangle } from "./playables/playable-triangle";
import { Cast } from "./poster-art";

/** Lessons are something you do, so this section is too: three lesson tools that work. */
export async function PlaySection() {
  const [t, names] = await Promise.all([getExtracted("marketing"), getFeatureNames()]);

  return (
    <Field tone="sky">
      <div className="st-wrap st-room-top">
        {/* From the headline, so it stays clear of the line under it at any length. */}
        <Scene height={0} phone={0} width={1440}>
          <Cast at={[1040, 60, 250, 8]} name="zu-wow" phone={[240, -127, 140, 8]} />
        </Scene>
        <Headline>
          {t.rich({
            description:
              "The home page, over lesson tools the visitor can play with. <em> marks the part on its own line.",
            message: "Learn <em>by doing.</em>",
            values: { em },
          })}
        </Headline>
        <p className="st-lead">
          {t({
            description:
              "The home page, over a piano, a triangle and a curve that respond to the visitor. “Go on” invites them to try.",
            message:
              "Play a chord. Drag a corner. Lessons give you things to move, and so does this page. Go on.",
          })}
        </p>
        <Link className="st-more st-idea-link" href={getFeatureHref("hands-on-practice")}>
          {names["hands-on-practice"].name}
          <ChevronRightIcon aria-hidden="true" />
        </Link>
      </div>
      <Scene height={760} phone={860} width={1440}>
        <Play
          at={[120, 60, 660, -2]}
          phone={[16, 30, 358, -2]}
          title={t({
            description: "Over piano keys the visitor can press on the home page.",
            message: "Turn C major into C minor.",
          })}
        >
          <PlayablePiano />
        </Play>
        <Play at={[840, -20, 420, 4]} phone={[80, 300, 290, 4]}>
          <PlayableTriangle />
        </Play>
        <Play at={[660, 400, 580, 1.5]} phone={[16, 590, 360, 1.5]}>
          <PlayableCurve />
        </Play>
      </Scene>
      <HomeLessons />
    </Field>
  );
}
