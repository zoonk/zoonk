import { workInSchool } from "../access/work-in-school";

/** One adult's copy of a question the school itself asked about their child. */
export async function askFamily(
  { personId: childId, schoolId }: { personId: string; schoolId: string },
  adultId: string,
): Promise<string> {
  const delivery = await workInSchool(schoolId, ({ db }) =>
    db.messageDelivery.create({
      data: {
        childIds: [childId],
        message: { create: { aboutId: childId, language: "en", words: "Is Ava coming today?" } },
        person: { connect: { id: adultId } },
      },
    }),
  );

  return delivery?.id ?? "";
}
