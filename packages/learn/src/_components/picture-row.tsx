import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { LessonPicture } from "./lesson-picture";
import {
  ListRow,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowLink,
  ListRowPicture,
  ListRowTitle,
  ListRowTrailing,
} from "./list-group";
import { DoneMark } from "./status-mark";

const PICTURE_SIZE = 40;

/** A picture's or a person's row in a `ListGroup`: what it is, its name, one small thing and its chevron. */
export function PictureRow({
  art,
  children,
  done = false,
  drawn = false,
  open,
  picture = null,
  title,
}: {
  /** In the picture's place, such as a face (`size="100cqw"`). */
  art?: React.ReactNode;
  /** One small thing at its end. */
  children?: React.ReactNode;
  done?: boolean;
  /** Not ready yet: a line drawing. */
  drawn?: boolean;
  /** Left out, it can't be pressed. */
  open?: { href: string } | { onClick: () => void };
  picture?: LessonIcon | null;
  title: React.ReactNode;
}) {
  const t = useExtracted();

  const row = (
    <>
      <ListRowPicture>
        {art ?? (
          <LessonPicture
            className="text-muted-foreground size-full"
            drawn={drawn}
            picture={picture}
            size={PICTURE_SIZE}
          />
        )}
      </ListRowPicture>
      <ListRowBody className="min-h-14">
        <ListRowContent>
          <ListRowTitle className={cn("long-words", done && "text-muted-foreground font-normal")}>
            {title}
          </ListRowTitle>
        </ListRowContent>
        {(children || done) && (
          <ListRowTrailing>
            {children}
            {done && (
              <>
                <DoneMark />
                <span className="sr-only">
                  {t({
                    description:
                      "[completion-status] Indicates that a learning item, task, or preparation step is finished.",
                    id: "studyItemDone",
                    message: "Done",
                  })}
                </span>
              </>
            )}
          </ListRowTrailing>
        )}
      </ListRowBody>
    </>
  );

  if (!open) {
    return <ListRow>{row}</ListRow>;
  }

  return "href" in open ? (
    <ListRowLink href={open.href}>{row}</ListRowLink>
  ) : (
    <ListRowButton onClick={open.onClick}>{row}</ListRowButton>
  );
}
