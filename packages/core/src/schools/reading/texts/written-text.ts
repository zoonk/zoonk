/** One we keep in a file until it's loaded into the shared library. */
export type WrittenText = {
  author?: string;
  /** Never changes, whatever else about the text does. */
  key: string;
  source?: string;
  text: string;
  title: string;
};
