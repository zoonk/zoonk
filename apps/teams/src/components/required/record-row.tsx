import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { ClipboardCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The part somebody teaches in a room, or all of it. */
export function RecordRow({ href, isElsewhere = false }: { href: string; isElsewhere?: boolean }) {
  const t = useExtracted();

  return (
    <ListGroup>
      <ListRowLink href={href}>
        <ListRowIcon>
          <ClipboardCheckIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>
            {isElsewhere
              ? t({
                  description:
                    "Row that opens the page where somebody records who took a training outside Zoonk.",
                  message: "Record who took it",
                })
              : t({
                  description:
                    "Row that opens the page where somebody records a training a person taught in a room.",
                  message: "Record who was taught in person",
                })}
          </ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  );
}
