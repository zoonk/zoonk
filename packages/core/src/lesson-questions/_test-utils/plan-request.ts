import { type PlanChangeRequest } from "@zoonk/ai/tasks/tutor/plan-change-requests";

/** One change the buddy asks for, with the fields its kind doesn't use left null as the model leaves them. */
export function planRequest(
  request: Partial<PlanChangeRequest> & Pick<PlanChangeRequest, "kind">,
): PlanChangeRequest {
  return {
    activities: null,
    aim: null,
    areas: null,
    bias: null,
    chapters: null,
    date: null,
    days: null,
    focus: null,
    fullCourse: null,
    lessons: null,
    mockCadence: null,
    off: null,
    start: null,
    until: null,
    words: null,
    writtenCadence: null,
    ...request,
  };
}
