"use client";

import { getRoundTestPath } from "@/lib/rounds/round-paths";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type KeyToCheck } from "@zoonk/core/schools/rounds/keys-to-check";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { KeyRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The tests with a question whose key a teacher says is wrong, until their office looks at it. */
export function WrongKeys({ keys }: { keys: readonly KeyToCheck[] }) {
  const t = useExtracted();
  const language = useAppLocale();

  return (
    keys.length > 0 && (
      <ListGroup>
        {keys.map(({ gradeName, languages, roundId, roundTestId, subjectName }) => (
          <ListRowLink href={getRoundTestPath({ roundId, roundTestId })} key={roundTestId}>
            <ListRowIcon>
              <KeyRoundIcon aria-hidden="true" className="text-warning" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description:
                    "To whoever made a test: a teacher says the answer key of one of its questions is wrong.",
                  message: "Answer key to check",
                })}
              </ListRowTitle>
            </ListRowContent>
            <ListRowTrailing className="font-sans">
              {[subjectName, gradeName]
                .map((name) => readName({ language, languages, name }))
                .join(", ")}
            </ListRowTrailing>
          </ListRowLink>
        ))}
      </ListGroup>
    )
  );
}
