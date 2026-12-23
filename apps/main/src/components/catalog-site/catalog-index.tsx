import { HeroGoal } from "@/components/marketing/hero-goal";
import { IdeaSection } from "@/components/marketing/idea-section";
import { getFeatureNames } from "@/components/marketing/marketing-names";
import { Cast, Piece, Prop } from "@/components/marketing/poster-art";
import { PublicPage } from "@/components/public/public-page";
import { SiteClosing } from "@/components/public/site-closing";
import { getCategories, getCategoryTitles } from "@/lib/categories/category";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { breadcrumbJsonLd, itemListJsonLd } from "@/lib/public/structured-data";
import { countCatalogCourses } from "@zoonk/core/courses/count-catalog-courses";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link, getPathname } from "@zoonk/learner-web/i18n/navigation";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { CenterHero, SplitHero } from "@zoonk/ui/components/poster-hero";
import { type CourseCategory } from "@zoonk/utils/categories";
import { getExtracted } from "next-intl/server";
import { getCatalogCards } from "./catalog-courses";
import { CatalogList } from "./catalog-list";
import { CourseArt } from "./course-art";
import { SubjectChips } from "./subject-chips";
import { getSubjectGoal } from "./subject-goals";
import { TwoToneName } from "./two-tone-name";
import "@/components/public/public-site.css";
import "@/components/public/public-catalog.css";

/** Explore's first screen: course objects lying around the goal box. */
async function ExploreHero({ example }: { example: string }) {
  const t = await getExtracted();

  return (
    <CenterHero
      behind={
        <Scene height={860} phone={270} width={1440}>
          <Prop
            eager
            at={[-40, 210, 170, -12]}
            name="american-sign-language"
            phone={[-6, 164, 96, -12]}
          />
          <Prop eager at={[1270, 200, 190, 10]} name="biology" phone={null} />
          <Prop eager at={[110, 500, 170, -10]} name="music" phone={[4, 20, 88, -10]} />
          <Prop eager at={[290, 590, 220, 6]} name="photography" phone={[118, 92, 124, 6]} />
          <Prop
            eager
            at={[545, 650, 170, -6]}
            name="software-engineering"
            phone={[252, 12, 104, -6]}
          />
          <Prop eager at={[755, 655, 180, 8]} name="law" phone={null} />
          <Prop
            eager
            at={[960, 590, 190, -5]}
            name="pour-over-coffee"
            phone={[282, 156, 104, -5]}
          />
          <Prop eager at={[1180, 620, 170, 8]} name="metallurgy" phone={null} />
        </Scene>
      }
      foot={300}
      height={860}
      title={t.rich({
        description:
          "Explore courses' headline: there is a course for whatever the visitor wants to learn. <em> marks the part on its own line.",
        message: "A course for anything <em>you want to learn.</em>",
        values: { em },
      })}
      tone="peach"
    >
      <HeroGoal example={example} />
    </CenterHero>
  );
}

/** A subject's first screen: its name and its box, beside the subject's own object. */
function SubjectHero({
  category,
  example,
  title,
}: {
  category: CourseCategory;
  example: string;
  title: string;
}) {
  return (
    <SplitHero
      scene={
        <div className="st-subject">
          <CourseArt
            course={{ imageUrl: null, targetLanguage: null }}
            eager
            sizes="(width < 64rem) 80vw, 560px"
            subject={category}
          />
        </div>
      }
      title={<TwoToneName name={title} />}
      tone="peach"
    >
      <HeroGoal example={example} />
    </SplitHero>
  );
}

/** The subjects over the list, each with its count. */
async function SubjectFilter({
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
    <SubjectChips label={t("Course categories")}>
      <Link aria-current={category ? undefined : "page"} className="st-chip" href="/courses">
        {t("All courses")}
        <span>{total}</span>
      </Link>

      {subjects.map((subject) => (
        <Link
          aria-current={subject.key === category ? "page" : undefined}
          className="st-chip"
          href={`/courses/${subject.key}`}
          key={subject.key}
        >
          {subject.label}
          <span>{counts[subject.key] ?? 0}</span>
        </Link>
      ))}
    </SubjectChips>
  );
}

/** A subject with no course yet: the goal box above answers, since a plan doesn't need a course. */
async function NoCourses() {
  const t = await getExtracted();

  return (
    <div className="st-nomatch">
      <h3 className="st-nomatch-title">{t("No courses here yet")}</h3>
      <p className="st-lead">
        {t({
          description:
            "Under “No courses here yet” on a list of courses with nothing in it. “The box above” is the goal box at the top of the same page, where the visitor types what they want to learn and presses “Build my plan”.",
          message: "Write what you want to learn in the box above, and we’ll build a plan for it.",
        })}
      </p>
    </div>
  );
}

/** What no list can show: a plan starts where the learner is. */
async function StartAfterSection() {
  const [t, names] = await Promise.all([getExtracted("marketing"), getFeatureNames()]);

  return (
    <IdeaSection
      flip={false}
      idea={{
        headline: t.rich({
          description:
            "On the list of courses: a plan starts after what the learner already knows. <em> marks the part on its own line.",
          message: "Start after <em>what you know.</em>",
          values: { em },
        }),
        id: "start-after",
        lead: t(
          "Most courses start everyone at lesson one. Your plan skips what you already know.",
        ),
        link: { name: names["skip-what-you-know"].name, slug: "skip-what-you-know" },
        scene: (
          <Scene height={680} phone={420}>
            <Piece
              alt={t("A passed test, with the lessons the plan now skips.")}
              at={[110, 120, 430, 4]}
              name="testOut"
              phone={[36, 30, 330, 3]}
            />
            <Cast at={[-50, 330, 270, -8]} layer={4} name="zu-cheer" phone={[-4, 240, 150, -8]} />
          </Scene>
        ),
        tone: "sky",
      }}
    />
  );
}

/**
 * Explore courses and each subject's page: the goal box, the catalog as examples of what a plan can
 * be, where a plan starts, and the box again for what isn't on the list.
 */
export async function CatalogIndexPage({ category }: { category?: CourseCategory }) {
  const locale = await getAppLocale();

  const [t, tMarketing, cards, counts, titles, goals, subjectGoal, categories] = await Promise.all([
    getExtracted(),
    getExtracted("marketing"),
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

  const href = category ? (`/courses/${category}` as const) : "/courses";
  const url = getLocalizedUrl({ href, language: locale });
  const coursesUrl = getLocalizedUrl({ href: "/courses", language: locale });

  return (
    <PublicPage
      closing={
        <SiteClosing
          example={subjectGoal ?? goals["learn-anything"]}
          mood="think"
          title={tMarketing.rich({
            description:
              "Under a list of example courses, over the box where a visitor types what they want to learn: a subject missing from the list works too. <em> marks the part on its own line.",
            message: "Not on the list? <em>Type it.</em>",
            values: { em },
          })}
        />
      }
      ownStart
      pathname={href}
      tone="peach"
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

      {category ? (
        <SubjectHero
          category={category}
          example={subjectGoal ?? goals["learn-anything"]}
          title={titles[category] ?? ""}
        />
      ) : (
        <ExploreHero example={goals["language-learning"]} />
      )}

      <Field aria-labelledby="catalog-courses" tone="paper">
        <div className="st-wrap st-room">
          <CatalogList
            courses={cards}
            empty={<NoCourses />}
            example={subjectGoal ?? goals["learn-anything"]}
            filter={
              <SubjectFilter category={category} counts={courseCounts} total={counts.total} />
            }
            goalAction={getPathname({ href: "/start", locale })}
            heading={<Headline id="catalog-courses">{t("Example courses")}</Headline>}
          />
        </div>
      </Field>

      <StartAfterSection />
    </PublicPage>
  );
}
