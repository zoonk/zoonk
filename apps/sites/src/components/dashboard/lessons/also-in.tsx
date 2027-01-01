import { type EditedPageLesson } from "@zoonk/core/brands/lesson-drafts/get-lesson-draft";
import { useExtracted, useFormatter } from "next-intl";

/** Where else a lesson shows, since a change to it reaches every place. */
export function AlsoIn({
  courses,
  isAlone,
}: {
  courses: EditedPageLesson["courses"];
  /** It stands on the page by itself too. */
  isAlone: boolean;
}) {
  const t = useExtracted();
  const format = useFormatter();

  const places = [
    ...(isAlone
      ? [
          t({
            description:
              "In “Also in …”, over a lesson opened from a course: it stands on the company's page by itself too.",
            message: "your page",
          }),
        ]
      : []),
    ...courses.map(({ title }) => `“${title}”`),
  ];

  return (
    places.length > 0 && (
      <p className="text-muted-foreground -mb-2 text-sm">
        {t({
          description:
            "Over a lesson someone is changing: the other places that show it, which change with it. {places} is a list, like “your page and “Get paid on time””.",
          message: "Also in {places}",
          values: { places: format.list(places) },
        })}
      </p>
    )
  );
}
