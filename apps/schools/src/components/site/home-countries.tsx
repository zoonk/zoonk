import { type PieceName } from "@/lib/pieces";
import { PosterBody, posterProps } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { PosterRail } from "@zoonk/ui/components/poster-rail";
import { getExtracted } from "next-intl/server";
import { type ComponentProps } from "react";
import { getCodePiece } from "./own-place";
import { Piece } from "./pieces";

const WIDTH = 387;

// copied-on-purpose: each site draws pieces of its own.
function Place({
  name,
  title,
  tone,
}: Pick<ComponentProps<typeof PosterBody>, "title"> &
  Pick<Parameters<typeof posterProps>[0], "tone"> & { name: PieceName }) {
  return (
    <div {...posterProps({ tone, width: WIDTH })}>
      <PosterBody size="goal" title={title} width={WIDTH}>
        <Piece at={[42, 150, 303]} name={name} phone={[48, 140, 290]} />
      </PosterBody>
    </div>
  );
}

/** The two curricula that are loaded, the reader's own first, and what a school anywhere else does. */
export async function HomeCountries() {
  const [t, codePiece] = await Promise.all([getExtracted(), getCodePiece()]);

  const unitedStates = (
    <Place
      key="us"
      name="codeUs"
      title={t.rich({
        description:
          "On a poster: a country and a code from its curriculum. Keep the code. <em> marks the part on its own line.",
        message: "United States <em>6.RP.A.3a</em>",
        values: { em },
      })}
      tone="blue"
    />
  );

  const brazil = (
    <Place
      key="br"
      name="codeBr"
      title={t.rich({
        description:
          "On a poster: a country and a code from its curriculum. Keep the code. <em> marks the part on its own line.",
        message: "Brazil <em>EF06MA07</em>",
        values: { em },
      })}
      tone="mint"
    />
  );

  return (
    <Field tone="paper">
      <div className="st-wrap st-rail-head">
        <Headline>
          {t.rich({
            description:
              "Over a class in the United States, one in Brazil and a school with its own curriculum. <em> marks the part on its own line.",
            message: "Your country. <em>Your curriculum.</em>",
            values: { em },
          })}
        </Headline>
      </div>
      <PosterRail
        label={t({
          description: "Names a row of posters, one per country, for screen readers.",
          message: "Curricula",
        })}
      >
        {codePiece === "codeBr" ? [brazil, unitedStates] : [unitedStates, brazil]}
        <Place
          name="rulesElsewhere"
          title={t.rich({
            description:
              "On a poster: a school in any other country uses its own curriculum. <em> marks the part on its own line.",
            message: "Anywhere else <em>bring your own</em>",
            values: { em },
          })}
          tone="peach"
        />
      </PosterRail>
      <div className="st-rail-foot" />
    </Field>
  );
}
