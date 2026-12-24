import { StepScreen } from "@zoonk/learn/company/step-screen";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getExtracted } from "next-intl/server";

/** The claim before it's known whose page it is: its title, and the room of its fields. */
export async function ClaimRoom() {
  const t = await getExtracted();

  return (
    <StepScreen
      mark={
        <span aria-hidden="true" className="flex items-center gap-2.5">
          <Skeleton className="size-7 rounded-[22%]" />
          <Skeleton className="h-3.5 w-28 rounded-sm" />
        </span>
      }
      title={t({
        description:
          "Title of the page where someone takes over the page we made for their company.",
        message: "Make this page yours",
      })}
    >
      <div aria-hidden="true" className="flex flex-col gap-6">
        {["address", "email"].map((field) => (
          <div className="flex flex-col gap-2" key={field}>
            <Skeleton className="h-3.5 w-32 rounded-sm" />
            <Skeleton className="h-control rounded-lg" />
          </div>
        ))}
        <Skeleton className="h-control rounded-lg" />
      </div>
    </StepScreen>
  );
}
