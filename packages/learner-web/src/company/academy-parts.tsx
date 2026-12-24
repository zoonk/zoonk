import { type BrandCourse, type BrandShelf } from "@zoonk/core/brands/directory/contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { COURSE_GRID_CLASS, LEAD_COURSE_CLASS } from "@zoonk/ui/patterns/company-page/company-page";
import { getExtracted } from "next-intl/server";
import { type ComponentProps, type ReactNode } from "react";
import { CourseCard, toCourseHref } from "./course-card";
import { CourseCards } from "./course-cards";
import { HowToList } from "./how-to-list";
import { KeepFirst } from "./keep-first";

type Guide = BrandShelf["guides"][number];

/** What a company teaches, as its own page and its page on zoonk.com both read it. */
type Academy = { firstCourses: readonly BrandCourse[]; shelves: readonly BrandShelf[] };

type Place = {
  color: string | null;
  /** Where this app keeps a company's courses, before each one's slug. */
  coursesPath: string;
};

export function PartTitle({ className, ...props }: ComponentProps<"h2">) {
  return (
    // oxlint-disable-next-line jsx-a11y/heading-has-content -- Each caller gives it its words.
    <h2 className={cn("text-section wrap-anywhere lg:text-2xl", className)} {...props} />
  );
}

/** The page has a list for one product alone, under any kind of customer. */
function hasOneGuide(shelves: Academy["shelves"]): boolean {
  return shelves.flatMap((shelf) => shelf.guides).length === 1;
}

/** Where several products have a list, each one's name says enough, and it reads right in every language. */
async function getGuideTitle({ isOnly, product }: { isOnly: boolean; product: string }) {
  const t = await getExtracted();

  if (!isOnly) {
    return product;
  }

  return t({
    description:
      "Over the numbered courses that teach one product to someone who has it. {product} is its name, like “Halden Pump”.",
    message: "How to use {product}",
    values: { product },
  });
}

const guideId = ({ product }: Guide) => `how-to-${product.slug}`;
const shelfId = (index: number) => `courses-${index + 1}`;

/** Where each part of the page is, in its order, for someone who knows what they came for. */
export async function AcademyPartLinks({ shelves }: Pick<Academy, "shelves">) {
  const t = await getExtracted();

  const isOnly = hasOneGuide(shelves);

  const groups = await Promise.all(
    shelves.map(async ({ courses, guides, title }, index) => {
      const lists = await Promise.all(
        guides.map(async (guide) => ({
          id: guideId(guide),
          title: await getGuideTitle({ isOnly, product: guide.product.name }),
        })),
      );

      const isNamed = title && courses.length > 0 && shelves.length > 1;
      return isNamed ? [{ id: shelfId(index), title }, ...lists] : lists;
    }),
  );

  const parts = groups.flat();

  return (
    parts.length > 1 && (
      <nav
        aria-label={t({
          description: "Names the links that jump to each group of courses on a company's page.",
          message: "On this page",
        })}
        className="flex flex-wrap justify-center gap-2 pt-2"
      >
        {parts.map(({ id, title }) => (
          <a
            className={buttonVariants({ size: "sm", variant: "outline" })}
            href={`#${id}`}
            key={id}
          >
            {title}
          </a>
        ))}
      </nav>
    )
  );
}

function ShelfCourses({
  children,
  color,
  courses,
  coursesPath,
  id,
  title,
}: Place & {
  /** The shelf's title, drawn. */
  children: ReactNode;
  courses: readonly BrandCourse[];
  id: string;
  title: string | null;
}) {
  return (
    <section aria-label={title ?? undefined} className="flex scroll-mt-6 flex-col gap-6" id={id}>
      {children}
      <ul className={COURSE_GRID_CLASS}>
        {courses.map((course, index) => (
          <li className={cn(index === 0 && LEAD_COURSE_CLASS)} key={course.id}>
            <CourseCard
              color={color}
              course={course}
              href={toCourseHref({ course, coursesPath })}
              size={index === 0 ? "lead" : "small"}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

async function GuideSection({
  coursesPath,
  guide,
  isOnly,
  wide,
}: Pick<Place, "coursesPath"> & { guide: Guide; isOnly: boolean; wide: boolean }) {
  const id = guideId(guide);
  const title = await getGuideTitle({ isOnly, product: guide.product.name });

  return (
    <section aria-labelledby={`${id}-title`} className="flex scroll-mt-6 flex-col gap-5" id={id}>
      <PartTitle id={`${id}-title`}>{title}</PartTitle>
      <HowToList
        className={cn(wide && "lg:grid-cols-2")}
        courses={guide.courses}
        coursesPath={coursesPath}
      />
    </section>
  );
}

function Guides({
  coursesPath,
  guides,
  isOnly,
}: Pick<Place, "coursesPath"> & { guides: readonly Guide[]; isOnly: boolean }) {
  return (
    <div className={cn("grid gap-10", guides.length > 1 && "lg:grid-cols-2")}>
      {guides.map((guide) => (
        <GuideSection
          coursesPath={coursesPath}
          guide={guide}
          isOnly={isOnly}
          key={guide.product.id}
          wide={guides.length === 1}
        />
      ))}
    </div>
  );
}

async function FirstCourses({
  color,
  courses,
  coursesPath,
}: Place & { courses: readonly BrandCourse[] }) {
  const t = await getExtracted();

  return (
    <section className="flex flex-col gap-6">
      <PartTitle>
        {t({
          description:
            "Over the first courses for people who just got one of a company's products, one card for each.",
          message: "Get started",
        })}
      </PartTitle>
      <CourseCards color={color} courses={courses} coursesPath={coursesPath} namesProduct />
    </section>
  );
}

/**
 * A company's courses for each kind of customer, each followed by how to use what they have, then
 * the first courses: the parts of its page, in order.
 */
export function listAcademyParts({
  academy: { firstCourses, shelves },
  arriving = false,
  ...place
}: Place & {
  academy: Academy;
  /** More of them are being written, so what's shown must not change under someone's finger. */
  arriving?: boolean;
}): { content: ReactNode; id: string }[] {
  const isOnly = hasOneGuide(shelves);

  const parts = shelves.flatMap(({ courses, guides, id, title }, index) => {
    // One kind of customer needs no name: the page is all for them.
    const shown = shelves.length > 1 ? title : null;

    return [
      courses.length > 0 && {
        content: (
          <ShelfCourses {...place} courses={courses} id={shelfId(index)} title={shown}>
            <KeepFirst arriving={arriving}>{shown && <PartTitle>{shown}</PartTitle>}</KeepFirst>
          </ShelfCourses>
        ),
        id,
      },
      guides.length > 0 && {
        content: (
          <KeepFirst arriving={arriving}>
            <Guides coursesPath={place.coursesPath} guides={guides} isOnly={isOnly} />
          </KeepFirst>
        ),
        id: `${id}-guides`,
      },
    ];
  });

  return [
    ...parts,
    firstCourses.length > 0 && {
      content: <FirstCourses {...place} courses={firstCourses} />,
      id: "first-courses",
    },
  ].filter((part) => part !== false);
}
