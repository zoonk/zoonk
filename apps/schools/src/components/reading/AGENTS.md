# Reading aloud

- `use-reading.ts` cuts the voice at its pauses and forgets each piece once it's sent. No sound is ever kept.
- While a child reads, nothing marks a word as wrong. Their months are drawn only when they grew.
- No screen says how much of a text was read right: the listener often writes the word a reader was trying to say. `pnpm --filter evals eval:reading-aloud` measures it.
