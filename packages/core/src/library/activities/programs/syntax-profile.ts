export type SyntaxString = {
  close: string;
  escape?: "backslash" | "double";
  multiline?: boolean;
  open: string;
  prefixes?: readonly string[];
};

export type SyntaxProfile = {
  blockComments: readonly { close: string; open: string }[];
  builtins: readonly string[];
  flags?: readonly string[];
  ignoreCase: boolean;
  keywords: readonly string[];
  lineComments: readonly string[];
  requires: readonly string[];
  strings: readonly SyntaxString[];
};

export function syntax(
  profile: Partial<Omit<SyntaxProfile, "builtins" | "keywords">> & {
    builtins?: string;
    keywords?: string;
  },
): SyntaxProfile {
  const { builtins = "", keywords = "", ...rest } = profile;

  return {
    blockComments: [],
    builtins: builtins.split(" ").filter(Boolean),
    ignoreCase: false,
    keywords: keywords.split(" ").filter(Boolean),
    lineComments: [],
    requires: [],
    strings: [],
    ...rest,
  };
}

export function string(
  delimiter: string,
  options: Omit<SyntaxString, "open" | "close"> = {},
): SyntaxString {
  return { close: delimiter, open: delimiter, ...options };
}

export const QUOTED = [
  string('"', { escape: "backslash" }),
  string("'", { escape: "backslash" }),
] as const;

export const C_LIKE = {
  blockComments: [{ close: "*/", open: "/*" }],
  lineComments: ["//"],
  strings: QUOTED,
};
