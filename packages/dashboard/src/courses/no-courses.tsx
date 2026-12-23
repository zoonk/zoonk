import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { BRAND_NAME } from "@zoonk/utils/brand";
import { BookOpenIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { OWN_AI_PATH } from "./own-ai-row";
import { StartCourseButton } from "./start-course";

export function NoCourses() {
  const t = useExtracted();

  return (
    <Empty className="flex-none">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <BookOpenIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{t("Who writes your first course?")}</h2>
        </EmptyTitle>
      </EmptyHeader>
      <EmptyContent className="flex-row flex-wrap justify-center">
        <LearnLink className={buttonVariants()} href="/dashboard/courses/new">
          {BRAND_NAME}
        </LearnLink>
        <LearnLink className={buttonVariants({ variant: "outline" })} href={OWN_AI_PATH}>
          {t({
            description:
              "An answer to “Who writes your first course?”, beside “Zoonk”: the AI the company already uses, such as Claude.",
            message: "Your own AI",
          })}
        </LearnLink>
        <StartCourseButton />
      </EmptyContent>
    </Empty>
  );
}
