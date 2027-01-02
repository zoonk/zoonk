import { readyOrMissing } from "@/lib/ready-or-missing";
import { getTestStarts } from "@zoonk/core/schools/tests/test-start";
import { getGiveMenu } from "@zoonk/core/schools/work/get-to-give";
import { notFound } from "next/navigation";
import { GiveTest } from "./give-test";

/** Every way to start a test for a class, each with what it still needs made. */
export async function StartTest({ classSubjectId }: { classSubjectId: string }) {
  const [menu, starts] = await Promise.all([
    getGiveMenu({ classSubjectId }),
    getTestStarts({ classSubjectId }),
  ]);

  return (
    <GiveTest
      classSubjectId={classSubjectId}
      menu={readyOrMissing(menu) ?? notFound()}
      starts={readyOrMissing(starts) ?? notFound()}
    />
  );
}
