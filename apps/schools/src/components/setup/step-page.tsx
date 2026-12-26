import { PlaceBack } from "@zoonk/learn/shell/place-back";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { StepFrame } from "@zoonk/ui/components/step-frame";

export type StepSchool = { color: string | null; crestUrl: string | null; name: string };

/** One question to a screen: whose school it is, the question, its answer, and one action pinned under it. */
export function StepPage({
  back,
  bar,
  children,
  school,
  start,
  title,
}: Pick<React.ComponentProps<typeof StepFrame>, "bar" | "children" | "title"> & {
  back?: { href: string; label: string };
  school?: StepSchool;
  /** In place of `back`, for the question before on this same page. */
  start?: React.ReactNode;
}) {
  return (
    <StepFrame
      bar={bar}
      title={title}
      top={
        <div className="flex min-w-0 items-center gap-2.5">
          {back ? <PlaceBack {...back} /> : start}
          {school && (
            <>
              <CompanyMark
                className="size-7"
                color={school.color}
                logo={school.crestUrl}
                name={school.name}
              />
              <span className="truncate text-sm font-semibold">{school.name}</span>
            </>
          )}
        </div>
      }
    >
      {children}
    </StepFrame>
  );
}
