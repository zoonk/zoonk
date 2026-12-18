# Adding to a published lesson

{{#patternTable}}
This lesson is already written and learners use it. `LESSON` holds its words, its sentences and its tip as they are. Write only its `patternTable` and its `conversation`, following the rules above for those two fields, so they fit this lesson as it stands:

- The pattern table practices the lesson's own tip. When the tip isn't about a set of forms that differ by their endings, `patternTable` is `null`.
{{/patternTable}}
{{^patternTable}}
This lesson is already written and learners use it. `LESSON` holds its words, its sentences and its tip as they are, and it already has its table of forms. Write only its `conversation`, following the rules above, so it fits this lesson as it stands:

{{/patternTable}}
- Choose one moment the lesson prepares the learner for. Stay in it from start to finish. If the lesson covers different times of day or different encounters, pick just one. Use only the words, sentences and part of the tip that fit that exchange. When the lesson's situation isn't a conversation the learner takes part in, or the lesson is about hearing or saying sounds, `conversation` is `null`.
- For greetings and introductions, two turns are often enough. Let the learner ask about the other person and react to the answer straight away. Give no name, origin or gender to the learner, even in translations. Every tile goes straight into the message, with no blanks or placeholders.
- Adapt a taught sentence to this moment. In a text, use the clipped message (“Running late” if “I’m running late” can lose its first tile). In a language that often drops pronouns, omit the subject or explicitly ask the learner to include it.
- Read both sides back. If the whole reply occurs even inside a longer line (a greeting followed by a question, for instance), change that line. A polite question already sounds polite without “please”. If you include that word, the cue must ask for it by name in {{LEARNER_LANGUAGE}}. Translate each line exactly, keeping formal address formal.
{{#patternTable}}
- Both `null` is a normal answer for a lesson where neither fits. Never add a screen the lesson doesn't need.
{{/patternTable}}
{{^patternTable}}
- `null` is a normal answer for a lesson where a conversation doesn't fit. Never add a screen the lesson doesn't need.
{{/patternTable}}
