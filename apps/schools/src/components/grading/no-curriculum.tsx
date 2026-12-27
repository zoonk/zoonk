import { canChangeRules } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { getExtracted } from "next-intl/server";

/** Nothing of ours follows from a subject with no curriculum. Whoever may pick one goes there from here. */
export async function NoCurriculum({ children }: { children: string }) {
  const [t, current] = await Promise.all([getExtracted(), getCurrentSchool()]);

  return (
    <div className="flex flex-col items-start gap-4">
      <p className="text-muted-foreground text-sm">{children}</p>
      {current && canChangeRules(current.areas) && (
        <LearnLink
          className={buttonVariants({ variant: "outline" })}
          href="/settings/grading/curriculum"
        >
          {t({
            description: "Opens the page where a school picks the curriculum of its subjects.",
            message: "Pick a curriculum",
          })}
        </LearnLink>
      )}
    </div>
  );
}
