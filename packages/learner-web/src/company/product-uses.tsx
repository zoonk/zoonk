import { type BrandCourse, type BrandProduct } from "@zoonk/core/brands/directory/contract";
import { getExtracted } from "next-intl/server";
import { CourseCard, getCourseHref } from "./course-card";
import { NoCourses } from "./profile-empties";

type Place = { color: string | null; home: string };

function BandCourses({
  color,
  courses,
  home,
  isSteps = false,
}: Place & { courses: readonly BrandCourse[]; isSteps?: boolean }) {
  const Group = isSteps ? "ol" : "ul";

  return (
    <Group className="grid gap-5 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-9 lg:grid-cols-3">
      {courses.map((course, index) => (
        <li key={course.id}>
          <CourseCard
            color={color}
            course={course}
            href={getCourseHref({ course, home })}
            step={isSteps ? index + 1 : undefined}
          />
        </li>
      ))}
    </Group>
  );
}

/** One thing to do with a product, beside the courses that teach it, or over them on a phone. */
function Band({
  children,
  line,
  title,
}: {
  children?: React.ReactNode;
  line?: string | null;
  title: string;
}) {
  return (
    <section className="grid gap-5 border-t pt-7 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10 lg:pt-8">
      <div className="flex flex-col gap-1">
        <h2 className="text-section wrap-anywhere">{title}</h2>
        {line && <p className="text-muted-foreground text-sm text-pretty">{line}</p>}
      </div>
      {children}
    </section>
  );
}

/** What a product is, each thing people do with it, how to use it, in order, then the rest. */
export async function ProductUses({
  color,
  home,
  product: { about, courses, howTo, name, uses },
}: Place & { product: Pick<BrandProduct, "about" | "courses" | "howTo" | "name" | "uses"> }) {
  const t = await getExtracted();
  const place = { color, home };

  const pick = (ids: readonly string[]) =>
    ids.flatMap((id) => courses.find((course) => course.id === id) ?? []);

  const placed = new Set([...howTo, ...uses.flatMap(({ courseIds }) => courseIds)]);
  const others = courses.filter(({ id }) => !placed.has(id));

  // Written in another language only, or just added.
  if (!about && uses.length === 0 && courses.length === 0) {
    return (
      <div>
        <NoCourses />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 lg:gap-10">
      {about && <p className="max-w-column text-base leading-7 text-pretty">{about}</p>}
      {uses.map(({ courseIds, id, line, title }) => (
        <Band key={id} line={line} title={title}>
          {courseIds.length > 0 && <BandCourses {...place} courses={pick(courseIds)} />}
        </Band>
      ))}
      {howTo.length > 0 && (
        <Band
          title={t({
            description:
              "Over the numbered courses that teach one product to someone who has it. {product} is its name, like “Halden Pump”.",
            message: "How to use {product}",
            values: { product: name },
          })}
        >
          <BandCourses {...place} courses={pick(howTo)} isSteps />
        </Band>
      )}
      {others.length > 0 && (
        <Band
          title={
            uses.length > 0
              ? t({
                  description:
                    "Over the last courses on a product's page, after the ones for each thing people do with it.",
                  message: "More courses",
                })
              : t("Courses")
          }
        >
          <BandCourses {...place} courses={others} />
        </Band>
      )}
    </div>
  );
}
