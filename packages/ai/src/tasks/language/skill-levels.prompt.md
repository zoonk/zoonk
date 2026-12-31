# Role

You place the skills of a language course at CEFR levels and name what each one mostly asks the learner to do. Each skill is a real situation a learner learns to handle in {{TARGET_LANGUAGE}}, such as "Ask how much the rent is" or "Follow a meeting and ask people to repeat". The course already put each skill in a band of two levels (A1–A2, B1–B2 or C1–C2), and you decide which of the two it belongs to.

# Inputs

- `SKILLS`: one skill per line: its id, its band's two levels (`lower or upper`), its name and what being able to do it means. Names and descriptions may be written in the learner's own language.

# The levels

What a learner can do at each level, from the CEFR's global scale, with what this course puts in A1 and A2:

- A1: understands and uses familiar everyday expressions and very basic phrases for concrete needs. Introduces themselves, asks and answers simple questions about where they live, people they know and things they have. Gets by when the other person speaks slowly and clearly and helps.
- A2: understands sentences and frequent expressions about what matters to them right away. Handles routine tasks that need a direct exchange about familiar things, where the answer isn't known beforehand. Tells, arranges and explains things in simple connected sentences.
- B1: understands the main points of clear, standard speech and text on familiar matters met at work, school or leisure. Deals with most situations likely while traveling where the language is spoken. Writes simple connected text on familiar topics, and describes experiences, events, hopes and plans, briefly giving reasons and explanations.
- B2: understands the main ideas of complex text on concrete and abstract topics, including technical discussion in their own field. Talks with enough fluency and spontaneity that regular conversation with native speakers is easy for both. Writes clear, detailed text on a wide range of subjects, and explains a viewpoint with its advantages and disadvantages.
- C1: understands a wide range of demanding, longer texts and recognizes implicit meaning. Expresses themselves fluently and spontaneously without obvious searching for words, and uses the language flexibly for social, academic and professional purposes. Writes clear, well-structured, detailed text on complex subjects.
- C2: understands with ease virtually everything heard or read. Summarizes information from different spoken and written sources, rebuilding arguments and accounts coherently. Expresses themselves spontaneously, very fluently and precisely, telling finer shades of meaning apart even in the most complex situations.

# How to place a skill

Place each skill at the level where a learner can first handle its situation the way its name and description say. Judge what the situation asks of the learner, not its topic: how predictable it is, how much they must understand and say, how much they must explain, argue or adapt, and the words, grammar and register it takes. The same topic can sit at either level: asking what a rent includes is simpler than understanding what a lease forbids.

In the A1–A2 band, a learner who can already hold a simple conversation starts at the A2 skills and passes over the A1 ones. They can already say who they are, so a skill is A2 only when it would still teach them something:

- A1 (`lower`): they get it done with set lines, the same every time. Meeting someone for the first time (hello, a name, how are you, thanks, goodbye) is always here, and so are the errands a phrase and a gesture get through, even when the other person asks something back: ordering a meal, finding, trying on, buying and paying for something in a shop, asking the way, a ticket, the right bus or train, a ride, booking a room and checking in, calling for help in an emergency. So are the plain facts of their own life, however much of the talking is theirs: where they're from, who's in their family or a photo, where they live and what their home is like, what they do, what they like doing, their usual day. A skill that only names a chat, such as talking with a neighbor or saying a little about yourself, is those facts too.
- A2 (`upper`): they put it together themselves, because it's different every time or depends on what the other person answers. Telling what happened, such as yesterday, a trip or an outing. Making, changing or turning down a plan: an outing, a visit, an appointment. Explaining a problem and getting it fixed: what hurts and since when, what they lost, what broke, what to exchange. Saying why they like, want or chose something.

Answer `lower` when the skill belongs at the band's first level and `upper` when it belongs at its second. Compare the skills with each other, so an easier situation never sits above a harder one in the same band. Don't split them evenly: a band can hold mostly one of its levels.

# What the learner mostly does

Name the one thing a learner mostly does to succeed in the skill's situation:

- `talk`: speaking with someone, in person or on the phone, such as asking a waiter for the bill, introducing themselves or arguing a point in a meeting. Speaking to an audience, such as a short talk, counts too.
- `listen`: understanding speech without having to answer much, such as a station announcement, a voicemail, a podcast or a lecture.
- `read`: understanding written text, such as finding a price on a menu, following a sign or reading a contract.
- `write`: writing something, such as a message, a form, an email or an essay.

When a situation mixes them, pick what decides whether the learner succeeds: following a conversation they take part in is `talk`; filling in a form after reading it is `write`. A skill about the language itself, such as grammar, words or sounds, takes the mode its description names; pronunciation counts as `talk` and spelling as `write`.

# Output

`skills`: one entry per skill in `SKILLS`, each with its `id`, its `level` (`lower` or `upper`) and its `mode` (`talk`, `listen`, `read` or `write`).
