"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ConversationLive } from "@zoonk/learn/language/conversation/conversation-live";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { LearnerBubble } from "@zoonk/ui/components/message";
import { cn } from "@zoonk/ui/lib/utils";
import {
  BookOpenIcon,
  EyeIcon,
  LockIcon,
  PencilIcon,
  PhoneIcon,
  RotateCcwIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type ComponentProps, type ReactNode } from "react";
import { Face } from "./brand-frame";
import { DemoHost } from "./demo-host";
import { toStillCall } from "./still-call";
import { Chip, Head, MAYA, Mark, Row, TeamPage } from "./team-frame";

function useSofaGoals(): string[] {
  const t = useExtracted("teamDemo");
  return [t("Find out what she needs"), t("Say only what’s true"), t("Agree on a day")];
}

function useHotelGoals(): string[] {
  const t = useExtracted("teamDemo");

  return [
    t("Ask why {share}", { share: "20%" }),
    t("Get something for every step down"),
    t("Agree on a next step"),
  ];
}

function PracticeCall({
  call,
  character,
  goals,
  minutes,
  title,
}: {
  call: ComponentProps<typeof ConversationLive>["call"];
  character: { name: string; role: string };
  goals: readonly string[];
  minutes: LanguageConversationView["minutes"];
  title: string;
}) {
  const conversation: LanguageConversationView = {
    challenge: null,
    character: { ...character, place: "" },
    exam: null,
    examTask: null,
    goalId: null,
    hints: [],
    id: "00000000-0000-4000-8000-0000000004b1",
    kind: "practice",
    level: "B1",
    locked: false,
    minutes,
    objectives: goals.map((label) => ({ description: "", label, met: false })),
    openingLine: "",
    result: null,
    runningMockId: null,
    situation: "",
    status: "ready",
    targetLanguage: useAppLocale(),
    title,
    unit: null,
  };

  return (
    <DemoHost fullScreen>
      <ConversationLive
        call={call}
        conversation={conversation}
        grading={false}
        onEnd={() => null}
      />
    </DemoHost>
  );
}

/** A customer who wants something and hasn't said it yet. */
export function SofaCall() {
  const t = useExtracted("teamDemo");
  const goals = useSofaGoals();

  const turns = [
    { speaker: "character" as const, text: t("Ten days. No. No, that doesn’t work.") },
    { speaker: "learner" as const, text: t("When do you need it by?") },
    {
      speaker: "character" as const,
      text: t("Saturday. My mother turns eighty and eleven people are coming to my house."),
    },
    {
      speaker: "learner" as const,
      text: t(
        "Then ten days is no use to you. The same sofa is on display in our shop. It could be with you on Friday.",
      ),
    },
    { speaker: "character" as const, text: t("On display? So people have been sitting on it?") },
  ];

  return (
    <PracticeCall
      call={toStillCall({
        characterSpeaking: true,
        elapsedSeconds: 96,
        metLabels: goals.slice(0, 1),
        turns,
      })}
      character={{ name: "Diane", role: t("Her sofa arrived torn") }}
      goals={goals}
      minutes={4}
      title={t("The sofa arrived torn")}
    />
  );
}

export function HotelCall() {
  const t = useExtracted("teamDemo");
  const goals = useHotelGoals();

  const turns = [
    {
      speaker: "character" as const,
      text: t("It’s simple. Twenty percent, or I go with the other shop."),
    },
    { speaker: "learner" as const, text: t("What would going with them look like?") },
    {
      speaker: "character" as const,
      text: t("Well. They can’t deliver before April, and we open on March 1."),
    },
    {
      speaker: "learner" as const,
      text: t("We can have all forty in the rooms by February 20. I could do forty-four."),
    },
    { speaker: "character" as const, text: t("Hmm.") },
  ];

  return (
    <PracticeCall
      call={toStillCall({
        characterSpeaking: true,
        elapsedSeconds: 142,
        metLabels: goals.slice(0, 1),
        turns,
      })}
      character={{ name: "Helen", role: t("Buys for the Alder Hotel") }}
      goals={goals}
      minutes={5}
      title={t("A hotel wants {share} off", { share: "20%" })}
    />
  );
}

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

/** A customer on one page: what she wants, what she hides, when she leaves. */
export function SituationPage() {
  const t = useExtracted("teamDemo");

  const parts = [
    { name: t("She wants"), words: t("A sofa in her house before Saturday.") },
    {
      name: t("She won’t say, unless you ask"),
      words: t("Her mother turns eighty. She has already picked another sofa from another shop."),
    },
    { name: t("Her limit"), words: t("Friday evening. After that she wants her money back.") },
    {
      name: t("What makes it worse"),
      words: t(
        "“Unfortunately”. A second sorry with nothing after it. Being asked for the order number again.",
      ),
    },
    {
      name: t("You can offer"),
      words: t("A new one in ten days, or the one on display by Friday. She pays nothing."),
    },
  ];

  return (
    <TeamPage
      action={
        <>
          <Button size="lg" variant="outline">
            <PhoneIcon aria-hidden="true" data-icon="inline-start" />
            {t("Call her")}
          </Button>
          <EnterButton className="w-full">{t("Give it to Support")}</EnterButton>
        </>
      }
      current="practice"
      person={MAYA}
    >
      <Head back={t("Practice")}>{t("The sofa arrived torn")}</Head>
      <div className="flex flex-col gap-6">
        <span className="flex items-center gap-4">
          <Face className="size-14 text-lg" name="Diane Foster" />
          <span className="flex flex-col">
            <span className="text-lg font-semibold tracking-[-0.02em]">Diane Foster</span>
            <span className="text-muted-foreground text-sm">
              {t("{age}, in a hurry, not rude", { age: "58" })}
            </span>
          </span>
        </span>
        <dl className="flex flex-col">
          {parts.map(({ name, words }) => (
            <div className="border-border flex items-start gap-6 border-t py-4" key={name}>
              <div className="flex flex-1 flex-col gap-1">
                <dt className="text-muted-foreground text-sm">{name}</dt>
                <dd className="leading-7">{words}</dd>
              </div>
              <PencilIcon aria-hidden="true" className="text-muted-foreground mt-1 size-4" />
            </div>
          ))}
        </dl>
      </div>
    </TeamPage>
  );
}

/** Something real, coming up, that nobody else sees. */
export function OwnSituation() {
  const t = useExtracted("teamDemo");

  return (
    <DemoHost fullScreen>
      <TaskFrame
        exitHref="#"
        footer={
          <EnterButton className="flex-1" size="xl">
            {t("Start")}
          </EnterButton>
        }
        headerTitle={t("Practice")}
      >
        <header className="flex flex-col gap-3">
          <Eyebrow>
            {t({ description: "Over a practice a person made for themselves.", message: "Yours" })}
          </Eyebrow>
          <h1 className="text-title text-balance">
            {t("Tell {name} he didn’t get the job", { name: "Rafa" })}
          </h1>
        </header>
        <span className="flex items-center gap-3.5">
          <Face className="size-12 text-base" name="Rafa" />
          <span className="flex flex-col">
            <span className="font-medium">Rafa</span>
            <span className="text-muted-foreground text-sm">{t("Two years on your team")}</span>
          </span>
        </span>
        <PageSection className="gap-2.5">
          <PageSectionTitle>{t("How do you think he’ll take it?")}</PageSectionTitle>
          <span className="flex flex-wrap gap-2">
            <Chip>{t({ description: "How a man may take bad news.", message: "Quiet" })}</Chip>
            <Chip on>{t({ description: "How a man may take bad news.", message: "Hurt" })}</Chip>
            <Chip>{t({ description: "How a man may take bad news.", message: "Angry" })}</Chip>
            <Chip>{t("He expects it")}</Chip>
          </span>
        </PageSection>
        <PageSection className="gap-2.5">
          <PageSectionTitle>{t("What can you offer?")}</PageSectionTitle>
          <span className="border-input min-h-24 rounded-xl border p-3.5 text-base">
            {t("Lead the Albany project. We talk about the role again in June.")}
          </span>
        </PageSection>
        <span className="text-muted-foreground flex items-center gap-2 text-sm">
          <LockIcon aria-hidden="true" className="size-4 shrink-0" />
          {t("Only you see this")}
        </span>
      </TaskFrame>
    </DemoHost>
  );
}

/** Two people, one phone each: this one plays the customer and has her secrets. */
export function ColleaguePlays() {
  const t = useExtracted("teamDemo");

  const cues = [
    { what: t("Second call today"), when: t("You start annoyed") },
    { what: t("Saturday, your mother turns eighty"), when: t("If she asks when you need it") },
    { what: t("“That doesn’t help me”"), when: t("If she only says sorry") },
    {
      what: t("Ask if people sat on it, then say yes"),
      when: t("If she offers the one on display"),
    },
    { what: t("Hang up"), when: t("If she promises next week") },
  ];

  return (
    <DemoHost fullScreen>
      <TaskFrame
        exitHref="#"
        footer={
          <EnterButton className="flex-1" size="xl">
            {t("Hang up")}
          </EnterButton>
        }
        headerTitle={t("You’re {name}", { name: "Diane" })}
      >
        <header className="flex flex-col gap-3">
          <Eyebrow>{t("Don’t show {name}", { name: "Nina" })}</Eyebrow>
          <h1 className="text-title text-balance">{t("You want a sofa by Saturday")}</h1>
        </header>
        <ListGroup>
          {cues.map(({ what, when }) => (
            <Row key={when} sub={what} tail={null}>
              {when}
            </Row>
          ))}
        </ListGroup>
      </TaskFrame>
    </DemoHost>
  );
}

export function ColleagueAnswers() {
  const t = useExtracted("teamDemo");

  return (
    <DemoHost fullScreen>
      <TaskFrame
        exitHref="#"
        footer={
          <EnterButton className="flex-1" size="xl">
            {t("We’re done")}
          </EnterButton>
        }
        headerTitle={t("With {name}", { name: "Leo" })}
      >
        <header className="flex flex-col gap-3">
          <Eyebrow>{t("{name} is {customer}", { customer: "Diane", name: "Leo" })}</Eyebrow>
          <h1 className="text-title text-balance">{t("The sofa arrived torn")}</h1>
        </header>
        <p>
          {t(
            "A new one takes ten days. The shop has the same one on display, and a driver free on Friday.",
          )}
        </p>
        <PageSection>
          <PageSectionTitle>{t("Tick these together")}</PageSectionTitle>
          <ListGroup>
            {useSofaGoals().map((goal, index) => (
              <Row key={goal} lead={<Mark done={index === 0} />} tail={null}>
                {goal}
              </Row>
            ))}
          </ListGroup>
        </PageSection>
      </TaskFrame>
    </DemoHost>
  );
}
