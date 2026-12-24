"use client";

import { GivenIcon } from "@/components/given/given-icon";
import { useLanguageName } from "@/components/given/given-title";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { Button } from "@zoonk/ui/components/button";
import { DrawerContent, DrawerFooter } from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { CalendarDaysIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type GiveChoices } from "./give-actions";
import { type NamedThing } from "./giving";

type OnPick = { onPick: (what: NamedThing) => void };
type Path = GiveChoices["things"]["paths"][number];
type Other = "language" | "meeting" | "task";

const MAX_WORDS = 300;

function Row({
  children,
  isRequired = false,
  kind,
  onClick,
}: {
  children: React.ReactNode;
  isRequired?: boolean;
  kind: React.ComponentProps<typeof GivenIcon>["kind"];
  onClick: () => void;
}) {
  return (
    <ListRowButton onClick={onClick}>
      <ListRowIcon>
        <GivenIcon isRequired={isRequired} kind={kind} />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{children}</ListRowTitle>
      </ListRowContent>
    </ListRowButton>
  );
}

/** Something to do or somebody to meet, in a few words of their own. */
function GiveWords({ kind, onPick }: OnPick & { kind: "meeting" | "task" }) {
  const t = useExtracted();
  const id = useId();
  const [words, setWords] = useState("");

  const label =
    kind === "task"
      ? t({ description: "A field: something to do at work.", message: "What to do" })
      : t({ description: "A field: somebody to meet at work.", message: "Who to meet" });

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        const said = words.trim();

        if (said) {
          onPick({ thing: { kind, words: said }, title: said });
        }
      }}
    >
      <DrawerContent className="flex flex-col gap-2">
        <label className="text-sm font-medium" htmlFor={id}>
          {label}
        </label>
        <Input
          autoFocus
          id={id}
          maxLength={MAX_WORDS}
          onChange={(event) => setWords(event.target.value)}
          placeholder={
            kind === "task"
              ? t({ description: "An example in a field.", message: "Get your headset from Ruth" })
              : t({ description: "An example in a field.", message: "Coffee with Nina" })
          }
          value={words}
        />
      </DrawerContent>
      <DrawerFooter>
        <Button className="w-full" disabled={!words.trim()} size="lg" type="submit">
          {t("Continue")}
        </Button>
      </DrawerFooter>
    </form>
  );
}

function GiveLanguage({ onPick }: OnPick) {
  const nameOf = useLanguageName();

  return (
    <DrawerContent>
      <ListGroup>
        {SUPPORTED_LOCALES.map((language) => (
          <Row
            key={language}
            kind="language"
            onClick={() =>
              onPick({ thing: { kind: "language", language }, title: nameOf(language) })
            }
          >
            {nameOf(language)}
          </Row>
        ))}
      </ListGroup>
    </DrawerContent>
  );
}

/** Everything that can be given: what the company has ready, then a language, a task or a meeting. */
export function GiveWhat({
  onMonth,
  onPick,
  things,
}: OnPick & {
  /** For one person or one team, who can start a first month. */
  onMonth?: (path: Path) => void;
  things: GiveChoices["things"] | null;
}) {
  const t = useExtracted();
  const [other, setOther] = useState<Other | null>(null);

  if (other === "language") {
    return <GiveLanguage onPick={onPick} />;
  }

  if (other) {
    return <GiveWords kind={other} onPick={onPick} />;
  }

  if (!things) {
    return (
      <DrawerContent>
        <RowsSkeleton />
      </DrawerContent>
    );
  }

  return (
    <DrawerContent className="flex flex-col gap-8">
      {things.trainings.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Courses")}</PageSectionTitle>
          <ListGroup>
            {things.trainings.map(({ id, isRequired, title }) => (
              <Row
                isRequired={isRequired}
                key={id}
                kind="training"
                onClick={() => onPick({ thing: { kind: "training", trainingId: id }, title })}
              >
                {title}
              </Row>
            ))}
          </ListGroup>
        </PageSection>
      )}
      {things.situations.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description:
                "[noun] The page of calls and chats somebody practices before the real ones.",
              message: "Practice",
            })}
          </PageSectionTitle>
          <ListGroup>
            {things.situations.map(({ id, title }) => (
              <Row
                key={id}
                kind="situation"
                onClick={() => onPick({ thing: { kind: "situation", situationId: id }, title })}
              >
                {title}
              </Row>
            ))}
          </ListGroup>
        </PageSection>
      )}
      {onMonth && things.paths.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description:
                "The page of what each new person at a company gets in their first month.",
              message: "New hires",
            })}
          </PageSectionTitle>
          <ListGroup>
            {things.paths.map((path) => (
              <ListRowButton key={path.id} onClick={() => onMonth(path)}>
                <ListRowIcon>
                  <CalendarDaysIcon aria-hidden="true" />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{path.title}</ListRowTitle>
                </ListRowContent>
              </ListRowButton>
            ))}
          </ListGroup>
        </PageSection>
      )}
      <ListGroup>
        <Row kind="language" onClick={() => setOther("language")}>
          {t({ description: "Row: gives somebody a language to learn.", message: "A language" })}
        </Row>
        <Row kind="task" onClick={() => setOther("task")}>
          {t({ description: "Row: gives somebody a task at work.", message: "Something to do" })}
        </Row>
        <Row kind="meeting" onClick={() => setOther("meeting")}>
          {t({
            description: "Row: gives somebody a person to meet at work.",
            message: "Somebody to meet",
          })}
        </Row>
      </ListGroup>
    </DrawerContent>
  );
}
