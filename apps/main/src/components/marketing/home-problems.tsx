import { getSolutionHref } from "@/lib/public/marketing-pages";
import { CoursesPaper, TabPaper } from "@zoonk/learn/how-it-works/course-papers";
import { DaysPaper, NoticePaper } from "@zoonk/learn/how-it-works/papers";
import { DAYS_IN_A_ROW } from "@zoonk/learn/how-it-works/speak-picture";
import { PaperSheet, PosterWall, Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { Cast, Piece, Poster } from "./poster-art";
import { pair } from "./usual-words";

const PROBLEMS_TITLE_ID = "problems-title";

/**
 * The problems we solve, as a visitor would type them in the goal box and as we answer. Under each
 * answer, the product lies on what they do about it today. The plan a goal becomes hangs over the
 * first screen's edge, beside the question.
 */
export async function ProblemsSection() {
  const t = await getExtracted("marketing");

  return (
    <Field aria-labelledby={PROBLEMS_TITLE_ID} tone="paper">
      <div className="st-wrap st-room">
        <div className="st-wall-head">
          <Headline className="st-wall-title" id={PROBLEMS_TITLE_ID}>
            {t.rich({
              description:
                "The home page, over the four problems Zoonk solves: an exam, a language, a new job, a new skill. <em> marks the part on its own line.",
              message: "What do you <em>want to do?</em>",
              values: { em },
            })}
          </Headline>
          <Scene height={0} phone={178}>
            <Cast at={[420, -610, 230, 7]} layer={2} name="zu-cheer" phone={[246, -238, 108, 7]} />
            <Piece
              alt={t("A study plan ready to start: its first three lessons.")}
              at={[120, -420, 460, 3]}
              layer={3}
              name="ready"
              phone={[54, -172, 282, 2]}
            />
          </Scene>
        </div>
        <PosterWall>
          <Poster
            height={760}
            href={getSolutionHref("exam-prep")}
            room={[250, 210]}
            size="small"
            span={6}
            title={pair({
              here: t({
                description:
                  "Follows “There’s too much to study.” and answers it: a plan starts with what gives the most points on the exam.",
                message: "Start with what counts most.",
              }),
              usual: t({
                description:
                  "A card on the home page: what a visitor wants, in their own words. “Start with what counts most.” answers it.",
                message: "I want to pass an exam.",
              }),
            })}
            tone="blue"
            width={590}
          >
            <PaperSheet at={[-24, 292, 330, -7]} phone={[-22, 236, 220, -7]}>
              <NoticePaper />
            </PaperSheet>
            <Piece at={[196, 322, 362, 3]} layer={3} name="planExam" phone={[92, 262, 246, 3]} />
          </Poster>
          <Poster
            height={760}
            href={getSolutionHref("language-learning")}
            room={[250, 210]}
            size="small"
            span={6}
            title={pair({
              here: t({
                description:
                  "Follows “I want to speak a language.” and answers it: conversations out loud from the first lessons.",
                message: "Start by speaking.",
              }),
              usual: t({
                description:
                  "A card on the home page: what a visitor wants, in their own words. “Start by speaking.” answers it.",
                message: "I want to speak a language.",
              }),
            })}
            tone="mint"
            width={590}
          >
            <PaperSheet at={[-24, 300, 330, 6]} phone={[-22, 240, 220, 6]}>
              <DaysPaper count={DAYS_IN_A_ROW} />
            </PaperSheet>
            <Piece at={[212, 316, 348, -3]} layer={3} name="call" phone={[98, 258, 240, -3]} />
          </Poster>
          <Poster
            height={760}
            href={getSolutionHref("career-change")}
            room={[250, 210]}
            size="small"
            span={6}
            title={pair({
              here: t({
                description:
                  "Follows “I want a new job.” and answers it: the plan teaches what the job asks for. “It” is the job.",
                message: "Learn what it asks for.",
              }),
              usual: t({
                description:
                  "A card on the home page: what a visitor wants, in their own words. “Learn what it asks for.” answers it.",
                message: "I want a new job.",
              }),
            })}
            tone="violet"
            width={590}
          >
            <PaperSheet at={[-24, 292, 330, -6]} phone={[-22, 236, 220, -6]}>
              <CoursesPaper />
            </PaperSheet>
            <Piece at={[204, 318, 356, 3]} layer={3} name="lessonSql" phone={[94, 258, 244, 3]} />
          </Poster>
          <Poster
            height={760}
            href={getSolutionHref("learn-anything")}
            room={[250, 210]}
            size="small"
            span={6}
            title={pair({
              here: t({
                description:
                  "Follows “I want to learn something new.” and answers it: lessons where they press and move things.",
                message: "Start by doing.",
              }),
              usual: t({
                description:
                  "A card on the home page: what a visitor wants, in their own words. “Start by doing.” answers it.",
                message: "I want to learn something new.",
              }),
            })}
            tone="peach"
            width={590}
          >
            <PaperSheet at={[-24, 296, 330, 6]} phone={[-22, 238, 220, 6]}>
              <TabPaper />
            </PaperSheet>
            <Piece
              at={[206, 318, 354, -3]}
              layer={3}
              name="lessonWaves"
              phone={[96, 258, 242, -3]}
            />
          </Poster>
        </PosterWall>
      </div>
    </Field>
  );
}
