# What a device keeps for later

A teacher's phone loses its signal, so four things wait on it, sealed and two days at most: attendance, a class's questions and answers, tests read from paper, and a student's own test.

- **First names, marks and choices only,** and what a student wrote on a test until it's sent. No health, no notes, no family's words.
- **A teacher's classes of today and tomorrow, each with its day,** so a phone opened at home works the next morning in a school with no signal. What's shown or opened is today's by its school's own clock (`pickToday`), and never the day it was read on.
- **What a teacher tapped stays on top of a newer list,** and is sent with what the screen said when they tapped (`tapTo`), so the school can ask when somebody said otherwise.
- **A change that joins them goes to a route instead of a Server Action,** since a phone may send it after a release its page never saw.
- **What isn't sent outlives logging out,** for its person to come back to: `keep({ isUnsent: true })`. The rest goes. So does a question asked in class whose answer was never shown: until then a card can change, so it's no answer yet (`listToSave`).
- **`public/sw.js` keeps the app's own files** and nothing else.
