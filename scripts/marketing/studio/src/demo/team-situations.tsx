"use client";

import { AnswererPart, PartFacts } from "@/components/practice/colleague-parts";
import { OtherPerson, QuietLine } from "@/components/practice/practice-parts";
import { Fields } from "@/components/practice/situation-fields";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PageSubtitle } from "@zoonk/learn/_components/page";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { EyeOffIcon, PhoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DemoHost } from "./demo-host";
import { TeamChildPage } from "./team-frame";
import { useSofaGoals } from "./team-goals";
import { MAYA } from "./team-people";

const CUSTOMER = "Diane Foster";

const ignore = () => null;

/** A customer on one page: what happened, what she wants and what makes it worse. Every line can be changed. */
export function SituationPage() {
  const t = useExtracted("teamDemo");

  const fields = [
    { label: t("What happened"), words: t("Her sofa came this morning with a ripped corner.") },
    {
      label: t("What your people can offer"),
      words: t("A new one in ten days, or the one on display by Friday. She pays nothing."),
    },
    { label: t("What they want"), words: t("A sofa with nothing wrong with it, soon.") },
    {
      label: t("What makes it worse"),
      words: [
        t("“Unfortunately”"),
        t("A second sorry with nothing after it"),
        t("Being asked for the order number again"),
      ].join("\n"),
    },
  ];

  return (
    <TeamChildPage
      at="practice"
      back={t("Practice")}
      bar={
        <BottomBar>
          <BottomBarActions>
            <Button icon={<PhoneIcon aria-hidden="true" />} variant="outline">
              {t("Talk to {name}", { name: "Diane" })}
            </Button>
            <EnterButton>{t("Give it to…")}</EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      person={MAYA}
      title={t("The sofa arrived torn")}
    >
      <OtherPerson name={CUSTOMER} relation={t("{age}, in a hurry, not rude", { age: "58" })} />
      <Fields fields={fields.map((field) => ({ ...field, change: ignore }))} onEdit={ignore} />
    </TeamChildPage>
  );
}

/** Something real, coming up, that nobody else sees. */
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

/** Two people, one phone each: this one plays the customer, and reads her part before they start. */
export function ColleaguePlays() {
  const t = useExtracted("teamDemo");

  return (
    <DemoHost fullScreen>
      <TaskFrame
        exitHref="#"
        footer={<TaskMainButton onClick={ignore}>{t("Start")}</TaskMainButton>}
        headerTitle={t("With {name}", { name: "Nina" })}
      >
        <header>
          <h1 className="text-title text-balance">{t("You’re {name}", { name: "Diane" })}</h1>
          <PageSubtitle>{t("The sofa arrived torn")}</PageSubtitle>
        </header>
        <PartFacts
          hides={t(
            "She needs it by Saturday: her mother turns eighty and eleven people are coming.",
          )}
          limit={t("A sofa in her house by Friday night. After that she wants her money back.")}
          wants={t("A sofa with nothing wrong with it, soon.")}
        />
      </TaskFrame>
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
