/** Someone with a public page chose a name or a username that can't be on one. */
export class NameRefusedError extends Error {
  constructor() {
    super("This name can't be on a public page");
    this.name = "NameRefusedError";
  }
}
