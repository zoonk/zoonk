import { IdeaSection } from "@/components/marketing/idea-section";
import { getFeatureNames } from "@/components/marketing/marketing-names";
import { Scene } from "@/components/marketing/poster";
import { Cast, Prop } from "@/components/marketing/poster-art";
import { Field, Headline, em } from "@/components/marketing/poster-field";
import { getExtracted } from "next-intl/server";
import { type CourseKind } from "./course-kind";
import { type CourseTone } from "./course-tone";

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
  const [t, names] = await Promise.all([getExtracted("marketing"), getFeatureNames()]);

  return (
    <IdeaSection
      flip={false}
      idea={{
        headline: t.rich({
          description:
            "On a language course's page, over talking with a character. <em> marks the part on its own line.",
          message: "Say it out loud <em>before you need it.</em>",
          values: { em },
        }),
        id: "talk",
        lead: t("Talk out loud with a character before you have the conversation for real."),
        link: { name: names["conversation-practice"].name, slug: "conversation-practice" },
        scene: (
          <Scene height={680} phone={340}>
            <Cast at={[300, 80, 300, 7]} name="noodle-cheer" phone={[210, 0, 165, 7]} />
            <Cast at={[0, 270, 320, -6]} layer={3} name="zu-kind" phone={[25, 110, 175, -6]} />
          </Scene>
        ),
        tone: "mint",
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
export function CourseKindSection({ kind }: { kind: CourseKind }) {
  const sections = {
    course: null,
    exam: <ExamMock />,
    language: <LanguageTalk />,
    new: <NewCourseSteps />,
  } satisfies Record<CourseKind, React.ReactNode>;

  return sections[kind];
}
