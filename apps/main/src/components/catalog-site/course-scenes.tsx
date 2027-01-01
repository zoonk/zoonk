import { IdeaSection } from "@/components/marketing/idea-section";
import { getFeatureNames } from "@/components/marketing/marketing-names";
import { Cast, DrawnCard, Prop } from "@/components/marketing/poster-art";
import { getUsualWords } from "@/components/marketing/usual-words";
import { findFirstTunePlay } from "@zoonk/core/library/instruments/lesson-play";
import { instrumentIdSchema } from "@zoonk/core/library/instruments/play-contract";
import { DaysPaper } from "@zoonk/learn/how-it-works/papers";
import { DAYS_IN_A_ROW, TalkCard } from "@zoonk/learn/how-it-works/speak-picture";
import { PaperSheet, Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { type CourseKind } from "./course-kind";
import { type CourseTone } from "./course-tone";
import { PlayingCard } from "./lesson-card";

const NOTES_HEARD = 3;

/** What an exam's course has beyond its lessons: the timed mock. */
async function ExamMock() {
  const [t, names] = await Promise.all([getExtracted("marketing"), getFeatureNames()]);

  return (
    <IdeaSection
      flip={false}
      idea={{
        headline: t.rich({
          description:
            "On an exam course's page, over what a mock exam is for. <em> marks the part on its own line.",
          message: "See where you stand <em>before it counts.</em>",
          values: { em },
        }),
        id: "mock",
        lead: t(
          "Take a timed mock exam. See how you did in each subject and which questions to review.",
        ),
        link: { name: names["mock-exams"].name, slug: "mock-exams" },
        scene: (
          <Scene height={680} phone={340}>
            <Prop at={[230, 90, 340, 8]} name="history" phone={[190, 0, 180, 8]} />
            <Cast at={[20, 280, 300, -6]} layer={3} name="zu-think" phone={[30, 110, 165, -6]} />
          </Scene>
        ),
        tone: "violet",
      }}
    />
  );
}

/** What a language's course has beyond its lessons: talking with a character. */
async function LanguageTalk() {
  const [t, names, usual] = await Promise.all([
    getExtracted("marketing"),
    getFeatureNames(),
    getUsualWords(),
  ]);

  return (
    <IdeaSection
      flip={false}
      idea={{
        headline: usual.talk,
        id: "talk",
        lead: t("Talk out loud with a character before you have the conversation for real."),
        link: { name: names["conversation-practice"].name, slug: "conversation-practice" },
        scene: (
          <Scene height={720} phone={470}>
            <PaperSheet at={[-20, 90, 430, 6]} phone={[4, 20, 280, 6]}>
              <DaysPaper count={DAYS_IN_A_ROW} />
            </PaperSheet>
            <DrawnCard at={[170, 320, 430, -3]} layer={3} phone={[76, 178, 296, -3]}>
              <TalkCard />
            </DrawnCard>
          </Scene>
        ),
        tone: "mint",
      }}
    />
  );
}

/** What an instrument's course has beyond its lessons' words: it hears what's played. */
async function InstrumentListening({ instrument }: { instrument: string | null }) {
  const [t, names] = await Promise.all([getExtracted("marketing"), getFeatureNames()]);
  const { data: id } = instrumentIdSchema.safeParse(instrument);
  const play = id && findFirstTunePlay(id);

  return (
    <IdeaSection
      flip={false}
      idea={{
        headline: t.rich({
          description:
            "On the page of a course that teaches an instrument or singing, over how its lessons hear what the learner plays. <em> marks the part on its own line.",
          message: "The lessons <em>hear you.</em>",
          values: { em },
        }),
        id: "listening",
        lead:
          id === "voice"
            ? t("Sing the note on the screen, and the next one comes up.")
            : t("Play the note on your own instrument, and the next one comes up."),
        link: { name: names["hands-on-practice"].name, slug: "hands-on-practice" },
        scene: (
          <Scene height={680} phone={340}>
            {play && (
              <PlayingCard
                at={[10, 80, 400, -3]}
                heard={NOTES_HEARD}
                phone={[20, 0, 240, -3]}
                play={play}
              />
            )}
            <Cast at={[418, 430, 220, 7]} layer={3} name="zu-cheer" phone={[262, 212, 118, 7]} />
          </Scene>
        ),
        tone: "sky",
      }}
    />
  );
}

/** A course whose lessons don't exist yet: what happens after the press, one poster a step. */
async function NewCourseSteps() {
  const t = await getExtracted("marketing");

  const steps: { cast: "zu-cheer" | "zu-happy" | "zu-think"; title: string; tone: CourseTone }[] = [
    { cast: "zu-think", title: t("A few quick questions"), tone: "sky" },
    { cast: "zu-happy", title: t("Your plan, at your level"), tone: "peach" },
    { cast: "zu-cheer", title: t("Your first lesson"), tone: "mint" },
  ];

  return (
    <Field aria-labelledby="steps-title" tone="paper">
      <div className="st-wrap st-room">
        <Headline id="steps-title">
          {t.rich({
            description:
              "On the page of a course whose lessons are written when a learner starts it. <em> marks the part on its own line.",
            message: "Written for <em>where you are.</em>",
            values: { em },
          })}
        </Headline>
        <ol className="st-newsteps">
          {steps.map((step) => (
            <li className="st-poster" data-tone={step.tone} key={step.cast}>
              <div className="st-poster-words">
                <Headline as="p" size="poster">
                  {step.title}
                </Headline>
              </div>
              <Scene height={440} phone={300} width={387}>
                <Cast at={[90, 200, 210, 0]} name={step.cast} phone={[110, 120, 150, 0]} />
              </Scene>
            </li>
          ))}
        </ol>
      </div>
    </Field>
  );
}

/** The one thing this kind of course has that others don't, on a field of its own. */
export function CourseKindSection({
  instrument,
  kind,
}: {
  instrument: string | null;
  kind: CourseKind;
}) {
  const sections = {
    course: null,
    exam: <ExamMock />,
    instrument: <InstrumentListening instrument={instrument} />,
    language: <LanguageTalk />,
    new: <NewCourseSteps />,
  } satisfies Record<CourseKind, React.ReactNode>;

  return sections[kind];
}
