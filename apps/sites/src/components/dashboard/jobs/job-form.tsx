"use client";

import { type CompanyJobDetail } from "@zoonk/core/brands/openings/get-company-job";
import { publishChangeAction, publishEditAction } from "@zoonk/dashboard/changes/change-actions";
import { useDraft } from "@zoonk/dashboard/changes/use-draft";
import { usePublish } from "@zoonk/dashboard/changes/use-publish";
import { TextField } from "@zoonk/dashboard/page/text-field";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { isWebUrl } from "@zoonk/utils/web-url";
import { useExtracted } from "next-intl";
import { toWebAddress } from "./web-address";

const MAX_TITLE = 160;
const MAX_PLACE = 120;
const MAX_ADDRESS = 2000;

type Words = { applyUrl: string; place: string | null; team: string | null; title: string };

/** An emptied line goes. */
function clean({ applyUrl, place, team, title }: Words): Words {
  return {
    applyUrl: toWebAddress(applyUrl),
    place: place?.trim() || null,
    team: team?.trim() || null,
    title: title.trim(),
  };
}

const NO_WORDS: Words = { applyUrl: "", place: null, team: null, title: "" };

function toWords({ applyUrl, place, team, title }: CompanyJobDetail): Words {
  return { applyUrl, place, team, title };
}

/** A job someone on the team adds, or the words of one that's already there. */
export function JobForm({ job }: { job?: CompanyJobDetail }) {
  const t = useExtracted();
  const router = useRouter();
  const { publish, publishing } = usePublish();
  const saved = job ? toWords(job) : NO_WORDS;
  const { edit, isTheirs, keep, set, takeTheirs, was, words } = useDraft<Words>({ clean, saved });
  const isChanged = Object.keys(set).length > 0;
  const isComplete = words.title.trim() !== "" && isWebUrl(toWebAddress(words.applyUrl));

  const toTheirs = (field: keyof Words) =>
    isTheirs(field) && { onTake: () => takeTheirs(field), words: saved[field] };

  return (
    <form
      className="flex flex-col gap-7"
      onSubmit={(event) => {
        event.preventDefault();

        if (isComplete && isChanged && !publishing) {
          publish({
            message: job ? t("The job is updated") : t("The job is on your page"),
            onPublished: (kept) => {
              if (kept.length > 0) {
                keep(kept);
              } else {
                router.push(job ? `/dashboard/jobs/${job.id}` : "/dashboard/jobs");
              }
            },
            save: () =>
              job
                ? publishEditAction({ id: job.id, model: "BrandOpening", set, was })
                : publishChangeAction({ create: set, model: "BrandOpening" }),
          });
        }
      }}
    >
      <fieldset className="contents" disabled={publishing}>
        <TextField
          label={t({ description: "The name of a job, such as “Designer”.", message: "Job title" })}
          maxLength={MAX_TITLE}
          onChange={(title) => edit({ title })}
          theirs={toTheirs("title")}
          value={words.title}
        />
        <TextField
          isAddress
          label={t("Where people apply")}
          maxLength={MAX_ADDRESS}
          onChange={(applyUrl) => edit({ applyUrl })}
          placeholder="example.com/careers/designer"
          theirs={toTheirs("applyUrl")}
          value={words.applyUrl}
        />
        <TextField
          label={t({
            description: "A field a person can leave empty: where a job is.",
            message: "Place (optional)",
          })}
          maxLength={MAX_PLACE}
          onChange={(place) => edit({ place })}
          theirs={toTheirs("place")}
          value={words.place ?? ""}
        />
        <TextField
          label={t({
            description: "A field a person can leave empty: the team a job is in.",
            message: "Team (optional)",
          })}
          maxLength={MAX_PLACE}
          onChange={(team) => edit({ team })}
          theirs={toTheirs("team")}
          value={words.team ?? ""}
        />
      </fieldset>
      <BottomBar>
        <BottomBarActions>
          <EnterButton
            busy={publishing}
            className="w-full lg:w-auto"
            disabled={!isComplete || !isChanged}
            size="lg"
            type="submit"
          >
            {job
              ? t({ description: "Puts an edit live on a company's page.", message: "Publish" })
              : t("Add job")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </form>
  );
}
