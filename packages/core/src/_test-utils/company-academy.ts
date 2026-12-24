import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";

type AcademyRow = { hidden?: boolean; position: number; shelfId: string; title: string };

/** Two groups of courses nobody has started: three in the first, one of them hidden. */
export async function companyAcademy({
  organizationId,
  productId,
}: {
  organizationId: string;
  productId: string;
}) {
  const [first, second] = await Promise.all(
    ["Freelancers", "Accountants"].map((title, position) =>
      prisma.academyShelf.create({
        data: { organizationId, position, titles: { create: { language: "en", title } } },
      }),
    ),
  );

  if (!first || !second) {
    throw new Error("Expected two groups");
  }

  const add = ({ hidden = false, position, shelfId, title }: AcademyRow) =>
    prisma.course.create({
      data: {
        academyCourse: {
          create: {
            hiddenAt: hidden ? new Date() : null,
            kind: "idea",
            language: "en",
            line: `${title}, in one line.`,
            plan: ["Start", "Finish"].map((lesson) => ({ does: null, title: lesson })),
            position,
            productId,
            shelfId,
          },
        },
        language: "en",
        normalizedTitle: title.toLowerCase(),
        organizationId,
        outlineStatus: "pending",
        slug: randomUUID(),
        title,
        visibility: "public",
      },
    });

  const [lead, hidden, last, other] = await Promise.all([
    add({ position: 0, shelfId: first.id, title: "Ask for a deposit" }),
    add({ hidden: true, position: 1, shelfId: first.id, title: "Raise your price" }),
    add({ position: 2, shelfId: first.id, title: "Say no kindly" }),
    add({ position: 0, shelfId: second.id, title: "Close the month" }),
  ]);

  return { courses: { hidden, last, lead, other }, shelves: { first, second } };
}
