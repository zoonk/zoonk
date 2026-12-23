"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BookOpenIcon, CheckIcon, LockIcon, ShieldCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { MAYA, NINA, PageHead, Row, TeamPage } from "./team-frame";
import { CourseTile, SayBox, SearchField } from "./team-parts";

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
      <PageHead back={t("Courses")}>{t("Zoonk’s courses")}</PageHead>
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
      <PageHead>{t("Courses")}</PageHead>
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
      <PageHead>{t("Courses")}</PageHead>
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
