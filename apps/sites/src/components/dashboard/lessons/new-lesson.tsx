"use client";

import { startLessonDraftAction } from "@/lib/dashboard/lesson-actions";
import {
  type DraftScreen,
  type LessonDraft,
  type LessonKind,
} from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { newScreen } from "@zoonk/editor/page-lesson/new-screen";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { FilmIt } from "./drafted/film-it";
import { FromMaterial } from "./drafted/from-material";
import { KindPicture } from "./kind-picture";
import { leaveFiles } from "./picked-files";
import { PicturesStep } from "./pictures-step";
import { StepBack } from "./step-back";

type Product = { id: string; imageUrl: string | null; name: string };

const STEP_PARAM = "step";

const STEPS = ["kind", "title", "product", "pictures"] as const;
const DRAFTED_STEPS = ["film", "material"] as const;
type Step = (typeof DRAFTED_STEPS | typeof STEPS)[number];

/** Each question is a step of its own in the browser's history, so Back goes to the one before. */
function useStep(steps: readonly Step[]) {
  const params = useSearchParams();

  const step =
    [...steps, ...DRAFTED_STEPS].find((name) => name === params.get(STEP_PARAM)) ??
    steps[0] ??
    "kind";

  const goTo = (name: Step) => {
    const next = new URLSearchParams(params);
    next.set(STEP_PARAM, name);
    globalThis.history.pushState(null, "", `?${next}`);
  };

  return { goOn: () => goTo(steps[steps.indexOf(step) + 1] ?? step), goTo, step };
}

const PRESS_CLASS =
  "press focus-visible:ring-ring/50 hover:bg-muted/50 flex w-full items-center gap-4 rounded-xl border p-3 text-start outline-none [--press-scale:0.99] focus-visible:ring-3 sm:flex-col sm:items-stretch sm:pb-4";

type PickedKind = LessonKind | "course";

function KindStep({ onPick }: { onPick: (kind: PickedKind) => void }) {
  const t = useExtracted();

  const kinds: { detail: string; kind: PickedKind; name: string }[] = [
    {
      detail: t("A problem they have, and your product solving it"),
      kind: "why",
      name: t({
        description: "One of two kinds of lesson: why a company's product is worth it.",
        message: "See why it’s worth it",
      }),
    },
    {
      detail: t("One task, step by step"),
      kind: "howTo",
      name: t({
        description: "One of two kinds of lesson: how to do one thing with a company's product.",
        message: "Do something with it",
      }),
    },
    {
      detail: t({
        description: "Under “Get good at it”: what a course is.",
        message: "A course: lessons that build one thing",
      }),
      kind: "course",
      name: t({
        description:
          "Beside “See why it’s worth it” and “Do something with it”: a course on a company's product, which leaves people good at using it.",
        message: "Get good at it",
      }),
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {kinds.map(({ detail, kind, name }) => (
        <button className={PRESS_CLASS} key={kind} onClick={() => onPick(kind)} type="button">
          <KindPicture isSmall kind={kind} />
          <span className="flex min-w-0 flex-1 flex-col gap-1 sm:px-1">
            <span className="text-base font-semibold">{name}</span>
            <span className="text-muted-foreground text-sm">{detail}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

function TitleStep({
  kind,
  onChange,
  onDone,
  title,
}: {
  kind: LessonKind;
  onChange: (title: string) => void;
  onDone: () => void;
  title: string;
}) {
  const t = useExtracted();

  const example =
    kind === "why"
      ? t({
          description:
            "Example of the name of a lesson that sells an invoicing product: a problem its customers know.",
          message: "Get paid without chasing anyone",
        })
      : t({
          description: "Example of the name of a lesson on how to do one thing with a product.",
          message: "Send your first invoice",
        });

  return (
    <>
      <Textarea
        aria-label={t({ description: "The name of a lesson.", message: "Name of the lesson" })}
        autoComplete="off"
        autoFocus
        className="text-lg"
        maxLength={PAGE_LESSON_LIMITS.title}
        onChange={(event) => onChange(event.target.value.replaceAll("\n", " "))}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();

            if (title.trim() !== "") {
              onDone();
            }
          }
        }}
        placeholder={example}
        rows={2}
        value={title}
      />
      <BottomBar>
        <BottomBarActions>
          <EnterButton disabled={title.trim() === ""} onClick={onDone}>
            {t("Continue")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}

function ProductStep({
  onPick,
  products,
}: {
  onPick: (id: string) => void;
  products: readonly Product[];
}) {
  return (
    <ListGroup>
      {products.map(({ id, imageUrl, name }) => (
        <ListRowButton key={id} onClick={() => onPick(id)}>
          <ListRowLeading>
            <ProductMark className="size-6" image={imageUrl} name={name} />
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{name}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      ))}
    </ListGroup>
  );
}

const NEW_ACTION: LessonDraft["action"] = { label: "", url: "" };

export function NewLesson({
  asked,
  isFree,
  language,
  products,
}: {
  asked: { id: string; title: string } | null;
  /** The company has no plan, so this is the one lesson it makes for nothing. */
  isFree: boolean;
  language: string;
  products: readonly Product[];
}) {
  const t = useExtracted();
  const router = useRouter();
  const [kind, setKind] = useState<LessonKind | null>(null);
  const [title, setTitle] = useState(asked?.title.slice(0, PAGE_LESSON_LIMITS.title) ?? "");
  const [productId, setProductId] = useState(products.length === 1 ? products[0]?.id : undefined);
  const [isStarting, setIsStarting] = useState(false);

  const steps = STEPS.filter((name) => name !== "product" || products.length > 1);
  const { goOn, goTo, step: asks } = useStep(steps);
  // Opened again at a later question, there are no answers to the ones before it.
  const step = kind ? asks : "kind";

  async function start(files: File[], screens: DraftScreen[] = []) {
    if (!kind) {
      return;
    }

    setIsStarting(true);
    const id = crypto.randomUUID();

    const draft: LessonDraft = {
      action: NEW_ACTION,
      cover: null,
      kind,
      language,
      problemId: asked?.id ?? null,
      productId: productId ?? null,
      screens,
      title: title.trim(),
    };

    const { data } = await safeAsync(() => noteAppWrite(startLessonDraftAction({ draft, id })));

    if (data?.status === "started") {
      leaveFiles(id, files);
      router.replace(`/dashboard/lessons/${id}`);
      return;
    }

    setIsStarting(false);

    showErrorToast(
      data?.status === "subscriptionNeeded"
        ? t("Subscribe to write and change lessons.")
        : t("That didn’t work. Try again."),
    );
  }

  const place = {
    language,
    problemId: asked?.id ?? null,
    productId: productId ?? null,
    title: title.trim(),
  };

  const questions: Record<Step, string> = {
    film: t("Film it once"),
    kind: t("What should people get from it?"),
    material: t("What do we write it from?"),
    pictures: kind === "why" ? t("Show your product doing it") : t("Show it being done"),
    product: t("Which product?"),
    title: kind === "why" ? t("What will be better for them?") : t("What will they be able to do?"),
  };

  return (
    <PlaceChildPage
      back={step === "kind" ? { href: "/dashboard/courses", label: t("Courses") } : <StepBack />}
      measure="column"
      title={questions[step]}
    >
      {step === "kind" && (
        <KindStep
          onPick={(picked) => {
            if (picked === "course") {
              router.push("/dashboard/courses/new");
              return;
            }

            setKind(picked);
            goOn();
          }}
        />
      )}
      {step === "title" && kind && (
        <TitleStep kind={kind} onChange={setTitle} onDone={goOn} title={title} />
      )}
      {step === "product" && (
        <ProductStep
          onPick={(id) => {
            setProductId(id);
            goOn();
          }}
          products={products}
        />
      )}
      {step === "pictures" && kind && (
        <PicturesStep
          busy={isStarting}
          isFree={isFree}
          kind={kind}
          onCode={() => void start([], [newScreen("terminal")])}
          onDrafted={goTo}
          onFiles={(files) => void start(files)}
        />
      )}
      {step === "film" && <FilmIt isFree={isFree} place={place} />}
      {step === "material" && <FromMaterial isFree={isFree} place={place} />}
    </PlaceChildPage>
  );
}
