/** What somebody just picked, leaving the input empty so the same file can be picked again. */
export function takeFiles(input: HTMLInputElement): File[] {
  const files = [...(input.files ?? [])];
  input.value = "";
  return files;
}
