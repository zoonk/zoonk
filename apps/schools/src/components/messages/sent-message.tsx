import { getAnswerFilePath, getTalkPath } from "@/lib/school-paths";
import { type getSentMessage } from "@zoonk/core/schools/messages/get-messages";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { LanguagesIcon, PaperclipIcon, TriangleAlertIcon } from "lucide-react";
import { getExtracted, getFormatter } from "next-intl/server";
import { Face } from "../class/face";

type Seen = Extract<Awaited<ReturnType<typeof getSentMessage>>, { status: "ready" }>["data"];
type Family = Seen["families"][number];

/** One answer and how many gave it, as a bar against everyone it went to. */
function AnswerCount({ count, label, of }: { count: number; label: string; of: number }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="flex items-baseline justify-between gap-4 text-base font-medium">
        <span className="wrap-anywhere">{label}</span>
        <span className="font-mono text-sm tabular-nums">{count}</span>
      </span>
      <Meter className="h-2">
        <MeterFill share={of > 0 ? count / of : 0} />
      </Meter>
    </div>
  );
}

async function FamilyRow({ choices, family }: { choices: Seen["choices"]; family: Family }) {
  const [t, format] = await Promise.all([getExtracted(), getFormatter()]);
  const { answer, children, deliveryId, hasWritten, initials, isOpened, name } = family;
  const picked = choices.find(({ key }) => key === answer?.choice)?.label;

  const content = (
    <>
      <ListRowLeading>
        <Face initials={initials} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{format.list(children)}</ListRowTitle>
        <ListRowDescription>{name}</ListRowDescription>
      </ListRowContent>
      <ListRowTrailing className="flex items-center gap-2">
        {picked}
        {!picked && isOpened && (
          <>
            <DoneMark className="size-4" />
            <span className="sr-only">
              {t({ description: "A family opened a message.", message: "Read" })}
            </span>
          </>
        )}
      </ListRowTrailing>
    </>
  );

  if (answer?.hasFile) {
    return (
      <ListRow className="items-center">
        <ListRowLeading>
          <Face initials={initials} />
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle>{format.list(children)}</ListRowTitle>
          <ListRowDescription>{name}</ListRowDescription>
        </ListRowContent>
        <a
          className="hit-area flex items-center gap-1.5 text-sm font-medium"
          href={getAnswerFilePath(deliveryId, "file")}
          rel="noreferrer"
          target="_blank"
        >
          <PaperclipIcon aria-hidden="true" className="size-4" />
          {t("Their file")}
        </a>
      </ListRow>
    );
  }

  return hasWritten ? (
    <ListRowLink className="items-center" href={getTalkPath(deliveryId)}>
      {content}
    </ListRowLink>
  ) : (
    <ListRow className="items-center">{content}</ListRow>
  );
}

/** Whom a message didn't get to, first: somebody has to tell them another way. */
async function NotReached({ families, withoutAdult }: Pick<Seen, "families" | "withoutAdult">) {
  const [t, format] = await Promise.all([getExtracted(), getFormatter()]);
  const count = families.length + withoutAdult.length;

  return count === 0 ? null : (
    <PageSection>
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

/** A message to many: what was said, what each family answered, and whom it never reached. */
export async function SentMessage({ message }: { message: Seen }) {
  const [t, format, locale] = await Promise.all([getExtracted(), getFormatter(), getAppLocale()]);
  const { choices, families, kind, languages, withoutAdult, words } = message;
  const isLost = ({ state }: Family) => state === "unreached" || state === "stopped";
  const lost = families.filter((family) => isLost(family));
  const reached = families.filter((family) => !isLost(family));
  const names = new Intl.DisplayNames([locale], { type: "language" });
  const count = (key: string) => families.filter(({ answer }) => answer?.choice === key).length;
  const read = reached.filter(({ isOpened }) => isOpened).length;

  return (
    <>
      <div className="flex flex-col gap-4">
        <p className="bg-muted/60 rounded-2xl p-5 text-base wrap-anywhere whitespace-pre-wrap">
          {words}
        </p>
        {languages.length > 1 && (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <LanguagesIcon aria-hidden="true" className="size-4 shrink-0" />
            {format.list(languages.map((language) => names.of(language) ?? language))}
          </p>
        )}
      </div>
      <div className="flex max-w-xl flex-col gap-5">
        {choices.map(({ key, label }) => (
          <AnswerCount count={count(key)} key={key} label={label} of={families.length} />
        ))}
        {kind === "file" && (
          <AnswerCount count={count("file")} label={t("Sent a file")} of={families.length} />
        )}
        {kind === "tells" && (
          <AnswerCount
            count={read}
            label={t({ description: "How many families opened a message.", message: "Read" })}
            of={families.length}
          />
        )}
      </div>
      <NotReached families={lost} withoutAdult={withoutAdult} />
      <PageSection>
        <PageSectionTitle>{t("Families")}</PageSectionTitle>
        <ListGroup>
          {reached.map((family) => (
            <FamilyRow choices={choices} family={family} key={family.deliveryId} />
          ))}
        </ListGroup>
      </PageSection>
    </>
  );
}
