import {
  PageHeader,
  PageHeaderContent,
  PageSubtitle,
  PageTitle,
} from "@zoonk/learn/_components/page";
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
  /** Its one number or a chip, at the end of the title's row. */
  readout?: React.ReactNode;
  title: React.ReactNode;
}) {
  return (
    <PageHeader className="flex-wrap items-center">
      <div className="flex min-w-0 items-center gap-4 lg:gap-5">
        {art && (
          <span className="@container-size grid size-16 shrink-0 place-items-center *:size-full lg:size-20">
            {art}
          </span>
        )}
        <PageHeaderContent className={cn("min-w-0", art && !line && "py-0")}>
          <PageTitle>
            <span className="long-words wrap-anywhere">{title}</span>
          </PageTitle>
          {line && <PageSubtitle>{line}</PageSubtitle>}
        </PageHeaderContent>
      </div>
      {readout && <div className="shrink-0">{readout}</div>}
    </PageHeader>
  );
}
