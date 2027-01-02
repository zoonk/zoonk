/** The training somebody pressed “Give it to…” on before it was theirs, whose page goes on with it. Read once. */
const carried: { trainingId: string | null } = { trainingId: null };

export function carryGiving(trainingId: string): void {
  carried.trainingId = trainingId;
}

export function takeCarriedGiving(trainingId: string): boolean {
  const isCarried = carried.trainingId === trainingId;
  carried.trainingId = null;
  return isCarried;
}
