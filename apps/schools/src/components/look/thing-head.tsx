import {
  PageHeader,
  PageHeaderContent,
  PageSubtitle,
  PageTitle,
} from "@zoonk/learn/_components/page";
import {
  WHOLE_TITLE_CLASS,
  WHOLE_TITLE_ROW_CLASS,
  WHOLE_TITLE_SIDE_CLASS,
} from "@zoonk/learn/_components/whole-title";
import { cn } from "@zoonk/ui/lib/utils";

/** A page's title beside its picture, a class's circle or a person's face: the `header` of a `PlaceChildPage`. */
export function ThingHead({
  art,
  line,
  readout,
  title,
}: {
  /** It fills a square of its own room. Left out, the title stands alone. */
  art?: React.ReactNode;
  line?: React.ReactNode;
  /** Its one number or a chip, at the end of the title's row. Beside a picture it goes under a title it would crush. */
  readout?: React.ReactNode;
  title: React.ReactNode;
}) {
  return (
    <PageHeader className={cn(WHOLE_TITLE_ROW_CLASS, "items-center")}>
      <div className={cn(WHOLE_TITLE_SIDE_CLASS, "flex min-w-0 items-center gap-4 lg:gap-5")}>
        {art && (
          <span className="@container-size grid size-16 shrink-0 place-items-center *:size-full lg:size-20">
            {art}
          </span>
        )}
        <PageHeaderContent
          className={cn(art && readout ? "min-w-36" : "min-w-0", art && !line && "py-0")}
        >
          <PageTitle className={WHOLE_TITLE_CLASS}>
            <span className="long-words">{title}</span>
          </PageTitle>
          {line && <PageSubtitle>{line}</PageSubtitle>}
        </PageHeaderContent>
      </div>
      {readout && <div className="shrink-0">{readout}</div>}
    </PageHeader>
  );
}
