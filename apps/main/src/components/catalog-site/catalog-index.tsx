import { Cell } from "@/components/marketing/feature-cells";
import { em } from "@/components/marketing/index-hero";
import { getFeatureNames } from "@/components/marketing/marketing-names";
import { MapPicture, Plate, Statement } from "@/components/marketing/site-pieces";
import { GoalForm } from "@/components/public/goal-form";
import { JsonLd } from "@/components/public/json-ld";
import { PublicPage } from "@/components/public/public-page";
import { SiteClosing } from "@/components/public/site-closing";
import { StartFreeNote } from "@/components/public/start-free-note";
import { getAppLocale } from "@/i18n/locale";
import { Link, getPathname } from "@/i18n/navigation";
import { getCategories, getCategoryTitles } from "@/lib/categories/category";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getFeatureHref } from "@/lib/public/marketing-pages";
import { breadcrumbJsonLd, itemListJsonLd } from "@/lib/public/structured-data";
import { countCatalogCourses } from "@zoonk/core/courses/count-catalog-courses";
import { type CourseCategory } from "@zoonk/utils/categories";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { type CourseCardData, getCatalogCards } from "./catalog-courses";
import { CatalogHero, type Crumb } from "./catalog-hero";
import { CatalogList } from "./catalog-list";
import { CatalogTree, type CatalogTreeNode } from "./catalog-tree";
import { getSubjectGoal } from "./subject-goals";
import "@/components/public/public-site.css";
import "@/components/public/public-site-solutions.css";
import "@/components/public/public-catalog.css";

const GOAL_FORM_ID = "catalog-goal";

const bold = (chunks: ReactNode) => <b>{chunks}</b>;
const GOAL_NOTE_ID = "catalog-goal-note";
const TREE_NODES = 6;

/**
 * The tree's courses: on Explore the first course of each of the six biggest subjects, so the tree
 * shows the catalog's range; on a subject page its first six.
 */
function pickTreeCourses({
  cards,
  category,
  counts,
}: {
  cards: readonly CourseCardData[];
  category?: CourseCategory;
  counts: Readonly<Record<string, number>>;
}): CourseCardData[] {
  if (category) {
    return cards.slice(0, TREE_NODES);
  }

  const subjects = Object.entries(counts)
    .toSorted(([, one], [, other]) => other - one)
    .map(([subject]) => subject);

  return subjects
    .map((subject) => cards.find((card) => card.subject === subject))
    .filter((card) => card !== undefined)
    .slice(0, TREE_NODES);
}

/** The subjects beside the list, each with its count; the open one has the cobalt node. */
async function SubjectRail({
  category,
  counts,
  total,
}: {
  category?: CourseCategory;
  counts: Readonly<Record<string, number>>;
  total: number;
}) {
  const [t, categories, locale] = await Promise.all([
    getExtracted(),
    getCategories(),
    getAppLocale(),
  ]);

  const subjects = categories
    .filter((subject) => (counts[subject.key] ?? 0) > 0 || subject.key === category)
    .toSorted((one, other) => one.label.localeCompare(other.label, locale));

  return (
    <nav aria-label={t("Course categories")} className="st-rail">
      <Link aria-current={category ? undefined : "page"} className="st-rail-row" href="/courses">
        <span>{t("All courses")}</span>
        <span className="st-rail-count">{total}</span>
      </Link>

      {subjects.map((subject) => (
        <Link
          aria-current={subject.key === category ? "page" : undefined}
          className="st-rail-row"
          href={`/courses/${subject.key}`}
          key={subject.key}
        >
          <span>{subject.label}</span>
          <span className="st-rail-count">{counts[subject.key] ?? 0}</span>
        </Link>
      ))}
    </nav>
  );
}

/** A subject with no course yet: the goal box above answers, since a plan doesn't need a course. */
async function NoCourses() {
  const t = await getExtracted();

  return (
    <div className="st-nomatch">
      <h3 className="st-nomatch-title st-trim">{t("No courses here yet")}</h3>
      <p className="st-lead st-nomatch-lead st-trim">
        {t({
          description:
            "Under “No courses here yet” on a list of courses with nothing in it. “The box above” is the goal box at the top of the same page, where the visitor types what they want to learn and presses “Build my plan”.",
          message: "Write what you want to learn in the box above, and we’ll build a plan for it.",
        })}
      </p>
    </div>
  );
}

/**
 * What every course has, each a link to its feature. On Explore each shows a real screen from a
 * different course; a subject's page shows none, since those courses are about other subjects.
 */
async function EveryCourse({ pictured }: { pictured: boolean }) {
  const [t, names] = await Promise.all([getExtracted(), getFeatureNames()]);

  return (
    <section aria-labelledby="every-course" className="st-sec st-wrap">
      <h2 className="st-h2 st-trim" id="every-course">
        {t("In every course")}
      </h2>

      <div className="st-cells st-every">
        <Cell
          href={getFeatureHref("short-lessons")}
          name={names["short-lessons"].name}
          span="third"
          what={names["short-lessons"].line}
        >
          {pictured && (
            <Plate
              alt={t("A question explained step by step, as a short lesson.")}
              name="featuresWorked"
            />
          )}
        </Cell>
        <Cell
          href={getFeatureHref("personal-tutor")}
          name={names["personal-tutor"].name}
          span="third"
          what={names["personal-tutor"].line}
        >
          {pictured && (
            <Plate
              alt={t("The personal tutor answering a question about the exercise on screen.")}
              name="featuresTutor"
            />
          )}
        </Cell>
        <Cell
          href={getFeatureHref("mind-maps")}
          name={names["mind-maps"].name}
          span="third"
          what={names["mind-maps"].line}
        >
          {pictured && (
            <div className="st-plate st-plate-map">
              <MapPicture
                alt={t("A mind map of how small an atom is, a whole lesson on one page.")}
                id="atom"
              />
            </div>
          )}
        </Cell>
      </div>
    </section>
  );
}

/**
 * Explore courses and each subject's page: the goal box with real courses hanging from it, then the
 * catalog as examples of what a plan can be, the pain in one statement, what every course has, and
 * the box again.
 */
export async function CatalogIndexPage({ category }: { category?: CourseCategory }) {
  const locale = await getAppLocale();

  const [t, cards, counts, titles, goals, subjectGoal, categories] = await Promise.all([
    getExtracted(),
    getCatalogCards({ category, language: locale }),
    countCatalogCourses({ language: locale }),
    getCategoryTitles(),
    getExampleGoals(),
    category ? getSubjectGoal(category) : null,
    getCategories(),
  ]);

  const courseCounts: Record<string, number> = Object.fromEntries(
    counts.categories.map((item) => [item.category, item.courseCount]),
  );

  const subjectLabel = category
    ? categories.find((subject) => subject.key === category)?.label
    : undefined;

  const treeCourses = pickTreeCourses({ cards, category, counts: courseCounts });
  const href = category ? (`/courses/${category}` as const) : "/courses";
  const url = getLocalizedUrl({ href, language: locale });
  const coursesUrl = getLocalizedUrl({ href: "/courses", language: locale });

  const crumbs: Crumb[] =
    category && subjectLabel
      ? [{ href: "/courses", label: t("Courses") }, { label: subjectLabel }]
      : [{ label: t("Courses") }];

  const nodes: CatalogTreeNode[] = treeCourses.map((card) => ({
    href: card.href,
    id: card.id,
    kind: category ? undefined : (card.subjectName ?? undefined),
    words: card.title,
  }));

  return (
    <PublicPage
      closing={<SiteClosing example={subjectGoal ?? goals["learn-anything"]} mood="think" />}
      ownStart
      pathname={href}
      rootClassName="[&:lang(ja)]:[word-break:auto-phrase]"
    >
      <JsonLd
        items={[
          itemListJsonLd({
            items: cards.map((card) => ({
              name: card.title,
              url: getLocalizedUrl({ href: card.href, language: locale }),
            })),
            name: category ? (titles[category] ?? "") : t("Courses"),
            url,
          }),
          ...(category && subjectLabel
            ? [
                breadcrumbJsonLd([
                  { name: t("Courses"), url: coursesUrl },
                  { name: subjectLabel, url },
                ]),
              ]
            : []),
        ]}
      />

      <CatalogHero
        crumbs={crumbs}
        id="catalog-title"
        lead={
          category
            ? null
            : t(
                "The courses below are examples. Say what you want to learn and we build a plan for it, starting from what you already know.",
              )
        }
        title={
          category
            ? titles[category]
            : t.rich({
                description:
                  "Explore courses' headline. <em> marks the one highlighted word, drawn in the accent color.",
                message: "A course for <em>anything</em> you want to learn.",
                values: { em },
              })
        }
      >
        <GoalForm
          action={getPathname({ href: "/start", locale })}
          example={subjectGoal ?? goals["language-learning"]}
          id={GOAL_FORM_ID}
          noteId={GOAL_NOTE_ID}
        />

        {nodes.length > 1 ? (
          <CatalogTree
            active={0}
            label={t("Example courses")}
            nodes={nodes}
            note={<StartFreeNote />}
            noteId={GOAL_NOTE_ID}
          />
        ) : (
          <p className="st-note st-chero-note" id={GOAL_NOTE_ID}>
            <StartFreeNote />
          </p>
        )}
      </CatalogHero>

      <section aria-labelledby="catalog-courses" className="st-sec st-wrap">
        {cards.length > 0 ? (
          <CatalogList
            courses={cards}
            example={subjectGoal ?? goals["learn-anything"]}
            goalAction={getPathname({ href: "/start", locale })}
            goalFormId={GOAL_FORM_ID}
            heading={
              <h2 className="st-h2 st-trim" id="catalog-courses">
                {t("Example courses")}
              </h2>
            }
            rail={<SubjectRail category={category} counts={courseCounts} total={counts.total} />}
            showSubject={!category}
          />
        ) : (
          <>
            <div className="st-cathead">
              <h2 className="st-h2 st-trim" id="catalog-courses">
                {t("Example courses")}
              </h2>
            </div>
            <div className="st-cat">
              <SubjectRail category={category} counts={courseCounts} total={counts.total} />
              <div className="st-list">
                <NoCourses />
              </div>
            </div>
          </>
        )}
      </section>

      <Statement>
        {t.rich({
          description:
            "A two-tone statement: <b> marks the sentences drawn in full ink, the rest is lighter. Keep the first <b> as its own sentence.",
          message:
            "<b>Most courses start everyone at lesson one.</b> You sit through what you already know to reach the part you came for. <b>Your plan skips it.</b>",
          values: { b: bold },
        })}
      </Statement>

      <EveryCourse pictured={!category} />
    </PublicPage>
  );
}
