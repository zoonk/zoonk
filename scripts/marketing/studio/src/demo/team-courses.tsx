"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { LearnerBubble } from "@zoonk/ui/components/message";
import {
  BanknoteIcon,
  BookOpenIcon,
  CheckIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  FileTextIcon,
  FingerprintIcon,
  LinkIcon,
  LockIcon,
  MicIcon,
  PhoneIcon,
  PlusIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import {
  Chip,
  CourseTile,
  FINCH_HOME,
  Head,
  MAYA,
  NINA,
  Row,
  SayBox,
  SearchField,
  TeamPage,
  TeamScreen,
} from "./team-frame";

/** Our courses, as a company sees them. */
export function ZoonkCourses() {
  const t = useExtracted("teamDemo");

  const shelves = [
    {
      courses: [
        { art: "flag:en", name: t("English for work") },
        { art: "flag:es", name: t("Spanish for work") },
        { art: "creative-writing", name: t("Emails people answer") },
        { art: "graphic-design", name: t("Slides worth looking at") },
      ],
      name: t("Speak and write"),
    },
    {
      courses: [
        { art: "laptop-chart", name: t("Excel for everyday work") },
        { art: "economics", name: t("Read a profit and loss report") },
      ],
      name: t("Numbers and tools"),
    },
  ];

  return (
    <TeamPage current="courses" person={MAYA}>
      <Head back={t("Courses")}>{t("Zoonk’s courses")}</Head>
      <SearchField>{t("Any subject…")}</SearchField>
      {shelves.map(({ courses, name }) => (
        <PageSection className="gap-4" key={name}>
          <PageSectionTitle>{name}</PageSectionTitle>
          <div className="grid grid-cols-2 gap-3">
            {courses.map((course) => (
              <CourseTile key={course.name} {...course} />
            ))}
          </div>
        </PageSection>
      ))}
    </TeamPage>
  );
}

/** A person's own space, with nobody's logo on it. */
export function OwnCourses() {
  const t = useExtracted("teamDemo");

  const courses = [
    { art: "economics", name: t("Read a profit and loss report") },
    { art: "laptop-chart", name: t("Excel for everyday work") },
    { art: "management", name: t("Run a meeting people like") },
    { art: "flag:en", name: t("English for work") },
    { art: "law", name: t("Contracts in plain words") },
    { art: "photography", name: t("Photos that sell") },
  ];

  return (
    <TeamPage current="courses" own person={NINA}>
      <Head>{t("Courses")}</Head>
      <SayBox example={t("read a profit and loss report…")} label={t("I want to")} />
      <div className="grid grid-cols-2 gap-3">
        {courses.map((course) => (
          <CourseTile key={course.name} {...course} />
        ))}
      </div>
    </TeamPage>
  );
}

/** What the company gave one person, and what anyone there can take. */
export function GivenCourses() {
  const t = useExtracted("teamDemo");

  return (
    <TeamPage current="courses" person={NINA}>
      <Head>{t("Courses")}</Head>
      <SearchField>{t("How do we…")}</SearchField>
      <PageSection>
        <PageSectionTitle>{t("Given to you")}</PageSectionTitle>
        <ListGroup>
          <Row end={t("Fri")} icon={BookOpenIcon} sub={t("4 lessons, 17 min")}>
            {t("Refunds after 30 days")}
          </Row>
          <Row end={t("Jan 15")} icon={ShieldCheckIcon} sub={t("55 min, in parts")}>
            {t("Harassment at work")}
          </Row>
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("For anyone here")}</PageSectionTitle>
        <ListGroup>
          <Row end={t("5 lessons")} icon={CheckIcon}>
            {t("How we answer customers")}
          </Row>
          <Row end={t("6 lessons")} icon={BookOpenIcon}>
            {t("Our woods and fabrics")}
          </Row>
          <Row end={t("3 lessons")} icon={BookOpenIcon}>
            {t("Load a van so nothing moves")}
          </Row>
        </ListGroup>
      </PageSection>
      <ListGroup>
        <Row
          end={<LockIcon aria-hidden="true" className="size-3.5" />}
          face={NINA.name}
          sub={t("Learn anything you want")}
        >
          {t("Your own Zoonk")}
        </Row>
      </ListGroup>
    </TeamPage>
  );
}

/** What a company can start a course from. */
export function CourseStart() {
  const t = useExtracted("teamDemo");

  return (
    <TeamPage current="courses" person={MAYA}>
      <Head back={t("Courses")}>{t("New course")}</Head>
      <SayBox
        file={t({ description: "A file's name.", message: "Refund policy 2027.pdf" })}
        go={t("Make it")}
        label={t("Our team needs to")}
        typed={t({
          description: "Ends the sentence “Our team needs to …”.",
          message: "handle refunds after 30 days the new way",
        })}
      />
      <PageSection>
        <PageSectionTitle>{t("Or start from")}</PageSectionTitle>
        <ListGroup>
          <Row icon={MicIcon}>{t("Someone who knows it")}</Row>
          <Row icon={SparklesIcon}>{t("Your own AI")}</Row>
          <Row icon={LinkIcon}>{t("A page or a folder")}</Row>
          <Row icon={PlusIcon}>{t("A blank one")}</Row>
        </ListGroup>
      </PageSection>
    </TeamPage>
  );
}

/** Something needs a person: a shape as well as a color. */
function NeedsYou() {
  return (
    <CircleAlertIcon
      aria-hidden="true"
      className="text-warning mt-1 size-4 shrink-0"
      strokeWidth={2.5}
    />
  );
}

/** Before anybody gets it: what the file says and the course leaves out. */
export function CourseDraft() {
  const t = useExtracted("teamDemo");

  const lessons = [
    { name: t("The day decides"), time: t("{count} min", { count: "4" }) },
    {
      name: t("Damaged, changed their mind, or never came"),
      time: t("{count} min", { count: "5" }),
    },
    { name: t("Say no and still help"), time: t("{count} min", { count: "5" }) },
    { name: t("Write it on the order"), time: t("{count} min", { count: "3" }) },
  ];

  return (
    <TeamPage
      action={
        <>
          <Button size="lg" variant="outline">
            {t("Change it")}
          </Button>
          <EnterButton className="w-full">{t("See what’s missing")}</EnterButton>
        </>
      }
      current="courses"
      person={MAYA}
    >
      <Head back={t("Courses")}>{t("Refunds after 30 days")}</Head>
      <section className="ring-border flex flex-col rounded-2xl ring-1 ring-inset">
        <div className="flex gap-3 p-5">
          <NeedsYou />
          <span className="flex-1 font-semibold">
            {t("2 things in your file aren’t in the course")}
          </span>
          <ChevronRightIcon aria-hidden="true" className="text-muted-foreground mt-1 size-4" />
        </div>
        <div className="border-border mx-5 flex flex-col gap-3 border-t py-5">
          <span className="flex gap-3">
            <NeedsYou />
            <span className="font-semibold">
              {t("Who pays to send it back? Your file doesn’t say")}
            </span>
          </span>
          <span className="flex flex-wrap gap-2">
            <Chip>{t("We do")}</Chip>
            <Chip>{t("The customer")}</Chip>
            <Chip>{t("Ask {name}", { name: "Leo" })}</Chip>
          </span>
        </div>
      </section>
      <ListGroup as="ol">
        {lessons.map(({ name, time }, index) => (
          <Row
            current={index === 0}
            end={time}
            key={name}
            lead={
              <span className="text-muted-foreground w-4 self-center font-mono text-xs">
                {index + 1}
              </span>
            }
          >
            {name}
          </Row>
        ))}
        <Row
          end={t("{count} min", { count: "4" })}
          lead={
            <PhoneIcon
              aria-hidden="true"
              className="text-muted-foreground size-4 shrink-0 self-center"
            />
          }
        >
          {t("{name} wants her money back", { name: "Diane" })}
        </Row>
      </ListGroup>
    </TeamPage>
  );
}

/** What an AI proposed, read once and approved by a person. */
export function ApproveCourse() {
  const t = useExtracted("teamDemo");

  const read = [
    { name: t("The day decides"), size: t("{count} screens", { count: "7" }) },
    {
      name: t("Damaged, changed their mind, or never came"),
      size: t("{count} screens", { count: "9" }),
    },
    { name: t("Say no and still help"), size: t("{count} screens", { count: "8" }) },
    { name: t("Write it on the order"), size: t("{count} screens", { count: "6" }) },
    {
      name: t("{name} wants her money back", { name: "Diane" }),
      size: t({ description: "Beside a course's part: it's a phone call.", message: "a call" }),
    },
  ];

  return (
    <TeamPage
      action={
        <>
          <Button size="lg" variant="outline">
            {t({ description: "Turns down a course an AI wrote.", message: "No" })}
          </Button>
          <Button className="w-full" size="lg">
            <FingerprintIcon aria-hidden="true" data-icon="inline-start" />
            {t("Approve")}
          </Button>
        </>
      }
      current="courses"
      person={MAYA}
    >
      <Head back={t("Courses")}>{t("Your AI made this")}</Head>
      <PageSection>
        <PageSectionTitle>{t("You read it all")}</PageSectionTitle>
        <ListGroup>
          {read.map(({ name, size }) => (
            <Row
              end={size}
              key={name}
              lead={
                <span className="flex w-5 items-center">
                  <DoneMark />
                </span>
              }
            >
              {name}
            </Row>
          ))}
          <Row
            end={t("you left it out")}
            lead={
              <span className="flex w-5 items-center">
                <FileTextIcon aria-hidden="true" className="text-muted-foreground size-4" />
              </span>
            }
          >
            {t("Gifts can be changed without the card")}
          </Row>
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>
          {t({ description: "Over who gets a course.", message: "For" })}
        </PageSectionTitle>
        <ListGroup>
          <Row end={t("{count} people, by Fri", { count: "12" })} icon={UsersIcon} tail={null}>
            {t({ description: "A team that answers customers.", message: "Support" })}
          </Row>
          <Row
            end={t("about {price}", { price: "$2.50" })}
            icon={BanknoteIcon}
            sub={t("12 practice calls. Writing it cost nothing")}
            tail={null}
          >
            {t("AI")}
          </Row>
        </ListGroup>
      </PageSection>
    </TeamPage>
  );
}

/** The company's own assistant, whichever it is. It proposes, and a person says yes. */
export function OwnAi() {
  const t = useExtracted("teamDemo");

  return (
    <TeamScreen>
      <main className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden px-4 pt-6">
        <LearnerBubble className="max-w-[88%]!">
          {t(
            "Our return policy changed (it’s in Drive). Make a short course for Support with a practice call at the end, and give it to them by Friday.",
          )}
        </LearnerBubble>
        <p className="text-reading leading-relaxed">
          {t(
            "I read the new policy and your notes from Monday’s meeting. The course has four short lessons and one call with a customer who wants her money back on day 41.",
          )}
        </p>
        <div className="ring-border flex flex-col gap-3 rounded-2xl p-5 ring-1 ring-inset">
          <span className="flex items-center gap-3">
            <CompanyMark className="size-7" {...FINCH_HOME} />
            <span className="text-sm font-semibold">{t("Refunds after 30 days")}</span>
          </span>
          <ListGroup>
            <Row end="4" icon={BookOpenIcon} tail={null}>
              {t("Lessons")}
            </Row>
            <Row end="1" icon={PhoneIcon} tail={null}>
              {t("Practice call")}
            </Row>
            <Row end={t("{count} people, by Fri", { count: "12" })} icon={UsersIcon} tail={null}>
              {t({ description: "A team that answers customers.", message: "Support" })}
            </Row>
          </ListGroup>
          <Button className="mt-1 w-full" size="lg">
            {t("Read and approve in {name}", { name: "Zoonk" })}
          </Button>
        </div>
        <p className="text-muted-foreground text-sm">{t("Nobody gets it until you approve it.")}</p>
      </main>
    </TeamScreen>
  );
}
