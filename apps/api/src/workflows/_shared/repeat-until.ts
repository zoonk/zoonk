async function runAgain<T>({
  previous,
  run,
  wait,
}: {
  previous: T;
  run: (previous?: T) => Promise<T>;
  wait?: () => Promise<unknown>;
}): Promise<T> {
  await wait?.();
  return run(previous);
}

export function repeatUntil<T>({
  done,
  run,
  times,
  wait,
}: {
  done: (result: T) => boolean;
  run: (previous?: T) => Promise<T>;
  times: number;
  wait?: () => Promise<unknown>;
}): Promise<T> {
  return Array.from({ length: times - 1 }).reduce<Promise<T>>(
    (attempt) =>
      attempt.then((previous) => (done(previous) ? previous : runAgain({ previous, run, wait }))),
    run(),
  );
}
