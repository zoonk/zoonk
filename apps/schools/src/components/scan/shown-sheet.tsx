"use client";

import { type ShownRead } from "@/lib/tests/pile-book";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { useExtracted } from "next-intl";
import { type Stranger } from "./use-stranger";

const FACE = 52;

/** Whose test was just read, and how it went. */
export function ShownSheet({
  shown: { isAgain, name, pages, personId, score, waiting },
}: {
  shown: ShownRead;
}) {
  const t = useExtracted();
  const isWhole = pages.read === pages.of;

  const note = [
    isAgain && t("Already read"),
    !isWhole && t("Page {read, number} of {of, number}", { of: pages.of, read: pages.read }),
    isWhole &&
      waiting > 0 &&
      t("{count, plural, one {# written answer to check} other {# written answers to check}}", {
        count: waiting,
      }),
  ].filter(Boolean);

  return (
    <div className="flex items-center gap-4">
      <PersonFace isNamed person={{ id: personId, name: name.full }} size={FACE} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-lg font-semibold">{name.full}</span>
        {(score || note.length > 0) && (
          <span className="text-muted-foreground">
            <FactSegments
              facts={[
                score &&
                  t({
                    description: "A student's points in a test, of how many there were.",
                    message: "{got, number} of {of, number}",
                    values: { got: score.got, of: score.of },
                  }),
                ...note,
              ]}
            />
          </span>
        )}
      </div>
      {isWhole && <DoneMark className="size-8 shrink-0" />}
    </div>
  );
}

/** A sheet that isn't one of this test's. */
export function StrangerNote({ stranger }: { stranger: Stranger }) {
  const t = useExtracted();

  const words = {
    notInClass: () => t("This sheet isn’t from this class"),
    otherTest: ({ className, title }: Extract<Stranger, { kind: "otherTest" }>) =>
      t({
        description: "A sheet from another test. {title} is its name and {name} its class.",
        message: "This one is from “{title}”, {name}",
        values: { name: className, title },
      }),
    unknownTest: () => t("This sheet is from another test"),
  };

  return (
    <p className="text-lg font-medium text-balance">
      {stranger.kind === "otherTest" ? words.otherTest(stranger) : words[stranger.kind]()}
    </p>
  );
}
