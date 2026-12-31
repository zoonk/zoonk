"use client";

import { AnswererPart } from "@/components/practice/colleague-parts";
import { GiveSituation } from "@/components/practice/give-situation";
import { JoinColleague } from "@/components/practice/join-screens";
import { PersonCard, PersonColumns, PersonFacts } from "@/components/practice/person-card";
import { WrittenFacts } from "@/components/practice/person-facts";
import { QuietLine } from "@/components/practice/practice-parts";
import { WhoTried } from "@/components/practice/who-tried";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { Textarea } from "@zoonk/ui/components/textarea";
import { EyeOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DemoHost } from "./demo-host";
import { DIANE } from "./team-calls";
import { ADDRESS, TODAY, toId } from "./team-day";
import { TeamChildPage } from "./team-frame";
import { useSofaGoals } from "./team-goals";
import { LEO, MAYA, NINA } from "./team-people";

const ignore = () => null;

/** What she wants and hides, for the page a company writes and for whoever plays her. */
function useDiane() {
  const t = useExtracted("teamDemo");

  return {
    hides: t("She needs it by Saturday: her mother turns eighty and eleven people are coming."),
    limit: t("A sofa in her house by Friday night. After that she wants her money back."),
    wants: t("A sofa with nothing wrong with it, soon."),
  };
}

export function SituationPage() {
  const t = useExtracted("teamDemo");
  const { hides, limit, wants } = useDiane();
  const title = t("The sofa arrived torn");
  const says = t("Your driver just left me a sofa with a ripped corner.");

  return (
    <TeamChildPage
      at="practice"
      back={t("Practice")}
      actions={
        <GiveSituation
          company={ADDRESS}
          isMain
          situation={{ id: toId(1), title }}
          size="bar"
          today={new Date(TODAY)}
        />
      }
      header={false}
      person={MAYA}
      title={title}
    >
      <PersonColumns>
        <PersonCard person={{ ...DIANE, relation: t("a customer") }} says={says} starts="annoyed" />
        <PersonFacts>
          <WhoTried
            company={ADDRESS}
            done={1}
            given={2}
            people={[LEO, NINA].map(({ name }, index) => ({
              id: toId(index + 1),
              isDone: index === 1,
              look: { drawnFace: index === 0 ? "clover" : "brook", photo: null },
              name,
            }))}
          />
          <WrittenFacts
            page={{
              goals: useSofaGoals(),
              needsAsking: true,
              offer: t("A new one in ten days, or the one on display by Friday. She pays nothing."),
              opening: says,
              person: DIANE,
              secrets: [{ cues: [], hides, limit }],
              starts: "annoyed",
              story: t("Her sofa came this morning with a ripped corner."),
              title,
              wants,
              worse: [],
            }}
          />
        </PersonFacts>
      </PersonColumns>
    </TeamChildPage>
  );
}

export function OwnSituation() {
  const t = useExtracted("teamDemo");

  return (
    <DemoHost fullScreen>
      <TaskFrame
        exitHref="#"
        footer={<TaskMainButton onClick={ignore}>{t("Start")}</TaskMainButton>}
        headerTitle={t("Practice")}
      >
        <h1 className="text-title text-balance">{t("What do you have coming up?")}</h1>
        <div className="flex flex-col gap-3">
          <Textarea
            className="min-h-36"
            readOnly
            value={t(
              "Tomorrow I have to tell Rafa he didn’t get the job. He can lead the Albany project instead.",
            )}
          />
          <QuietLine icon={<EyeOffIcon aria-hidden="true" />}>{t("Only you see it")}</QuietLine>
        </div>
      </TaskFrame>
    </DemoHost>
  );
}

export function ColleaguePlays() {
  return (
    <DemoHost fullScreen>
      <JoinColleague
        code=""
        company={ADDRESS}
        invite={{ by: NINA.name, part: useDiane(), person: DIANE, side: "play" }}
      />
    </DemoHost>
  );
}

export function ColleagueAnswers() {
  const t = useExtracted("teamDemo");

  return (
    <DemoHost fullScreen>
      <AnswererPart
        exitHref="#"
        footer={<TaskMainButton onClick={ignore}>{t("We’re done")}</TaskMainButton>}
        partner="Leo Martins"
        practice={{
          goals: useSofaGoals(),
          offer: t(
            "A new one takes ten days. The shop has the same one on display, and a driver free on Friday.",
          ),
          person: DIANE,
          story: t("Her sofa came this morning with a ripped corner."),
        }}
      />
    </DemoHost>
  );
}
