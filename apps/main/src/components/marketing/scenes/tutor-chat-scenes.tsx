import { ProductWindow } from "@/components/public/product-window";
import { cn } from "@zoonk/ui/lib/utils";
import { NotebookPenIcon, Undo2Icon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { Kind, SceneBody, SceneHead } from "./scene-kit";

function Bubble({ children, mine = false }: { children: ReactNode; mine?: boolean }) {
  return (
    <p
      className={cn(
        "max-w-[85%] rounded-2xl px-4 py-2.5 text-base leading-6",
        mine
          ? "bg-primary text-primary-foreground self-end rounded-br-md"
          : "bg-muted self-start rounded-bl-md",
      )}
    >
      {children}
    </p>
  );
}

async function TutorChatCard({
  about,
  answer,
  asked,
  followUp,
  remembered,
}: {
  about: string;
  answer: string;
  asked: string;
  followUp: string;
  remembered: string;
}) {
  const t = await getExtracted("marketing");

  return (
    <ProductWindow>
      <SceneHead title={t("Ask")} />
      <SceneBody>
        <div className="bg-muted/60 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium">
          <Kind kind="lesson" />
          <span className="min-w-0 truncate">{about}</span>
        </div>
        <div className="mt-4 flex flex-col gap-3">
          <Bubble mine>{asked}</Bubble>
          <Bubble>{answer}</Bubble>
          <Bubble mine>{followUp}</Bubble>
        </div>
        <div className="mt-5 flex items-center gap-3 border-t pt-4">
          <NotebookPenIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
          <p className="text-muted-foreground min-w-0 grow text-sm">{remembered}</p>
          <span className="text-muted-foreground flex items-center gap-1 text-xs font-medium">
            <Undo2Icon aria-hidden="true" className="size-3.5" />
            {t("Undo")}
          </span>
        </div>
      </SceneBody>
    </ProductWindow>
  );
}

export async function TutorChat() {
  const t = await getExtracted("marketing");

  return (
    <TutorChatCard
      about={t("About: A jacket's price goes up 20%, then drops 20%…")}
      answer={t(
        "The 20% off is taken from the higher price. Try it with $100: up to $120, then 20% of $120 is $24, so it ends at $96.",
      )}
      asked={t("Why isn't it the same price? It went up 20 and down 20.")}
      followUp={t("Oh. So the second change is always on the new price?")}
      remembered={t("Remembered: you mix up percent changes in a row")}
    />
  );
}

export async function LinearAlgebraChat() {
  const t = await getExtracted("marketing");

  return (
    <TutorChatCard
      about={t("About: Can a 2×3 matrix multiply another 2×3 matrix?")}
      answer={t(
        "Each row of the first has 3 numbers, but each column of the second has only 2, so they can't pair up. A 2×3 times a 3×2 works: the inside sizes match.",
      )}
      asked={t("Why not? They're the same size.")}
      followUp={t("So I check that the two inside numbers match first?")}
      remembered={t("Remembered: you check sizes after you start multiplying")}
    />
  );
}

export async function BusinessChat() {
  const t = await getExtracted("marketing");

  return (
    <TutorChatCard
      about={t("About: Where your first customers already look…")}
      answer={t(
        "Start where bakers already go: the supplier they buy flour from, local food groups, the Saturday market. Ask your supplier who else they deliver to.",
      )}
      asked={t("I sell to small bakeries. Where would they look?")}
      followUp={t("So I start with people they already trust?")}
      remembered={t("Remembered: you sell to small bakeries")}
    />
  );
}
