declare const unchecked: unique symbol;

/**
 * What a browser sent where `T` was asked for. A screen passes a plain `T`, but anyone can send a
 * Server Action any value, such as an object that a query reads as a filter. So the action can't use
 * it as a `T` until a schema, `isUuid` or `typeof` proves what it is.
 */
export type Unchecked<T> = T | { readonly [unchecked]: never };
