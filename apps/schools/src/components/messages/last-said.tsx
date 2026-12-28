import { ListRowDescription, ListRowTrailing } from "@zoonk/learn/_components/list-group";
import { useExtracted } from "next-intl";
import { LastMoment } from "./last-moment";

/** The last thing said in a conversation, in a row about it, and whether it was whoever is reading. */
export function LastWords({
  isMine,
  isNew,
  language,
  words,
}: {
  isMine: boolean;
  /** They haven't read it. */
  isNew: boolean;
  language: string;
  words: string;
}) {
  const t = useExtracted();

  return (
    <ListRowDescription className="line-clamp-1">
      {isMine && (
        <span>
          {t({
            description:
              "Before the last message of a conversation in a list, when the reader wrote it.",
            message: "You:",
          })}{" "}
        </span>
      )}
      <span
        className={isNew ? "text-foreground font-medium" : undefined}
        dir="auto"
        lang={language}
      >
        {words}
      </span>
    </ListRowDescription>
  );
}

/** When it was said, at the end of that row, after a dot for something they haven't read. */
export function LastWhen({
  at,
  isNew,
  timeZone,
}: {
  at: string;
  isNew: boolean;
  timeZone: string;
}) {
  const t = useExtracted();

  return (
    <ListRowTrailing>
      {isNew && (
        <>
          <span aria-hidden="true" className="bg-foreground size-2 rounded-full" />
          <span className="sr-only">
            {t({ description: "A message nobody read yet.", message: "New" })}
          </span>
        </>
      )}
      <LastMoment at={at} timeZone={timeZone} />
    </ListRowTrailing>
  );
}
