import { getFeatureHref } from "@/lib/public/marketing-pages";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { getFeatureNames } from "./marketing-names";
import { PlayableTides } from "./playables/playable-tides";
import { Cast } from "./poster-art";
import { TryLessons } from "./try-lessons";

/** Lessons are something you do, so this section is too: a real lesson's drawing that works. */
export async function PlaySection() {
  const [t, names] = await Promise.all([getExtracted("marketing"), getFeatureNames()]);

  return (
    <Field tone="sky">
      <div className="st-wrap st-room-top">
        {/* From the headline, so it stays clear of it at any length: beside it on a laptop, over it on a phone. */}
        <Scene height={0} phone={0} width={1440}>
          <Cast at={[1000, 40, 270, 8]} name="zu-wow" phone={[258, -150, 122, 8]} />
        </Scene>
        <Headline>
          {t.rich({
            description:
              "Over a drawing from a lesson that the visitor plays with. The second line is your language's everyday expression for doing something yourself instead of watching, as Portuguese says “Coloque a mão na massa”. <em> marks it, on its own line.",
            message: "Don’t just watch. <em>Get hands-on.</em>",
            values: { em },
          })}
        </Headline>
        <p className="st-lead">
          {t({
            description:
              "The home page, over a drawing from a lesson that the visitor can press and move. The lesson isn't named: it's right below.",
            message: "In your lessons, you change one thing and see what happens. Try this one.",
          })}
        </p>
        <Link className="st-more st-idea-link" href={getFeatureHref("hands-on-practice")}>
          {names["hands-on-practice"].name}
          <ChevronRightIcon aria-hidden="true" />
        </Link>
        <div className="st-playable-stage">
          <PlayableTides />
        </div>
      </div>
      <TryLessons origin="/" />
    </Field>
  );
}
