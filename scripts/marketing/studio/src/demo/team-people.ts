export type Company = { color: string; name: string };
type Role = "leads" | "learns" | "owns" | "runs";
export type Person = { name: string; role: Role };

/** Nobody made up has a photo. */
export const INITIALS = { drawnFace: null, photo: null } as const;

/** It and everybody in it are made up. */
export const FINCH_HOME = { color: "#1f6b52", name: "Finch Home" } as const satisfies Company;

export const LEO = { name: "Leo Martins", role: "leads" } as const satisfies Person;
export const MAYA = { name: "Maya Torres", role: "runs" } as const satisfies Person;
export const NINA = { name: "Nina Park", role: "learns" } as const satisfies Person;
export const OMAR = { name: "Omar Haddad", role: "learns" } as const satisfies Person;
export const NOAH = { name: "Noah Fischer", role: "learns" } as const satisfies Person;
/** Whoever owns the company is the one who sees its bill. */
export const VICTOR = { name: "Victor Hale", role: "owns" } as const satisfies Person;
