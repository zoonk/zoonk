"use client";

import { publishChangeAction, publishEditsAction } from "@/lib/dashboard/change-actions";
import { type CompanyJobDetail } from "@zoonk/core/brands/openings/get-company-job";
import { TheirChange } from "@zoonk/editor/changes/their-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { isSameList } from "@zoonk/utils/same-list";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { flushSync } from "react-dom";
import { useDraft } from "../use-draft";
import { usePublish } from "../use-publish";
import { JobFactRows } from "./job-fact-rows";
import { JobLines } from "./job-lines";
import { type JobSection, type JobWords, NEW_JOB, cleanJob, toJobWords } from "./job-words";
import { TaughtIn } from "./taught-in";
import { isApplyAddress } from "./web-address";

const NO_COURSES: readonly { id: string; title: string }[] = [];
const SECTIONS = ["about", "does", "asks", "plus", "offers", "steps", "company"] as const;

function useSectionTitles(): Record<JobSection, string> {
  const t = useExtracted();

  return {
    about: t("About the job"),
    asks: t({
      description:
        "[job-asks-company] Over what a company asks of whoever takes its job, read by the company.",
      id: "jobAsksCompany",
      message: "You ask for",
    }),
    company: t({
      description: "Over what a company says of itself, at the end of its job.",
      message: "About the company",
    }),
    does: t({
      description: "Over the work of a company's job, read by the company.",
      message: "What they’ll do",
    }),
    offers: t({
      description: "Over what a company gives whoever takes its job, read by the company.",
      message: "What they get",
    }),
    plus: t({
      description: "Over what helps to get a job and isn't required.",
      message: "Nice to have",
    }),
    steps: t({
      description: "Over the steps a company takes to hire someone, in order.",
      message: "How hiring works",
    }),
  };
}

/** What teaches each requirement, apart from its words: a line has to be live before a course is tied to it. */
function useTaught(lessons: CompanyJobDetail["lessons"]) {
  const [draft, setDraft] = useState<Record<string, string[]>>({});

  const edits = Object.entries(draft).flatMap(([line, courseIds]) => {
    const saved = lessons[line];

    return saved && !isSameList(saved.courseIds.toSorted(), courseIds.toSorted())
      ? [
          {
            id: saved.lineId,
            model: "OpeningLine",
            setCourses: courseIds,
            was: { setCourses: saved.courseIds },
          },
        ]
      : [];
  });

  return {
    clear: () => setDraft({}),
    courseIdsOf: (line: string) => draft[line] ?? lessons[line]?.courseIds ?? [],
    edits,
    set: (line: string, courseIds: string[]) =>
      setDraft((current) => ({ ...current, [line]: courseIds })),
  };
}

/**
 * A job as its company keeps it: its facts, then its posting line by line, in the order people read
 * it. The page is its own form, and nothing is live before Publish.
 */
export function JobEditor({
  actions,
  children,
  courses = NO_COURSES,
  job,
}: {
  actions?: React.ReactNode;
  /** Beside the posting, such as who prepares for it. */
  children?: React.ReactNode;
  courses?: readonly { id: string; title: string }[];
  /** Left out for a new one. */
  job?: CompanyJobDetail;
}) {
  const t = useExtracted();
  const router = useRouter();
  const formId = useId();
  const fieldIds = { applyUrl: `${formId}-address`, title: `${formId}-title` };
  const titles = useSectionTitles();
  const { publish, publishing } = usePublish();
  const saved = job ? toJobWords(job) : NEW_JOB;

  const { edit, isTheirs, keep, ready, set, takeTheirs, was, words } = useDraft<JobWords>({
    clean: cleanJob,
    saved,
  });

  const [open, setOpen] = useState<{ line: number; section: JobSection } | null>(null);
  const taught = useTaught(job?.lessons ?? {});

  const isChanged = Object.keys(set).length > 0 || taught.edits.length > 0;
  const missing = ready.title === "" ? "title" : !isApplyAddress(words.applyUrl) && "applyUrl";
  /** Set once someone presses with something missing, which its field then says. */
  const [asked, setAsked] = useState(false);

  const noteOf = (...fields: (keyof JobWords)[]) => {
    const theirs = fields.filter((field) => isTheirs(field));

    return (
      theirs.length > 0 && (
        <TheirChange onTake={() => theirs.forEach((field) => takeTheirs(field))} />
      )
    );
  };

  const submit = () => {
    if (!isChanged || publishing) {
      return;
    }

    if (missing) {
      flushSync(() => setAsked(true));
      document.querySelector<HTMLElement>(`#${CSS.escape(fieldIds[missing])}`)?.focus();
      return;
    }

    setOpen(null);

    const added = {
      create: Object.fromEntries(Object.entries(set).filter(([, value]) => value !== null)),
      model: "BrandOpening",
    };

    publish({
      message: job ? t("The job is updated") : t("The job is on your page"),
      onPublished: (kept) => {
        keep(kept);
        taught.clear();

        if (!job) {
          router.push("/dashboard/jobs");
        }
      },
      save: (keyOf) =>
        job
          ? publishEditsAction([
              ...(Object.keys(set).length > 0
                ? [{ id: job.id, model: "BrandOpening", set, was }]
                : []),
              ...taught.edits,
            ])
          : publishChangeAction(added, keyOf(added)),
    });
  };

  return (
    <PlaceChildPage
      actions={actions}
      back={{ href: "/dashboard/jobs", label: t("Jobs") }}
      bar={
        <BottomBar>
          <BottomBarActions>
            <EnterButton
              busy={publishing}
              className="w-full lg:w-auto"
              disabled={!isChanged}
              form={formId}
              size="lg"
              type="submit"
            >
              {job
                ? t({ description: "Puts an edit live on a company's page.", message: "Publish" })
                : t("Add job")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      title={job?.title ?? t("Add a job")}
    >
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,var(--container-form))_17rem] lg:justify-between lg:gap-16">
        <form
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <fieldset className="flex min-w-0 flex-col gap-10" disabled={publishing}>
            <JobFactRows
              asked={asked}
              edit={edit}
              ids={fieldIds}
              isNew={!job}
              noteOf={noteOf}
              words={words}
            />
            {SECTIONS.map((section) => (
              <JobLines
                countLessons={(line) => job?.lessons[line]?.count ?? 0}
                isParagraph={section === "about" || section === "company"}
                key={section}
                lines={words[section]}
                note={noteOf(section)}
                onChange={(lines) => edit({ [section]: lines })}
                onOpen={(line) => setOpen(line === null ? null : { line, section })}
                open={open?.section === section ? open.line : null}
                renderOpen={(line) =>
                  job?.lessons[line] &&
                  courses.length > 0 && (
                    <TaughtIn
                      courseIds={taught.courseIdsOf(line)}
                      courses={courses}
                      onChange={(courseIds) => taught.set(line, courseIds)}
                    />
                  )
                }
                title={titles[section]}
              />
            ))}
          </fieldset>
        </form>
        {children}
      </div>
    </PlaceChildPage>
  );
}
