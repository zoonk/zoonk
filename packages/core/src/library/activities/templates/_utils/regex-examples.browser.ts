/** Whether a pattern accepts each sample. */
export function acceptedSamples(regex: RegExp, samples: readonly string[]): boolean[] | null {
  return samples.map((sample) => regex.test(sample));
}
