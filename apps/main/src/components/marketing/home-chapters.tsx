import { getFeatureHref } from "@/lib/public/marketing-pages";
import { getExtracted } from "next-intl/server";
import {
  getFeatureGroupNames,
  getFeatureNames,
  getToolGroupName,
  getToolNames,
} from "./marketing-names";
import {
  Chapter,
  type FeatureRow,
  FeatureRows,
  MapPicture,
  Plate,
  Said,
  Scene,
  SectionNumber,
  Stem,
  ToolDoor,
} from "./site-pieces";

type Names = Awaited<ReturnType<typeof getFeatureNames>>;

function rows(names: Names, lines: [FeatureRow["slug"], string][]): FeatureRow[] {
  return lines.map(([slug, line]) => ({ line, name: names[slug].name, slug }));
}

/** 01 Plan: the goal the visitor typed, and the plan it became. */
async function PlanChapter({ example, names }: { example: string; names: Names }) {
  const [t, groups] = await Promise.all([getExtracted(), getFeatureGroupNames()]);

  return (
    <Chapter
      scene={
        <Scene>
          <Said lead={t("I want to")} words={example} />
          <Stem />
          <Plate
            alt={t("Today’s lessons in a plan about quantum physics, the next one ready to start.")}
            name="homePlan"
          />
        </Scene>
      }
    >
      <SectionNumber name={groups.plan} number="01" />
      <h2 className="st-h2 st-trim">{t("Know what to study today.")}</h2>
      <p className="st-lead st-trim">
        {t(
          "Your goal becomes a plan of short lessons, a few at a time, starting from what you already know.",
        )}
      </p>
      <FeatureRows
        rows={rows(names, [
          ["study-plan", t("A few lessons at a time")],
          ["skip-what-you-know", t("A short test finds it")],
          ["your-own-material", t("From your PDF or notes")],
          ["study-reminders", t("At the time you pick")],
        ])}
      />
    </Chapter>
  );
}

/** 02 Learn: a lesson's question, and the tutor answering about that very question. */
async function LearnChapter({ names }: { names: Names }) {
  const [t, groups] = await Promise.all([getExtracted(), getFeatureGroupNames()]);

  return (
    <Chapter
      flip
      scene={
        <Scene>
          <Plate
            alt={t("A lesson’s question with three answers to pick from.")}
            name="homeQuestion"
          />
          <Stem />
          <Plate
            alt={t("The personal tutor answering a question about that same exercise.")}
            name="homeTutor"
          />
        </Scene>
      }
    >
      <SectionNumber name={groups.learn} number="02" />
      <h2 className="st-h2 st-trim">{t("Lessons you’ll actually finish.")}</h2>
      <p className="st-lead st-trim">
        {t(
          "Each one takes a few minutes, with something to do on every screen. Many put you in a real situation: you decide and see what happens. Stuck? Ask about the question you’re on.",
        )}
      </p>
      <FeatureRows
        rows={rows(names, [
          ["short-lessons", t("A few minutes each")],
          ["personal-tutor", t("Ask where you’re stuck")],
          ["mind-maps", t("A lesson on one page")],
          ["mistake-review", t("Every miss comes back")],
          ["spaced-review", t("Before you forget it")],
        ])}
      />
    </Chapter>
  );
}

/** 03 Practice: a rival beaten, and the certificate at the end. */
async function PracticeChapter({ names }: { names: Names }) {
  const [t, groups] = await Promise.all([getExtracted(), getFeatureGroupNames()]);

  return (
    <Chapter
      scene={
        <Scene>
          <Plate
            alt={t("A challenge won against the Trickster, which completes a stage of the plan.")}
            name="homeDuelWon"
          />
          <Stem />
          <Plate
            alt={t("A certificate of completion with the learner’s name.")}
            name="homeCertificate"
          />
        </Scene>
      }
    >
      <SectionNumber name={groups.practice} number="03" />
      <h2 className="st-h2 st-trim">{t("See if you’re ready before it counts.")}</h2>
      <p className="st-lead st-trim">
        {t(
          "Mock exams, conversations out loud, essays with feedback and a rival to beat. Then a certificate with your name on it.",
        )}
      </p>
      <FeatureRows
        rows={rows(names, [
          ["mock-exams", t("Timed like the real one")],
          ["conversation-practice", t("Out loud")],
          ["writing-feedback", t("By your exam’s criteria")],
          ["challenges", t("A rival to beat")],
          ["certificates", t("For each course you finish")],
        ])}
      />
    </Chapter>
  );
}

/** Tools: the smaller door, a mind map's box and the map it made. */
async function ToolsChapter() {
  const [t, toolGroup, tools] = await Promise.all([
    getExtracted(),
    getToolGroupName(),
    getToolNames(),
  ]);

  return (
    <Chapter
      flip
      scene={
        <Scene>
          <ToolDoor
            action={t("Make my map")}
            href={getFeatureHref("mind-maps")}
            lead={t("A mind map of")}
            words={t("percent change")}
          />
          <Stem center />
          <MapPicture alt={t("A mind map of percent change, drawn on one page.")} id="percent" />
        </Scene>
      }
    >
      <SectionNumber name={toolGroup} />
      <h2 className="st-h2 st-trim">{t("Or start with one thing.")}</h2>
      <p className="st-lead st-trim">
        {t(
          "Make a mind map of any topic, get one question explained, or see your plan before you sign up.",
        )}
      </p>
      <FeatureRows
        rows={[
          { line: t("Any topic on one page"), name: tools["mind-maps"].name, slug: "mind-maps" },
          {
            line: t("Explained as a short lesson"),
            name: tools["short-lessons"].name,
            slug: "short-lessons",
          },
          {
            line: t("Type a goal, see the plan"),
            name: tools["study-plan"].name,
            slug: "study-plan",
          },
        ]}
      />
    </Chapter>
  );
}

/** The homepage's three chapters, in the order a learner lives them, then the tools. */
export async function HomeChapters({ example }: { example: string }) {
  const names = await getFeatureNames();

  return (
    <>
      <PlanChapter example={example} names={names} />
      <LearnChapter names={names} />
      <PracticeChapter names={names} />
      <ToolsChapter />
    </>
  );
}
