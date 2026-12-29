import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { Piece } from "../poster-art";
import { type SolutionContent } from "../solution-page";

/** For somebody who hires: the job says what teaches it, and the page says who passed the test. */
export async function getShowItIdea(): Promise<SolutionContent["ideas"][number]> {
  const t = await getExtracted("marketing");

  return {
    feature: "personal-page",
    headline: t.rich({
      description:
        "On the Career change page, over a company's job and the skills of somebody who learned what it asks for. “It” is what the job asks for. <em> marks the part on its own line.",
      message: "Learn it. <em>Then show it.</em>",
      values: { em },
    }),
    lead: t({
      description:
        "Under “Learn it. Then show it.” The job is a company's opening on Zoonk; the page is the visitor's own.",
      message:
        "A company’s job on Zoonk shows which lessons teach what it asks for. Pass a skill’s test, and it gets a check on your page.",
    }),
    scene: (
      <Scene height={960} phone={680}>
        <Piece
          alt={t({
            description: "Describes a picture of a company's job opening.",
            message:
              "A data analyst job: what’s learned already has a check, and the rest says how many lessons teach it.",
          })}
          at={[0, 60, 400, -3]}
          name="personJob"
          phone={[14, 24, 292, -3]}
        />
        <Piece
          alt={t({
            description: "Describes a picture of an example person's page.",
            message: "A list of skills, with a check on the ones they passed a test for.",
          })}
          at={[230, 640, 370, 3]}
          cut={270}
          layer={3}
          name="personSkills"
          phone={[112, 448, 264, 3]}
        />
      </Scene>
    ),
    tone: "blue",
  };
}
