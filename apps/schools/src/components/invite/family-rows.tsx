"use client";

import { TalkName, isOurRelation } from "@/components/messages/talk-name";
import { getStudentPath } from "@/lib/school-paths";
import { type seeClassFamilies } from "@zoonk/core/schools/invitations/class-families";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button } from "@zoonk/ui/components/button";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { MailIcon, PlusIcon, PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";

export type Student = z.output<typeof seeClassFamilies.output>[number];
export type Adult = Student["adults"][number] & { children: string[] };

/** Each adult once, with every child of the class they answer for. */
export function listAdults(students: readonly Student[]): Adult[] {
  const all = students.flatMap(({ adults, name }) => adults.map((adult) => ({ adult, name })));

  return [...Map.groupBy(all, ({ adult }) => adult.personId).values()].flatMap((own) =>
    own.slice(0, 1).map(({ adult }) => ({ ...adult, children: own.map(({ name }) => name) })),
  );
}

export function AdultRow({
  adult: { children: names, name, personId, relation },
  children,
}: {
  adult: Adult;
  /** What this one alone needs. */
  children?: React.ReactNode;
}) {
  const isOurs = isOurRelation(relation);

  return (
    <ListRow className="items-center">
      <PersonFace isNamed person={{ id: personId, name }} />
      <ListRowContent className="py-2.5">
        <ListRowTitle>
          <LearnLink className="hit-area relative" href={getStudentPath(personId)}>
            {isOurs ? <TalkName aboutChildren={names} name={name} relation={relation} /> : name}
          </LearnLink>
        </ListRowTitle>
        {!isOurs && (
          <ListRowDescription>
            <FactSegments facts={[relation, names.join(", ")]} />
          </ListRowDescription>
        )}
        {isOurs && names.length > 1 && <ListRowDescription>{names.join(", ")}</ListRowDescription>}
      </ListRowContent>
      {children}
    </ListRow>
  );
}

function PrintOne({
  adult: { name },
  disabled,
  onPrint,
}: {
  adult: Adult;
  disabled: boolean;
  onPrint: () => void;
}) {
  const t = useExtracted();

  return (
    <Button
      aria-label={t("Print the code for {name}", { name })}
      disabled={disabled}
      onClick={onPrint}
      size="icon-lg"
      variant="ghost"
    >
      <PrinterIcon aria-hidden="true" />
    </Button>
  );
}

export function WhoIsIn({ all, count }: { all: number; count: number }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-sm font-medium">
        {t({
          description: "How many families of a class can already log in.",
          message: "{count, number} of {all, number} families are in",
          values: { all, count },
        })}
      </p>
      <Meter>
        <MeterFill className="bg-success" share={all > 0 ? count / all : 0} />
      </Meter>
    </div>
  );
}

export function WithoutAdult({
  onAdd,
  students,
}: {
  onAdd: (student: Pick<Student, "name" | "personId">) => void;
  students: readonly Student[];
}) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Students the school has no parent or other adult for.",
          message: "No adult yet",
        })}
      </PageSectionTitle>
      <ListGroup>
        {students.map(({ name, personId }) => (
          <ListRow className="items-center" key={personId}>
            <PersonFace isNamed person={{ id: personId, name }} />
            <ListRowContent>
              <ListRowTitle>{name}</ListRowTitle>
            </ListRowContent>
            <Button
              aria-label={t("Add an adult for {name}", { name })}
              edge="end"
              icon={<PlusIcon aria-hidden="true" />}
              onClick={() => onAdd({ name, personId })}
              size="sm"
              variant="ghost"
            >
              {t("Add an adult")}
            </Button>
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** Whoever has to be here to take their code. */
export function HandOver({
  adults,
  contactOf,
  disabled,
  onPrint,
}: {
  adults: readonly Adult[];
  /** How to add a phone or email, for one who has none. */
  contactOf: (adult: Adult) => React.ReactNode;
  disabled: boolean;
  onPrint: (adult: Adult) => void;
}) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>{t("Hand these over in person")}</PageSectionTitle>
      <ListGroup>
        {adults.map((adult) => (
          <AdultRow adult={adult} key={adult.personId}>
            {contactOf(adult)}
            <PrintOne adult={adult} disabled={disabled} onPrint={() => onPrint(adult)} />
          </AdultRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** Whoever has a code and didn't use it yet, which goes again as it was: by email where the school has one, or on paper. */
export function Invited({
  adults,
  disabled,
  onEmail,
  onPrint,
}: {
  adults: readonly Adult[];
  disabled: boolean;
  onEmail: (adult: Adult) => void;
  onPrint: (adult: Adult) => void;
}) {
  const t = useExtracted();
  const formatDay = useFormatMomentDate();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description:
            "[invited-people] Adults of a class who have a code to join and didn't use it yet.",
          message: "Invited",
        })}
      </PageSectionTitle>
      <ListGroup>
        {adults.map((adult) => (
          <AdultRow adult={adult} key={adult.personId}>
            {adult.until && (
              <ListRowTrailing>
                {t({
                  description: "[date] The last day an invitation opens.",
                  message: "until {day}",
                  values: { day: formatDay(adult.until) },
                })}
              </ListRowTrailing>
            )}
            {!adult.isStaff && adult.hasEmail && adult.goesHome && (
              <Button
                aria-label={t("Email {name} again", { name: adult.name })}
                disabled={disabled}
                onClick={() => onEmail(adult)}
                size="icon-lg"
                variant="ghost"
              >
                <MailIcon aria-hidden="true" />
              </Button>
            )}
            {!adult.isStaff && (
              <PrintOne adult={adult} disabled={disabled} onPrint={() => onPrint(adult)} />
            )}
          </AdultRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}
