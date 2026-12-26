"use client";

import { AnswererPart } from "@/components/practice/colleague-parts";
import { GiveSituation } from "@/components/practice/give-situation";
import { JoinColleague } from "@/components/practice/join-screens";
import { QuietLine } from "@/components/practice/practice-parts";
import { SituationEditor } from "@/components/practice/situation-editor";
import { TryButton } from "@/components/practice/try-button";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Textarea } from "@zoonk/ui/components/textarea";
import { EyeOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DemoHost } from "./demo-host";
import { ADDRESS, TODAY, toId } from "./team-day";
import { TeamChildPage } from "./team-frame";
import { useSofaGoals } from "./team-goals";
import { useBillCurrency } from "./team-local";
import { MAYA, NINA } from "./team-people";

const CUSTOMER = "Diane Foster";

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
  const today = new Date(TODAY);

  return (
    <TeamChildPage
      at="practice"
      back={t("Practice")}
      bar={
        <BottomBar>
          <BottomBarActions>
            <TryButton byPhone company={ADDRESS} person={CUSTOMER} situationId={toId(1)} />
            <GiveSituation
              company={ADDRESS}
              isMain
              situation={{ id: toId(1), title }}
              today={today}
            />
          </BottomBarActions>
        </BottomBar>
      }
      person={MAYA}
      title={title}
    >
      <SituationEditor
        company={ADDRESS}
        situation={{
          channels: ["phone", "chat"],
          costs: { callsOn: true, chatsOn: true, currency: useBillCurrency() },
          id: toId(1),
          inUse: null,
          isOpen: true,
          isTested: true,
          language: "en",
          page: {
            goals: useSofaGoals(),
            needsAsking: true,
            offer: t("A new one in ten days, or the one on display by Friday. She pays nothing."),
            opening: t("Ten days. No. No, that doesn’t work."),
            person: {
              about: t("in a hurry, not rude"),
              age: 58,
              gender: "woman",
              name: CUSTOMER,
              relation: "",
            },
            secrets: [{ cues: [], hides, limit }],
            starts: "annoyed",
            story: t("Her sofa came this morning with a ripped corner."),
            title,
            wants,
            worse: [
              t("“Unfortunately”"),
              t("A second sorry with nothing after it"),
              t("Being asked for the order number again"),
            ],
          },
          test: null,
          today,
        }}
      />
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
  const t = useExtracted("teamDemo");

  return (
    <DemoHost fullScreen>
      <JoinColleague
        code=""
        company={ADDRESS}
        invite={{
          by: NINA.name,
          part: useDiane(),
          person: CUSTOMER,
          side: "play",
          title: t("The sofa arrived torn"),
        }}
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
          person: { name: CUSTOMER },
          story: t("Her sofa came this morning with a ripped corner."),
          title: t("The sofa arrived torn"),
        }}
      />
    </DemoHost>
  );
}
