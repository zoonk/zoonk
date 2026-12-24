/** What our own column types read and write. An enum column's values come from its enum. */
export type CodecTypes = {
  readonly "zoonk/day@1": {
    readonly input: Date;
    readonly json: string;
    readonly output: Date;
    readonly traits: "equality" | "order";
  };
  readonly "zoonk/enum@1": {
    readonly input: string;
    readonly json: string;
    readonly output: string;
    readonly traits: "equality" | "order";
  };
};
