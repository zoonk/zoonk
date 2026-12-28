export function levelTestReceipt(attemptId: string | null | undefined) {
  return `levelTest:${attemptId ?? "onboarding"}`;
}

export function focusTestReceipt(sittingId: string) {
  return `focusTest:${sittingId}`;
}

export function placementPartReceipt(attemptId: string, part: number, answered?: number) {
  return answered === undefined ? `${attemptId}:${part}` : `${attemptId}:${part}:${answered}`;
}
