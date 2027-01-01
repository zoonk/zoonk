import { type PieceName } from "@/lib/pieces";
import { PosterBody, posterProps } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { PosterRail } from "@zoonk/ui/components/poster-rail";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";
import { Piece } from "./pieces";

function Example({
  name,
  title,
  tone,
}: Pick<ComponentProps<typeof PosterBody>, "title"> &
  Pick<Parameters<typeof posterProps>[0], "tone"> & { name: PieceName }) {
  return (
    <div {...posterProps({ tone })}>
      <PosterBody size="goal" title={title}>
        <Piece at={[30, 150, 290]} name={name} phone={[30, 140, 290]} />
      </PosterBody>
    </div>
  );
}

/** The page of four made-up companies, each in the look of its own website. A drawing, so its Markdown leaves it out. */
export function HomeExamples() {
  const t = useExtracted();

  return (
    <Field data-markdown="skip" tone="paper">
      <div className="st-wrap st-rail-head">
        <Headline>
          {t.rich({
            description:
              "Over example pages for a robot maker, a coffee roaster, a booking app and a bike shop, each in its own colors and typeface. “It” is the company's page on Zoonk. <em> marks the part on its own line.",
            message: "It looks <em>like your website.</em>",
            values: { em },
          })}
        </Headline>
      </div>
      <PosterRail
        label={t({
          description: "Names a row of example pages for screen readers.",
          message: "Example pages",
        })}
      >
        <Example
          name="robots"
          title={t.rich({
            description:
              "What someone wants to do on a robot maker's page. <em> marks the part on its own line.",
            message: "Automate <em>a night shift</em>",
            values: { em },
          })}
          tone="blue"
        />
        <Example
          name="roastery"
          title={t.rich({
            description:
              "What someone wants to do on a coffee roaster's page. <em> marks the part on its own line.",
            message: "Brew <em>a better cup</em>",
            values: { em },
          })}
          tone="peach"
        />
        <Example
          name="booking"
          title={t.rich({
            description:
              "What someone wants to do on a booking app's page: be booked by clients in other cities. <em> marks the part on its own line.",
            message: "Get booked <em>in any city</em>",
            values: { em },
          })}
          tone="mint"
        />
        <Example
          name="bikes"
          title={t.rich({
            description:
              "What someone wants to do on a bike shop's page. <em> marks the part on its own line.",
            message: "Fix <em>a slipping chain</em>",
            values: { em },
          })}
          tone="violet"
        />
      </PosterRail>
      <div className="st-rail-foot" />
    </Field>
  );
}
