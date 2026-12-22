"use client";

import { publishChangeAction } from "@/lib/dashboard/change-actions";
import { type CompanyJobDetail } from "@zoonk/core/brands/openings/get-company-job";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { isWebUrl } from "@zoonk/utils/web-url";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TextField } from "../text-field";
import { usePublish } from "../use-publish";
import { toWebAddress } from "./web-address";

const MAX_TITLE = 160;
const MAX_PLACE = 120;
const MAX_ADDRESS = 2000;

type Words = { applyUrl: string; place: string; team: string; title: string };

function toWords(job?: CompanyJobDetail): Words {
  return {
    applyUrl: job?.applyUrl ?? "",
    place: job?.place ?? "",
    team: job?.team ?? "",
    title: job?.title ?? "",
  };
}

function clean({ applyUrl, place, team, title }: Words): Words {
  return {
    applyUrl: toWebAddress(applyUrl),
    place: place.trim(),
    team: team.trim(),
    title: title.trim(),
  };
}

/** Only what differs from what's live, so nobody else's edit is written over. An emptied line goes. */
function findEdits(words: Words, saved: Words) {
  return {
    ...(words.applyUrl !== saved.applyUrl && { applyUrl: words.applyUrl }),
    ...(words.place !== saved.place && { place: words.place || null }),
    ...(words.team !== saved.team && { team: words.team || null }),
    ...(words.title !== saved.title && { title: words.title }),
  };
}

function toChange({ job, words }: { job?: CompanyJobDetail; words: Words }) {
  const { applyUrl, place, team, title } = words;

  return job
    ? { id: job.id, model: "BrandOpening", set: findEdits(words, toWords(job)) }
    : {
        create: { applyUrl, title, ...(place && { place }), ...(team && { team }) },
        model: "BrandOpening",
      };
}

/** A job someone on the team adds, or the words of one that's already there. */
export function JobForm({ job }: { job?: CompanyJobDetail }) {
  const t = useExtracted();
  const router = useRouter();
  const { publish, publishing } = usePublish();
  const [draft, setDraft] = useState(() => toWords(job));
  const words = clean(draft);
  const edit = (change: Partial<Words>) => setDraft((current) => ({ ...current, ...change }));

  const isComplete = words.title !== "" && isWebUrl(words.applyUrl);
  const isChanged = !job || Object.keys(findEdits(words, toWords(job))).length > 0;

  return (
    <form
      className="flex flex-col gap-7"
      onSubmit={(event) => {
        event.preventDefault();

        if (isComplete && isChanged && !publishing) {
          publish({
            message: job ? t("The job is updated") : t("The job is on your page"),
            onPublished: () => router.push(job ? `/dashboard/jobs/${job.id}` : "/dashboard/jobs"),
            save: () => publishChangeAction(toChange({ job, words })),
          });
        }
      }}
    >
      <TextField
        label={t({ description: "The name of a job, such as “Designer”.", message: "Job title" })}
        maxLength={MAX_TITLE}
        onChange={(title) => edit({ title })}
        value={draft.title}
      />
      <TextField
        isAddress
        label={t("Where people apply")}
        maxLength={MAX_ADDRESS}
        onChange={(applyUrl) => edit({ applyUrl })}
        placeholder="example.com/careers/designer"
        value={draft.applyUrl}
      />
      <TextField
        label={t({
          description: "A field a person can leave empty: where a job is.",
          message: "Place (optional)",
        })}
        maxLength={MAX_PLACE}
        onChange={(place) => edit({ place })}
        value={draft.place}
      />
      <TextField
        label={t({
          description: "A field a person can leave empty: the team a job is in.",
          message: "Team (optional)",
        })}
        maxLength={MAX_PLACE}
        onChange={(team) => edit({ team })}
        value={draft.team}
      />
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
