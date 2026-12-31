/** What someone chose. It's in the address while they sign in, so they come back to it. */
export type ChosenSchool =
  | { from: "alone"; isUniversity: boolean; name: string; place: string }
  | { from: "list"; id: string; name: string; town: string | null }
  | { from: "typed"; isUniversity: boolean; name: string; place: string; town: string };
