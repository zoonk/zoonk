import { type TableRow } from "./find-tables";
import { type HeadingMeaning, type HeadingPerson } from "./heading-words";
import { type ListAnswers, type ListContact } from "./list-contract";
import { readEmails, readPhones } from "./read-contacts";
import { type DayOrder } from "./read-dates";
import { type PersonName, readPersonName } from "./read-person-name";
import { type SettledTable } from "./settle-columns";

const BLANK =
  /^(?:[-–—.*?/]+|n\/?[ad]|nao (?:informad[oa]|consta)|não (?:informad[oa]|consta)|sin datos|none|null|0)$/iu;

const APART = /\s*[;/\n]\s*/u;

export function isBlank(text: string): boolean {
  return !text || BLANK.test(text);
}

export type ReadContext = {
  answers: ListAnswers;
  firstNames: ReadonlySet<string>;
  language: string;
  place: string;
  today: string;
  usualOrder: DayOrder;
};

export type Reader = (key: {
  /** Only from columns whose heading names the person, or only from those that don't. */
  isNamed?: boolean;
  nth?: number;
  of: HeadingPerson;
  what: HeadingMeaning;
}) => string[];

export function toReader({ row, table }: { row: TableRow; table: SettledTable }): Reader {
  return ({ isNamed, nth, of, what }) =>
    table.columns
      .filter(
        ({ meaning }) =>
          meaning?.of === of &&
          meaning.what === what &&
          (nth === undefined || meaning.nth === nth) &&
          (isNamed === undefined || Boolean(meaning.isNamed) === isNamed),
      )
      .map(({ index }) => row.cells[index] ?? "")
      .filter((text) => !isBlank(text));
}

export function readNameCells({
  context,
  nth,
  of,
  read,
}: {
  context: ReadContext;
  nth?: number;
  of: HeadingPerson;
  read: Reader;
}): { names: PersonName[]; text: string } {
  const { firstNames, language } = context;
  const get = (what: HeadingMeaning) => read({ nth, of, what }).join(" ");
  const [given, family] = [get("givenName"), get("familyName")];
  const familyFirst = get("nameFamilyFirst");
  const whole = familyFirst || get("name");
  const text = whole || [family, given].filter(Boolean).join(", ");
  // A family name with nobody's first name beside it is half a person.
  const isHalf = !whole && !given;
  const parts = of === "person" ? [text] : text.split(APART);

  const names = (isHalf ? [] : parts).flatMap((part) => {
    const name = readPersonName({
      familyFirst: Boolean(familyFirst),
      firstNames,
      language,
      text: part,
    });

    return name ? [name] : [];
  });

  return { names, text: whole || [given, family].filter(Boolean).join(" ") };
}

export function readContactCells({
  context,
  isNamed,
  nth,
  of,
  read,
}: {
  context: ReadContext;
  /** Of the emails alone: `false` leaves out those of a column that says whose they are. */
  isNamed?: false;
  nth?: number;
  of: HeadingPerson;
  read: Reader;
}): { contacts: ListContact[]; unread: string[] } {
  const phones = read({ nth, of, what: "phone" }).map((text) =>
    readPhones({ place: context.place, text }),
  );

  const emails = [
    ...read({ isNamed, nth, of, what: "email" }),
    ...read({ nth, of, what: "phone" }),
  ];

  return {
    contacts: [
      ...phones.flatMap(({ contacts }) => contacts),
      ...emails.flatMap((text) => readEmails(text)),
    ],
    unread: phones.flatMap(({ unread }) => unread),
  };
}
