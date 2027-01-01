"use client";

import { lookForPeople } from "@/components/search/search-requests";
import { getNewMessagePath, getTalkPath } from "@/lib/family-paths";
import { type FoundPerson } from "@zoonk/core/schools/ask/find-people";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { LearnLink } from "@zoonk/learn/learn-link";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { Input } from "@zoonk/ui/components/input";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";
import { ClassCircle } from "../look/class-circle";
import { useTalkName } from "./talk-name";

/** Long enough that a name isn't looked for at each letter. */
const TYPING_MS = 250;
const LEAST_TYPED = 2;
const CIRCLE = 72;

type School = { color: string | null; crestUrl: string | null; id: string; name: string };

export type RecentTalk = {
  children: string[];
  id: string;
  name: string;
  relation: string | null;
  withId: string;
};

const CIRCLE_LINK_CLASS =
  "press focus-visible:ring-ring/50 rounded-full outline-none focus-visible:ring-[3px]";

/** Students by what's typed, their own name or an adult's of theirs. Null before anybody was looked for. */
function usePeople(
  schoolId: string,
  typed: string,
): { isLooking: boolean; people: FoundPerson[] | null } {
  const [found, setFound] = useState<{ people: FoundPerson[]; typed: string } | null>(null);
  const words = typed.trim();

  const look = useEffectEvent(async (asked: string) => {
    const people = await lookForPeople({ schoolId, typed: asked });
    setFound({ people: people ?? [], typed: asked });
  });

  useEffect(() => {
    if (words.length < LEAST_TYPED) {
      return;
    }

    const timer = setTimeout(() => void look(words), TYPING_MS);
    return () => clearTimeout(timer);
  }, [words]);

  const isLong = words.length >= LEAST_TYPED;

  // What came back late is for letters that aren't there anymore, and stays until the next answer.
  return {
    isLooking: isLong && found?.typed !== words,
    people: isLong ? (found?.people ?? null) : null,
  };
}

function FoundStudents({ people }: { people: readonly FoundPerson[] }) {
  const t = useExtracted();

  const students = people.flatMap((person) => {
    const [main] = person.classes;
    return person.isStudent && !person.hasLeft && main ? [{ ...person, main }] : [];
  });

  if (students.length === 0) {
    return (
      <p className="text-muted-foreground text-base" role="status">
        {t({ description: "A search by a student's or a parent's name.", message: "Nobody found" })}
      </p>
    );
  }

  return (
    <ListGroup>
      {students.map(({ family, id, main, name }) => (
        <PictureRow
          art={<PersonFace isNamed person={{ id, name }} size="100cqw" />}
          key={id}
          open={{ href: getNewMessagePath({ classId: main.id, personId: id }) }}
          title={t({
            description: "A student whose family somebody writes to.",
            message: "{name}’s family",
            values: { name },
          })}
        >
          {[family, main.name].filter(Boolean).join(", ")}
        </PictureRow>
      ))}
    </ListGroup>
  );
}

/** The first thing writing asks: a name, a class, the whole school, or one of the last people they wrote with. */
export function WhoIsItFor({
  classes,
  recent,
  school,
  toWholeSchool,
}: {
  classes: readonly { id: string; name: string }[];
  recent: readonly RecentTalk[];
  school: School;
  toWholeSchool: boolean;
}) {
  const t = useExtracted();
  const nameTalk = useTalkName();
  const [typed, setTyped] = useState("");
  const { isLooking, people } = usePeople(school.id, typed);

  const label = t({
    description: "The field where a teacher types whose family a message is for.",
    message: "A name",
  });

  return (
    <>
      <div className="relative">
        <Input
          aria-label={label}
          autoComplete="off"
          className="h-14 rounded-xl ps-4 pe-12 text-lg"
          onChange={(event) => setTyped(event.target.value)}
          placeholder={label}
          value={typed}
        />
        {isLooking && (
          <Spinner
            aria-label={t("Looking")}
            className="text-muted-foreground absolute inset-e-4 top-1/2 -translate-y-1/2"
          />
        )}
      </div>
      {people && <FoundStudents people={people} />}
      {!people && (
        <>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] justify-items-center gap-x-2 gap-y-5">
            {classes.map(({ id, name }) => (
              <li key={id}>
                <LearnLink
                  className={`${CIRCLE_LINK_CLASS} block`}
                  href={getNewMessagePath({ classId: id })}
                >
                  <ClassCircle name={name} size={CIRCLE} />
                </LearnLink>
              </li>
            ))}
            {toWholeSchool && (
              <li>
                <LearnLink
                  className="press focus-visible:ring-ring/50 block rounded-xl outline-none focus-visible:ring-[3px]"
                  href={`/messages/new?school=${school.id}`}
                >
                  <CompanyMark
                    className="size-18"
                    color={school.color}
                    logo={school.crestUrl}
                    name={school.name}
                  />
                  <span className="sr-only">
                    {t({
                      description: "A message goes to every family of the school.",
                      message: "Whole school",
                    })}
                  </span>
                </LearnLink>
              </li>
            )}
          </ul>
          {recent.length > 0 && (
            <ListGroup>
              {recent.map(({ children, id, name, relation, withId }) => (
                <PictureRow
                  art={<PersonFace isNamed person={{ id: withId, name }} size="100cqw" />}
                  key={id}
                  open={{ href: getTalkPath(id) }}
                  title={nameTalk({ aboutChildren: children, name, relation })}
                />
              ))}
            </ListGroup>
          )}
        </>
      )}
    </>
  );
}
