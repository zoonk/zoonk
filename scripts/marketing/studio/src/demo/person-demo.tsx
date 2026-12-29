"use client";

import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { SeenGroup, SeenRow } from "@zoonk/learner-web/people/own/seen-row";
import { useSeenNames } from "@zoonk/learner-web/people/own/use-seen-names";
import { useBeltName } from "@zoonk/learner-web/people/person-belt";
import { PersonHeader } from "@zoonk/learner-web/people/person-header";
import { PersonHeadline } from "@zoonk/learner-web/people/person-headline";
import { PersonTabContent } from "@zoonk/learner-web/people/person-tab-content";
import { PERSON_TABS, type PersonTab } from "@zoonk/learner-web/people/person-tab-list";
import { SkillTopics, TestFacts, useSkillLine } from "@zoonk/learner-web/people/skill-proof";
import { usePersonTabNames } from "@zoonk/learner-web/people/use-person-tab-names";
import { useSkillDetail, useSkillName } from "@zoonk/learner-web/people/use-skill-words";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { Switch } from "@zoonk/ui/components/switch";
import { cn } from "@zoonk/ui/lib/utils";
import { PersonPhoto } from "@zoonk/ui/patterns/person-page/person-photo";
import { ScanCode } from "@zoonk/ui/patterns/person-page/scan-code";
import { SITE_URL } from "@zoonk/utils/url";
import { useExtracted } from "next-intl";
import encodeQR from "qr";
import { type ReactNode } from "react";
import { JobPosting } from "./job-posting";
import { SHOP, useExamplePerson, useExampleSkill } from "./person-story";

type Props = { name: string };

function PersonScreen({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <DemoLearnProvider>
      <div className="bg-background text-foreground flex min-h-dvh flex-col" data-slot="demo">
        <div data-slot="demo-content">
          {/* The picture ends with what's in here, so the room under the last line is in here too. */}
          <div className={cn("flex flex-col gap-6 px-4 pt-4 pb-5", className)}>{children}</div>
        </div>
      </div>
    </DemoLearnProvider>
  );
}

function Tabs({ current }: { current: PersonTab }) {
  const names = usePersonTabNames();

  return (
    <PageTabs label={names[current]}>
      {PERSON_TABS.map((tab) => (
        <PageTab current={tab === current} href="#" key={tab}>
          {names[tab]}
        </PageTab>
      ))}
    </PageTabs>
  );
}

/** The page as it opens for anyone. */
export function PersonPage({ name }: Props) {
  const person = useExamplePerson(name);

  return (
    <PersonScreen>
      <PersonHeader person={person} />
      <Tabs current="experience" />
      <PersonTabContent person={person} tab="experience" />
    </PersonScreen>
  );
}

/** One of its tabs, from the tabs down. */
function PersonTabScreen({ name, tab }: Props & { tab: PersonTab }) {
  const person = useExamplePerson(name);

  return (
    <PersonScreen>
      <Tabs current={tab} />
      <PersonTabContent person={person} tab={tab} />
    </PersonScreen>
  );
}

export function PersonInterests({ name }: Props) {
  return <PersonTabScreen name={name} tab="interests" />;
}

export function PersonProjects({ name }: Props) {
  return <PersonTabScreen name={name} tab="projects" />;
}

export function PersonSkills({ name }: Props) {
  return <PersonTabScreen name={name} tab="skills" />;
}

/** What opens behind a skill's check. */
export function PersonSkill({ name }: Props) {
  const skill = useExampleSkill(useExamplePerson(name));
  const getLine = useSkillLine();

  return (
    <PersonScreen>
      <div className="flex flex-col gap-1 pt-1">
        <h1 className="text-title flex items-center gap-2">
          {skill.name}
          <DoneMark className="size-6" />
        </h1>
        <p className="text-muted-foreground text-sm">{getLine(skill)}</p>
      </div>
      {skill.test?.questions && <TestFacts questions={skill.test.questions} />}
      <SkillTopics topics={skill.topics} />
    </PersonScreen>
  );
}

const HIDDEN: ReadonlySet<string> = new Set(["language", "manager"]);

function SwitchRow({ detail, id, title }: { detail?: string; id: string; title: string }) {
  const isOn = !HIDDEN.has(id);

  return (
    <SeenRow detail={detail} isOn={isOn} title={title}>
      <Switch aria-label={title} defaultChecked={isOn} />
    </SeenRow>
  );
}

/** Everything on their page with its switch, before it goes public. */
export function PersonSwitches({ name }: Props) {
  const { belt, experience, projects, skills } = useExamplePerson(name);
  const seen = useSeenNames();
  const getBelt = useBeltName();
  const names = usePersonTabNames();
  const getDetail = useSkillDetail();
  const getName = useSkillName();

  return (
    <PersonScreen className="gap-7">
      <SeenGroup title={seen.find}>
        <SwitchRow id="search" title={seen.search} />
      </SeenGroup>
      <SeenGroup title={seen.top}>
        {belt && <SwitchRow detail={getBelt(belt)} id="belt" title={seen.belt} />}
      </SeenGroup>
      <SeenGroup title={names.experience}>
        {experience.flatMap((place) =>
          place.roles.map(({ id, title }) => (
            <SwitchRow detail={place.name} id={id} key={id} title={title} />
          )),
        )}
      </SeenGroup>
      <SeenGroup title={names.projects}>
        {projects.map(({ id, title }) => (
          <SwitchRow id={id} key={id} title={title} />
        ))}
      </SeenGroup>
      <SeenGroup title={names.skills}>
        {skills.map((skill) => (
          <SwitchRow
            detail={getDetail(skill)}
            id={skill.id}
            key={skill.id}
            title={getName(skill)}
          />
        ))}
      </SeenGroup>
    </PersonScreen>
  );
}

/** The job they went for, as somebody who learned half of what it asks for sees it. */
export function PersonJob() {
  const t = useExtracted("personDemo");

  return (
    <PersonScreen className="gap-8">
      <JobPosting
        asks={[
          {
            isKnown: true,
            lessons: 0,
            text: t({
              description: "Something a grocery company asks a data analyst to be able to do.",
              message: "Get answers from a database",
            }),
          },
          {
            isKnown: true,
            lessons: 0,
            text: t({
              description: "Something a grocery company asks a data analyst to be able to do.",
              message: "Draw a chart anyone can read",
            }),
          },
          {
            lessons: 3,
            text: t({
              description: "Something a grocery company asks a data analyst to be able to do.",
              message: "Compare stores fairly",
            }),
          },
          {
            lessons: 2,
            text: t({
              description: "Something a grocery company asks a data analyst to be able to do.",
              message: "Predict next week’s sales",
            }),
          },
        ]}
        does={[
          t({
            description: "What somebody would do in a data analyst's job at a grocery company.",
            message: "Find out why a product stops selling",
          }),
          t({
            description: "What somebody would do in a data analyst's job at a grocery company.",
            message: "Show store managers what to order",
          }),
        ]}
        employment="fullTime"
        mark={
          <CompanyMark className="size-11" color={SHOP.color} logo={SHOP.logo} name={SHOP.name} />
        }
        pay={null}
        title={t({ description: "A job somebody has.", message: "Data analyst" })}
        workMode="hybrid"
      />
    </PersonScreen>
  );
}

/** A phone held up to the picture opens the page it's on, never a stranger's. */
const CODE = encodeQR(`${SITE_URL}/features/personal-page`, "raw", { border: 1, ecc: "medium" })
  .slice(1, -1)
  .map((row) =>
    row
      .slice(1, -1)
      .map((isDark) => (isDark ? "1" : "0"))
      .join(""),
  );

/** What they hold up to somebody's phone. */
export function PersonCode({ name }: Props) {
  const { addresses, now } = useExamplePerson(name);
  const { label } = addresses.page;

  return (
    <PersonScreen className="gap-4">
      <div className="flex flex-col gap-0.5 pt-1">
        <h1 className="text-title">{name}</h1>
        {now && (
          <p className="text-muted-foreground text-sm">
            <PersonHeadline hasLink={false} now={now} />
          </p>
        )}
      </div>
      <ScanCode className="aspect-square w-full rounded-2xl" label={label} rows={CODE}>
        <PersonPhoto
          className="size-[17%] bg-[#f1f1f0] text-[#55555a] after:border-black/10"
          name={name}
          photo={null}
        />
      </ScanCode>
      <p className="text-center text-base font-semibold tracking-tight">{label}</p>
    </PersonScreen>
  );
}
