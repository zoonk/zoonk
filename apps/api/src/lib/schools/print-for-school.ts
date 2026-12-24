import { errors } from "@/lib/api-errors";
import { runWithAiClosed } from "@zoonk/ai/ai-lock";
import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import { PAPERS_MISSING_HEADER } from "@zoonk/core/schools/marks/papers-to-print";
import { type PrintItem, printSet } from "@zoonk/print/server/print-set";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";

type Pile = {
  items: PrintItem[];
  lang: string;
  /** Whose each one is, by its id, to say which is missing. */
  nameOf: (id: string) => string;
  sides: 1 | 2;
  title: string;
};

/** Papers of a school as one file for the printer. The schools app checked who asks, class by class. */
export async function printForSchool(
  request: Request,
  readPile: () => Promise<Pile | null>,
): Promise<Response> {
  if (
    !matchesSharedSecret(
      process.env.APP_FOLLOW_UP_SECRET,
      request.headers.get(FOLLOW_UP_SECRET_HEADER),
    )
  ) {
    return errors.unauthorized();
  }

  return runWithAiClosed(async () => {
    const pile = await readPile();

    if (!pile) {
      return errors.notFound();
    }

    const { nameOf, ...set } = pile;
    const { missing, pdf } = await printSet(set);

    if (!pdf) {
      throw new Error("None of a school's papers could be drawn", { cause: missing[0]?.error });
    }

    return new Response(Uint8Array.from(pdf), {
      headers: {
        [PAPERS_MISSING_HEADER]: encodeURIComponent(missing.map(({ id }) => nameOf(id)).join(", ")),
        "content-type": "application/pdf",
      },
    });
  });
}
