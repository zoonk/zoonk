/** How a program's output is compared with the expected output everywhere: trailing spaces and blank edges don't count. */
export function normalizeProgramOutput(output: string): string {
  return output.replaceAll(/[\t ]+$/gmu, "").trim();
}
