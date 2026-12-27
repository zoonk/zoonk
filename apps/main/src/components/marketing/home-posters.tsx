import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getFeatureHref, getSolutionHref } from "@/lib/public/marketing-pages";
import { PosterWall, Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { PosterRail } from "@zoonk/ui/components/poster-rail";
import { getExtracted } from "next-intl/server";
import { Cast, GoalWords, Piece, Poster, Prop } from "./poster-art";
import { MapPiece } from "./poster-map";
import { ToolBoxLink } from "./tool-box-link";

/** The lessons' drawings that lie around the home page's first words. */
export function HomeHeroPieces() {
  return (
    <Scene height={940} phone={250} width={1440}>
      <Piece eager at={[-80, 130, 330, -12]} name="drawingOffside" phone={[-60, 24, 170, -12]} />
      <Piece eager at={[-50, 460, 310, 8]} name="notation" phone={null} />
      <Piece eager at={[70, 680, 300, -7]} name="drawingLock" phone={[-60, 144, 190, 8]} />
      <Piece eager at={[1180, 120, 330, 10]} name="drawingPerspective" phone={[270, 24, 180, 11]} />
      <Piece eager at={[1200, 380, 290, -8]} name="drawingWaves" phone={[272, 134, 150, -8]} />
    </Scene>
  );
}

/** The goal becomes a plan: its card hangs over the first screen's edge, with Zu behind it. */
export async function PlanSection() {
  const t = await getExtracted("marketing");

  return (
    <Field tone="paper">
      <div className="st-wrap st-beside st-home-plan">
        <div className="st-words">
          <Headline>
            {t.rich({
              description:
                "The home page, over a picture of a plan: the visitor says the goal, Zoonk makes the plan. <em> marks the part on its own line.",
              message: "You bring the goal. <em>We plan the rest.</em>",
              values: { em },
            })}
          </Headline>
          <p className="st-lead">
            {t(
              "Your goal becomes short lessons, a few at a time, starting from what you already know.",
            )}
          </p>
        </div>
        <Scene height={500} phone={460}>
          <Cast at={[420, -470, 230, 7]} layer={2} name="zu-cheer" phone={[210, -152, 150, 7]} />
          <Piece
            alt={t("A study plan ready to start: its first three lessons, then a practice.")}
            at={[120, -280, 460, 3]}
            layer={3}
            name="ready"
            phone={[35, -20, 320, 2]}
          />
        </Scene>
      </div>
    </Field>
  );
}

/** Six goals as the posters a store shows, each the door to its solution's page. */
export async function GoalsSection() {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return (
    <Field aria-labelledby="goals-title" tone="paper">
      <div className="st-wrap st-rail-head">
        <Headline id="goals-title">
          {t.rich({
            description:
              "The home page, over examples of goals. <em> marks the part on its own line.",
            message: "What do you <em>want to learn?</em>",
            values: { em },
          })}
        </Headline>
      </div>
      <PosterRail label={t("Example goals")}>
        <Poster
          href={getSolutionHref("exam-prep")}
          size="goal"
          title={<GoalWords goal={goals["exam-prep"]} />}
          tone="blue"
        >
          <Piece at={[30, 225, 290]} name="lessonAverage" phone={[30, 205, 290]} />
          <Cast at={[215, 470, 145, 6]} layer={4} name="zu-think" phone={[212, 425, 140, 6]} />
        </Poster>
        <Poster
          href={getSolutionHref("language-learning")}
          size="goal"
          title={<GoalWords goal={goals["language-learning"]} />}
          tone="mint"
        >
          <Piece at={[25, 235, 300]} name="call" phone={[25, 215, 300]} />
        </Poster>
        <Poster
          href={getSolutionHref("career-change")}
          size="goal"
          title={<GoalWords goal={goals["career-change"]} />}
          tone="violet"
        >
          <Piece at={[30, 225, 290]} name="lessonSql" phone={[30, 205, 290]} />
        </Poster>
        <Poster
          href={getSolutionHref("grow-your-business")}
          size="goal"
          title={<GoalWords goal={goals["grow-your-business"]} />}
          tone="peach"
        >
          <Piece at={[30, 225, 290]} name="lessonWordOfMouth" phone={[30, 205, 290]} />
          <Prop at={[195, 460, 160, 8]} layer={4} name="economics" phone={[195, 410, 150, 8]} />
        </Poster>
        <Poster
          href={getSolutionHref("school-and-college")}
          size="goal"
          title={<GoalWords goal={goals["school-and-college"]} />}
          tone="sky"
        >
          <Piece at={[25, 225, 300]} name="planSchool" phone={[25, 205, 300]} />
          <Cast at={[90, 470, 190, -4]} layer={4} name="zu-happy" phone={[90, 420, 180, -4]} />
        </Poster>
        <Poster
          href={getSolutionHref("learn-anything")}
          size="goal"
          title={<GoalWords goal={goals["learn-anything"]} />}
          tone="violet"
        >
          <Prop at={[50, 380, 250, 6]} name="quantum-physics" phone={[60, 340, 230, 6]} />
          <Piece at={[30, 225, 290, -2]} name="lessonWaves" phone={[30, 205, 290, -2]} />
        </Poster>
      </PosterRail>
      <div className="st-rail-foot" />
    </Field>
  );
}

export async function TutorSection() {
  const t = await getExtracted("marketing");

  return (
    <Field tone="mint">
      <div className="st-wrap st-beside" data-flip>
        <div className="st-words">
          <Headline>
            {t.rich({
              description:
                "The home page, over a chat with the personal tutor. <em> marks the part on its own line.",
              message: "Stuck? Ask your <em>personal tutor.</em>",
              values: { em },
            })}
          </Headline>
          <p className="st-lead">
            {t(
              "It sees the question you’re on, so the answer is about that exact question. Ask for another example, or a simpler one.",
            )}
          </p>
        </div>
        <Scene height={840} phone={620}>
          <Piece at={[-100, 140, 460, -9]} name="molecule" phone={[-30, 60, 280, -9]} />
          <Cast at={[270, 70, 380, 8]} layer={3} name="zu-kind" phone={[180, -20, 210, 8]} />
          <Piece
            alt={t("A chat with the tutor about why a molecule’s lines are doubled.")}
            at={[0, 450, 420]}
            layer={4}
            name="tutorMolecule"
            phone={[20, 230, 350]}
          />
        </Scene>
      </div>
    </Field>
  );
}

export async function PracticeSection() {
  const t = await getExtracted("marketing");

  return (
    <Field tone="paper">
      <div className="st-wrap st-room">
        <PosterWall>
          <Poster
            height={860}
            href={getFeatureHref("mock-exams")}
            note={t("The real exam’s sections and clock")}
            room={[240, 190]}
            size="section"
            span={6}
            title={t.rich({
              description:
                "A card that opens the Mock exams page. <em> marks the part on its own line.",
              message: "Try a timed <em>mock exam</em>",
              values: { em },
            })}
            tone="blue"
            width={590}
          >
            <Cast at={[10, 280, 180, -8]} name="zu-think" phone={null} />
            <Piece at={[160, 250, 370]} name="mock" phone={[30, 200, 290]} />
            <Piece at={[20, 520, 250, -7]} cut={200} layer={3} name="mockResult" phone={null} />
          </Poster>
          <Poster
            height={860}
            href={getFeatureHref("trickster")}
            note={t("A rival to beat every few lessons")}
            room={[235, 180]}
            size="section"
            span={6}
            title={t.rich({
              description:
                "[poster] A card that opens the Trickster page; the Trickster is the rival a learner beats. <em> marks the part on its own line.",
              message: "Beat the <em>Trickster</em>",
              values: { em },
            })}
            tone="violet"
            width={590}
          >
            <Piece at={[40, 250, 310, -3]} name="duel" phone={[20, 190, 270, -3]} />
            <Cast
              at={[210, 390, 380, 4]}
              layer={4}
              name="trickster-smug"
              phone={[150, 290, 205, 4]}
            />
          </Poster>
        </PosterWall>
      </div>
    </Field>
  );
}

export async function MapSection() {
  const t = await getExtracted("marketing");

  return (
    <Field tone="peach">
      <div className="st-wrap st-beside">
        <div className="st-words">
          <Headline>
            {t.rich({
              description:
                "The home page, over a mind map: any topic drawn on one page. <em> marks the part on its own line.",
              message: "Any topic, <em>on one page.</em>",
              values: { em },
            })}
          </Headline>
          <p className="st-lead">{t("Type a topic or attach your notes. We draw the mind map.")}</p>
          <ToolBoxLink
            action={t("Make my map")}
            href={getFeatureHref("mind-maps")}
            lead={t("A mind map of")}
            words={t("percent change")}
          />
        </div>
        <Scene height={800} phone={440}>
          <MapPiece
            alt={t("A mind map of percent change, drawn on one page.")}
            at={[40, 90, 600, 4]}
            id="percent"
            phone={[20, 30, 350, 3]}
          />
        </Scene>
      </div>
    </Field>
  );
}
