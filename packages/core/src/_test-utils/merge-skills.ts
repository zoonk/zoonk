import { mergeSkillForAdmin } from "../library/skills/merge-skill";
import { signInStaffWithPasskey, withApproval } from "./staff-approval";

/** Leaves the admin signed in, so a learner's capability called next needs its session back. */
export async function mergeSkills(skills: { duplicateId: string; survivorId: string }) {
  const { key } = await signInStaffWithPasskey();

  const merged = await withApproval(key, (approval) => mergeSkillForAdmin({ ...skills, approval }));

  if (merged.status !== "merged") {
    throw new Error(`Expected the merge to succeed, not ${merged.status}`);
  }
}
