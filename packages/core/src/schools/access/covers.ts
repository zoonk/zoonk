import { type SchoolAction, type SchoolArea } from "./areas";
import { type Grant, HELPER_ROLE, type SchoolAudience } from "./grants";
import { getRoleAccess } from "./roles";
import { type SchoolFacts } from "./school-facts";
import { type FoundTarget } from "./targets";

export type Asked = {
  action: SchoolAction;
  area: SchoolArea;
  /** Whom the capability is for. A student's or a family's own is never the staff's by accident. */
  audiences: readonly SchoolAudience[];
  /** Only School and lessons has it. */
  needsLessons?: boolean;
};

/** Whether a role gives this area at all, wherever it reaches. */
export function givesArea({
  asked: { action, area, audiences },
  grant,
  schools,
}: {
  asked: Asked;
  grant: Grant;
  schools: readonly SchoolFacts[];
}): boolean {
  if (grant.audience === "recipient") {
    return area === "messages" && audiences.includes("family");
  }

  if (grant.audience !== "staff") {
    return audiences.includes(grant.audience);
  }

  if (!audiences.includes("staff")) {
    return false;
  }

  // Being named to answer gives that and nothing else, and no role a school makes can give it.
  if (area === "asks" || grant.role === HELPER_ROLE) {
    return area === "asks" && grant.role === HELPER_ROLE;
  }

  // The roles are those of the school that gave the role, a town's own included.
  const roles = schools.find(({ id }) => id === grant.schoolId)?.settings.roles ?? {};
  const access = getRoleAccess({ role: grant.role, roles })[area];

  return access === "change" || (access === "see" && action === "see");
}

/** What's a whole class's is each of its students' too, unless it was given to others. */
function isForOne({
  enrollments,
  target,
}: {
  enrollments: readonly { classId: string; gradeKey: string; id: string }[];
  target: FoundTarget;
}): boolean {
  return enrollments.some(
    ({ classId, gradeKey, id }) =>
      classId === target.classId &&
      (target.forGradeKey === null || target.forGradeKey === gradeKey) &&
      (target.forEnrollmentIds.length === 0 || target.forEnrollmentIds.includes(id)),
  );
}

/** What they got or wrote, for as long as they may hear about one of the children it's for. */
function isTheirCopy({
  grant,
  target: { id, message },
}: {
  grant: Extract<Grant, { audience: "recipient" }>;
  target: FoundTarget;
}): boolean {
  const childIds = message?.showsMarks ? grant.seenIds : grant.childIds;

  return (
    message !== null &&
    (message.recipientId === grant.personId || message.senderId === grant.personId) &&
    (grant.onlyDeliveryId === null || grant.onlyDeliveryId === id) &&
    message.childIds.some((childId) => childIds.includes(childId))
  );
}

/** Whether what's asked about is within a grant's reach. `openClassIds` are the person's classes today. */
export function reaches({
  grant,
  openClassIds,
  target,
}: {
  grant: Grant;
  openClassIds: readonly string[];
  target: FoundTarget;
}): boolean {
  const isAbout = (personId: string) => target.personId === personId;

  const { message } = target;

  if (message?.isHeld && message.senderId !== grant.personId) {
    return false;
  }

  if (grant.audience === "recipient") {
    return isTheirCopy({ grant, target });
  }

  // Another adult's copy of a message about the same child is that adult's own.
  if (grant.audience !== "staff" && message !== null) {
    return false;
  }

  if (grant.audience !== "staff") {
    const own = grant.audience === "student" ? grant.personId : grant.childId;

    if (target.thereIds) {
      return target.thereIds.includes(own);
    }

    return target.personId === null
      ? isForOne({ enrollments: grant.enrollments, target })
      : isAbout(own);
  }

  if (target.isOwn) {
    const hasAll = !target.isWholeSchool || grant.reach.kind === "school";
    return hasAll && target.schoolId === grant.schoolId;
  }

  if (target.ownerId !== null) {
    return target.ownerId === grant.personId;
  }

  // What one of the staff and a family wrote each other is theirs, and not every colleague's with the child.
  if (message?.senderId) {
    const isTheirs = [message.senderId, message.recipientId].includes(grant.personId);

    if (!isTheirs || target.personId === null) {
      return isTheirs;
    }
  }

  return coversPlace({ openClassIds, reach: grant.reach, target });
}

/** Whether a class, a school or a child of theirs is where it is. */
function coversPlace({
  openClassIds,
  reach,
  target,
}: {
  openClassIds: readonly string[];
  reach: Extract<Grant, { audience: "staff" }>["reach"];
  target: FoundTarget;
}): boolean {
  if (reach.kind === "school") {
    return reach.schoolIds.includes(target.schoolId);
  }

  if (target.isWholeSchool) {
    return false;
  }

  if (reach.kind === "student") {
    return target.personId === reach.studentId;
  }

  // A person's own page is theirs to open while the child is in the class.
  const inClass =
    target.classId === null
      ? openClassIds.includes(reach.classId)
      : target.classId === reach.classId;

  if (!inClass || target.classSubjectId === null) {
    return inClass;
  }

  return reach.kind === "class"
    ? !reach.exceptIds.includes(target.classSubjectId)
    : target.classSubjectId === reach.classSubjectId;
}
