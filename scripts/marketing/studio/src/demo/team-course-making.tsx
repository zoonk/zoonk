"use client";

import { BOX_CLASSES } from "@/components/app/box-link";
import { OpenPointsWords } from "@/components/courses/open-points-words";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowNumber,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Surface } from "@zoonk/learn/_components/surface";
import { CompanyBoxButton } from "@zoonk/learn/company/problem-box";
import { AttachedChips } from "@zoonk/learn/onboarding/entry/attached-chips";
import { ComposerBox } from "@zoonk/learn/onboarding/entry/goal-box";
import { useGoalFieldAction } from "@zoonk/learn/onboarding/entry/goal-field";
import { Paperclip } from "@zoonk/learn/onboarding/entry/paperclip";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import {
  CircleAlertIcon,
  EllipsisIcon,
  FolderIcon,
  MessagesSquareIcon,
  PlusIcon,
  SparklesIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { Row, TeamChildPage, toId } from "./team-frame";
import { MAYA } from "./team-people";

const ignore = () => null;

/** What a company can start a course from. */
export function CourseStart() {
  const t = useExtracted("teamDemo");
  const goal = useGoalFieldAction({ onSend: ignore });

  return (
    <TeamChildPage at="courses" back={t("Courses")} person={MAYA} title={t("New course")}>
      <ComposerBox
        classNames={BOX_CLASSES}
        defaultValue={t({
          description: "Ends the sentence “Our team needs …”.",
          message: "to handle refunds after 30 days the new way",
        })}
        example=""
        goal={goal}
        label={t("Our team needs")}
        material={
          <AttachedChips
            items={[
              {
                id: toId(1),
                kind: "file",
                readStatus: "readable",
                title: t({ description: "A file's name.", message: "Refund policy 2027.pdf" }),
              },
            ]}
            onRemove={ignore}
          />
        }
      >
        <Paperclip canAttach full={false} onAsk={ignore} onFiles={ignore} />
        <CompanyBoxButton busy={false}>{t("Continue")}</CompanyBoxButton>
      </ComposerBox>
      <PageSection>
        <PageSectionTitle>{t("Or start from")}</PageSectionTitle>
        <ListGroup>
          <Row icon={FolderIcon} opens>
            {t("Your documents")}
          </Row>
          <Row icon={SparklesIcon} opens>
            {t("Your own AI")}
          </Row>
          <Row icon={PlusIcon} opens>
            {t("A blank one")}
          </Row>
        </ListGroup>
      </PageSection>
    </TeamChildPage>
  );
}

/** Something only somebody at the company knows, with the answers to press. */
function OpenQuestion() {
  const t = useExtracted("teamDemo");
  const answers = [t("We do"), t("The customer"), t("Something else"), t("Ask a colleague")];

  return (
    <ListRow>
      <ListRowIcon className="mt-4 self-start">
        <CircleAlertIcon className="text-warning" />
      </ListRowIcon>
      <ListRowContent className="gap-3 py-3">
        <ListRowTitle className="text-base">{t("Who pays to send it back?")}</ListRowTitle>
        <span className="flex flex-wrap gap-2">
          {answers.map((answer) => (
            <Button className="min-h-control" key={answer} variant="outline">
              {answer}
            </Button>
          ))}
        </span>
      </ListRowContent>
    </ListRow>
  );
}

/** Two things its one file says that the course doesn't. */
const OPEN_POINTS = 2;

/** What's left before anybody gets it. */
function StillOpen() {
  return (
    <Surface className="px-4 sm:px-5">
      <ListGroup>
        <ListRowLink href="#">
          <ListRowIcon>
            <CircleAlertIcon className="text-warning" />
          </ListRowIcon>
          <ListRowContent className="py-3">
            <ListRowTitle className="text-base">
              <OpenPointsWords count={OPEN_POINTS} files={1} />
            </ListRowTitle>
          </ListRowContent>
        </ListRowLink>
        <OpenQuestion />
      </ListGroup>
    </Surface>
  );
}

/** Before anybody gets it: what the file says and the course leaves out, and what only they know. */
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
    <TeamChildPage
      actions={
        <Button
          aria-label={t("More")}
          edge="end"
          icon={<EllipsisIcon aria-hidden="true" />}
          size="icon-bar"
          variant="ghost"
        />
      }
      at="courses"
      back={t("Courses")}
      bar={
        <BottomBar>
          <BottomBarActions secondary={<Button variant="outline">{t("Ask for a change")}</Button>}>
            <EnterButton>{t("Give it to…")}</EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      person={MAYA}
      title={t("Refunds after 30 days")}
    >
      <StillOpen />
      <ListGroup as="ol">
        <li>
          <Row icon={MessagesSquareIcon} opens>
            {t("{name} wants her money back", { name: "Diane" })}
          </Row>
        </li>
        {lessons.map(({ name, time }, index) => (
          <li key={name}>
            <Row end={time} lead={<ListRowNumber>{index + 1}</ListRowNumber>} opens>
              {name}
            </Row>
          </li>
        ))}
      </ListGroup>
    </TeamChildPage>
  );
}
