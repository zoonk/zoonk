# Real voices

Recordings of real people for `pnpm --filter evals eval:spoken-grading`, which grades them the way a lesson grades a spoken sentence. Every other speech clip in `data/` is a synthetic voice reading perfectly. These recordings measure how often the grader marks a real speaker wrong after they said the sentence right, and how often it catches a word they got wrong.

## Sources

- `en-so762-*`: adult Mandarin speakers reading English, from [Speechocean762](https://www.openslr.org/101/) by Junbo Zhang, Zhiwen Zhang, Yongqing Wang, Zhiyong Yan, Qiong Song, Yukai Huang, Ke Li, Daniel Povey and Yujun Wang ("speechocean762: An Open-Source Non-native English Speech Corpus For Pronunciation Assessment", Interspeech 2021), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Five experts scored every word from 0 to 10.
  - `clear`: every word scored 7 or more, which the corpus defines as "most phones in this word are pronounced correctly but have accents" or better.
  - `slip`: one or more words scored 3 or less (more than 30% of the word's sounds wrong, said as another word, or missed) and every other word scored 7 or more. The grader should flag the words that scored 3 or less. A small word in that range that a listener still follows in context (such as "the" or "was") is left out of the score, so flagging it or not doesn't count.
- `it-fleurs-*`, `fr-fleurs-*`, `es-fleurs-*`, `de-fleurs-*`, `pt-fleurs-*`: native speakers reading sentences from Wikipedia, from [FLEURS](https://huggingface.co/datasets/google/fleurs) by Alexis Conneau, Min Ma, Simran Khanuja, Yu Zhang, Vera Axelrod, Siddharth Dalmia, Jason Riesa, Clara Rivera and Ankur Bapna ("FLEURS: Few-shot Learning Evaluation of Universal Representations of Speech", 2022), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). They're readings of the test split's sentences of 5 to 14 words, leaving out sentences built around foreign names. A `swap` case asks for a sentence one word away from what the speaker read, so the grader should flag that word. Readers sometimes stray from the written sentence: where two transcription models each wrote the same other words, the sentence follows the reading (`es-fleurs-02`, `fr-fleurs-03`, `de-fleurs-swap-12`), and a small word both left out is left out of the score (`pt-fleurs-02`, `fr-fleurs-swap-14`).

## Changes from the sources

We converted every recording from WAV to WebM (Opus), which Chrome records, or MP4 (AAC), which Safari, iOS and Android record, alternating between them. Swap cases change one word of the sentence the speaker read. `src/tasks/assess-pronunciation/real-voice-cases.ts` lists each recording with its sentence, its labels, what the speaker read and its name in the source dataset.
