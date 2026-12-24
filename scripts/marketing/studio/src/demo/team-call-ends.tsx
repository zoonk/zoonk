"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { LearnerBubble } from "@zoonk/ui/components/message";
import { cn } from "@zoonk/ui/lib/utils";
import { BookOpenIcon, EyeIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { DemoHost } from "./demo-host";
import { Mark, Row } from "./team-frame";
import { useHotelGoals, useSofaGoals } from "./team-goals";

function OtherSaid({ children }: { children: string }) {
  return <p className="text-reading max-w-[85%] self-start leading-relaxed">{children}</p>;
}

/** How it ended, the moment that turned it, and the way back into that moment. */
function CallEnd({
  children,
  goals,
  lead,
  lesson,
  met,
  note,
  situation,
  title,
  tryThis,
}: {
  /** What was said at the moment that turned it. */
  children: ReactNode;
  goals: readonly string[];
  lead: string;
  lesson: string;
  met: readonly boolean[];
  note: string;
  situation: string;
  title: string;
  tryThis: string;
}) {
  const t = useExtracted("teamDemo");

  return (
    <DemoHost fullScreen>
      <TaskFrame
        exitHref="#"
        footer={
          <>
            <Button className="flex-1" size="xl" variant="outline">
              {t("Done")}
            </Button>
            <EnterButton className="flex-1" size="xl">
              {t("Go back to it")}
            </EnterButton>
          </>
        }
        headerTitle={situation}
      >
        <header className="flex flex-col gap-5">
          <span className="flex flex-col gap-2">
            <h1 className="text-title text-balance">{title}</h1>
            <span className="text-muted-foreground flex items-center gap-2 text-sm">
              <EyeIcon aria-hidden="true" className="size-4 shrink-0" />
              {t("It counts. {name} can’t see how it went", { name: lead })}
            </span>
          </span>
          <ul className="flex flex-col gap-3">
            {goals.map((goal, index) => (
              <li className="flex items-center gap-3" key={goal}>
                <Mark done={met[index]} />
                <span className={cn(!met[index] && "text-muted-foreground")}>{goal}</span>
              </li>
            ))}
          </ul>
        </header>
        <section className="ring-border flex flex-col gap-4 rounded-2xl p-5 ring-1 ring-inset">
          <span className="text-sm font-semibold">{t("The moment")}</span>
          <div className="flex flex-col gap-3">{children}</div>
          <p className="text-muted-foreground text-sm">{note}</p>
        </section>
        <section className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{t("Try this")}</span>
          <p className="text-xl leading-7 font-semibold tracking-[-0.02em] text-balance">
            {tryThis}
          </p>
        </section>
        <ListGroup>
          <Row icon={BookOpenIcon} sub={t("The lesson about this")}>
            {lesson}
          </Row>
          <Row icon={RotateCcwIcon}>{t("Start again")}</Row>
        </ListGroup>
      </TaskFrame>
    </DemoHost>
  );
}

export function SofaCallEnd() {
  const t = useExtracted("teamDemo");

  return (
    <CallEnd
      goals={useSofaGoals()}
      lead="Leo"
      lesson={t("Say no and still help")}
      met={[false, true, false]}
      note={t("She was telling you there’s a date. Nobody asked which one.")}
      situation={t("The sofa arrived torn")}
      title={t("{name} hung up at {time}", { name: "Diane", time: "1:12" })}
      tryThis={t("When someone says no, ask what would work.")}
    >
      <OtherSaid>{t("Ten days. No. No, that doesn’t work.")}</OtherSaid>
      <LearnerBubble>{t("It’s the earliest we have.")}</LearnerBubble>
    </CallEnd>
  );
}

/** A deal that closed, and the price that fell without anybody asking. */
export function HotelCallEnd() {
  const t = useExtracted("teamDemo");

  return (
    <CallEnd
      goals={useHotelGoals()}
      lead="Sam"
      lesson={t("Say your price and wait")}
      met={[true, false, true]}
      note={t("She didn’t say no. Your price fell {amount} anyway.", { amount: "$3,000" })}
      situation={t("A hotel wants {share} off", { share: "20%" })}
      title={t("{name} signed, with {amount} off", { amount: "$7,000", name: "Helen" })}
      tryThis={t("After you say a number, wait.")}
    >
      <LearnerBubble>{t("I could do forty-four.")}</LearnerBubble>
      <OtherSaid>{t("Hmm.")}</OtherSaid>
      <LearnerBubble>{t("Okay. Forty-one, and we close today.")}</LearnerBubble>
    </CallEnd>
  );
}
