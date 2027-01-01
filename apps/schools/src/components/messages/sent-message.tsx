import { getTalkPath } from "@/lib/family-paths";
import { type getSentMessage } from "@zoonk/core/schools/messages/get-messages";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { LanguagesIcon, TriangleAlertIcon } from "lucide-react";
import { getExtracted, getFormatter } from "next-intl/server";
import { TheirFiles } from "./their-file";

type Seen = Extract<Awaited<ReturnType<typeof getSentMessage>>, { status: "ready" }>["data"];
type Family = Seen["families"][number];

/** How many gave each answer, as large as the answer is small. */
function Counts({ counts }: { counts: readonly { count: number; key: string; label: string }[] }) {
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-4">
      {counts.map(({ count, key, label }) => (
        <div className="flex max-w-40 flex-col-reverse" key={key}>
          <dt className="text-muted-foreground text-sm wrap-anywhere">{label}</dt>
          <dd className="text-3xl font-semibold tracking-tight tabular-nums">{count}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One family by its student's face: a check once they answered or read it, and what they said under the name. */
async function FamilyFace({ choices, family }: { choices: Seen["choices"]; family: Family }) {
  const [t, format] = await Promise.all([getExtracted(), getFormatter()]);
  const { answer, children, deliveryId, hasWritten, isOpened, students } = family;
  const picked = choices.find(({ key }) => key === answer?.choice)?.label;
  const papers = answer?.papers ?? [];
  const [student] = students;

  return (
    student && (
      <FaceWallPerson
        detail={
          papers.length > 0 ? (
            <TheirFiles deliveryId={deliveryId} papers={papers} />
          ) : (
            (picked ??
            (hasWritten &&
              t({
                description: "Under a family that answered a teacher's message with words.",
                message: "Wrote back",
              })))
          )
        }
        label={format.list(children)}
        open={hasWritten && papers.length === 0 ? { href: getTalkPath(deliveryId) } : undefined}
        person={student}
        state={answer || isOpened ? "done" : undefined}
      />
    )
  );
}

/** Whom a message didn't get to, first: somebody has to tell them another way. */
async function NotReached({ families, withoutAdult }: Pick<Seen, "families" | "withoutAdult">) {
  const [t, format] = await Promise.all([getExtracted(), getFormatter()]);
  const count = families.length + withoutAdult.length;

  return count === 0 ? null : (
    <PageSection className="bg-warning/15 rounded-xl p-5">
      <PageSectionTitle className="flex items-center gap-2">
        <TriangleAlertIcon aria-hidden="true" className="text-warning size-4.5" />
        {t({
          description:
            "Families a message couldn't get to, so the school calls or writes on paper.",
          message: "Tell them another way ({count, number})",
          values: { count },
        })}
      </PageSectionTitle>
      <ListGroup>
        {families.map(({ children, deliveryId, name }) => (
          <ListRow key={deliveryId}>
            <ListRowContent>
              <ListRowTitle>{format.list(children)}</ListRowTitle>
              <ListRowDescription>{name}</ListRowDescription>
            </ListRowContent>
          </ListRow>
        ))}
        {withoutAdult.map((child, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- Two students may share a name, and the list never changes.
          <ListRow key={`${child}-${index}`}>
            <ListRowContent>
              <ListRowTitle>{child}</ListRowTitle>
              <ListRowDescription>{t("No adult gets messages")}</ListRowDescription>
            </ListRowContent>
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}

const isLost = ({ state }: Family) => state === "unreached" || state === "stopped";

/** Whoever hasn't answered first, then whoever hasn't opened it. */
const toOrder = ({ answer, isOpened }: Family) => Number(answer !== null) * 2 + Number(isOpened);

/** A message to many: what was said, how many said what, whom it never reached, and every family as a face. */
export async function SentMessage({ message }: { message: Seen }) {
  const [t, format, locale] = await Promise.all([getExtracted(), getFormatter(), getAppLocale()]);
  const { choices, families, kind, languages, withoutAdult, words } = message;
  const lost = families.filter((family) => isLost(family));
  const reached = families.filter((family) => !isLost(family));
  const names = new Intl.DisplayNames([locale], { type: "language" });
  const read = reached.filter(({ isOpened }) => isOpened).length;

  const tally = (key: string) => families.filter(({ answer }) => answer?.choice === key).length;

  const asked = [
    ...choices.map(({ key, label }) => ({ count: tally(key), key, label })),
    ...(kind === "file" ? [{ count: tally("file"), key: "file", label: t("Sent a file") }] : []),
  ];

  const answered = asked.reduce((sum, { count }) => sum + count, 0);

  const readLabel = t({
    description: "[message-read] How many families opened a message.",
    id: "messageRead",
    message: "Read",
  });

  const notYet = t({
    description: "[not-answered] How many families haven't answered a message.",
    id: "notAnsweredYet",
    message: "Not yet",
  });

  const counts =
    asked.length > 0
      ? [...asked, { count: reached.length - answered, key: "notYet", label: notYet }]
      : [
          { count: read, key: "read", label: readLabel },
          { count: reached.length - read, key: "notYet", label: notYet },
        ];

  return (
    <>
      <div className="flex flex-col gap-4">
        <p className="max-w-column text-xl leading-snug font-medium wrap-anywhere whitespace-pre-line">
          {words}
        </p>
        {languages.length > 1 && (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <LanguagesIcon aria-hidden="true" className="size-4 shrink-0" />
            {format.list(languages.map((language) => names.of(language) ?? language))}
          </p>
        )}
      </div>
      <Counts counts={counts} />
      <NotReached families={lost} withoutAdult={withoutAdult} />
      <PageSection>
        <PageSectionTitle className="sr-only">{t("Families")}</PageSectionTitle>
        <FaceWall className="max-lg:justify-between">
          {reached
            .toSorted((a, b) => toOrder(a) - toOrder(b))
            .map((family) => (
              <FamilyFace choices={choices} family={family} key={family.deliveryId} />
            ))}
        </FaceWall>
      </PageSection>
    </>
  );
}
