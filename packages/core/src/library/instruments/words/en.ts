/* oxlint-disable max-lines -- Everything a path says in one language stays in one file. */
import { type LanguageWords } from "./language-words";

export const en: LanguageWords = {
  chapters: {
    firstChords: { description: "Play several notes at once", title: "First chords" },
    firstSounds: {
      description: "Get comfortable and make your first notes",
      title: "First sounds",
    },
    firstTune: {
      description: "Long and short notes, and a tune by Beethoven",
      title: "First tunes",
    },
    inTime: { description: "Keep the beat, from slow to quick", title: "In time" },
    more: { description: "The last sounds you need for the big songs", title: "More sounds" },
    twoThings: { description: "New moves that open up more songs", title: "Reaching further" },
    wholePiece: { description: "From first note to last, ready to share", title: "Whole songs" },
  },
  course: "From your first notes to whole songs, a few minutes at a time",
  families: {
    bowed: {
      lessons: {
        concert: {
          body: {
            text: "If something slips, keep going. Most listeners never notice.",
            title: "Take a breath",
          },
        },
        "first-sound": {
          body: {
            picture: "A hand curved over the end of a bow",
            text: "Hold the bow as you’d hold a small bird. Let your shoulders drop.",
            title: "Hold it lightly",
          },
          newThing: {
            text: "The thickest line is your thickest string. An open ring means no finger.",
            title: "One note",
          },
        },
        "fourth-note": {
          body: {
            text: "If it sounds a little off, move your finger a tiny bit.",
            title: "Trust your ear",
          },
        },
        leaps: {
          body: {
            text: "To change strings, your whole arm tilts a little. The bow stays straight.",
            title: "Tilt your arm",
          },
        },
        "long-and-short": {
          body: {
            text: "Move it slowly on long notes, so it lasts until the end.",
            title: "Save some bow",
          },
        },
        "second-note": {
          body: {
            text: "Draw the bow slowly and keep it level. Its own weight makes the sound.",
            title: "One straight line",
          },
          newThing: {
            text: "The numbers are your fingers, counted from the index.",
            title: "A second note",
          },
        },
        "third-note": {
          body: {
            text: "Let them land like small hammers, then relax.",
            title: "Drop your fingers",
          },
        },
        "two-per-beat": {
          body: {
            text: "Quick notes need only a short stroke, near the middle.",
            title: "Use less bow",
          },
        },
      },
      prompt: "Play what you see.",
    },
    brass: {
      lessons: {
        concert: {
          body: {
            text: "If something slips, keep going. Most listeners never notice.",
            title: "Take a breath",
          },
        },
        "fifth-note": {
          body: {
            text: "Tired lips are normal at first. Take a short break when you need one.",
            title: "Rest your lips",
          },
        },
        "first-sound": {
          body: {
            picture: "Someone blowing into the mouthpiece, seen from the side",
            text: "Close your lips and blow until they buzz. Then do the same into the mouthpiece.",
            title: "Buzz first",
          },
        },
        leaps: {
          body: {
            text: "Blow faster to climb. Pressing harder on your lips doesn’t help.",
            title: "Faster air, higher note",
          },
        },
        "long-and-short": {
          body: {
            text: "Blow through the whole note, right to its end.",
            title: "Keep the air moving",
          },
        },
        "second-note": {
          body: {
            text: "Let your belly fill up, shoulders still. A full breath makes a full sound.",
            title: "Breathe low",
          },
        },
        "third-note": {
          body: {
            text: "The same hand position can give several notes. Faster lips give a higher one.",
            title: "Your lips choose",
          },
        },
        "two-per-beat": {
          body: {
            text: "Your tongue starts each note while the air keeps flowing.",
            title: "Say “ta-ta”",
          },
        },
      },
      prompt: "Play what you see.",
    },
    frets: {
      lessons: {
        concert: {
          body: {
            text: "If something slips, keep going. Most listeners never notice.",
            title: "Take a breath",
          },
        },
        "first-chord": {
          body: {
            text: "Stand them on their tips. Sore fingertips are normal at first, pain isn’t.",
            title: "Curl your fingers",
          },
          newThing: {
            text: "The thickest line is your thickest string, and an open ring means no finger. The numbers are your fingers, counted from the index.",
            title: "Many notes at once",
          },
        },
        "first-notes": {
          body: {
            picture:
              "Someone sitting with the instrument on one leg, one hand on its neck and the other over the strings",
            text: "Sit up and lean it gently against your body. Let your shoulders drop.",
            title: "Rest it on your leg",
          },
          newThing: {
            text: "The thickest line is your thickest string, and an open ring means no finger. The numbers are your fingers, counted from the index.",
            title: "Three notes",
          },
        },
        "fourth-note": {
          body: {
            text: "Keep it relaxed behind the neck. A tight hand gets tired fast.",
            title: "Loose thumb",
          },
        },
        leaps: {
          body: {
            text: "Your plucking hand stays close. Small moves are enough.",
            title: "Pluck gently",
          },
        },
        steady: {
          body: {
            text: "Stay close to the metal bar in front of your finger. It takes less strength there.",
            title: "Press with your fingertips",
          },
        },
        strum: {
          body: {
            text: "Keep it loose. Its own weight does most of the work.",
            title: "Let your arm drop",
          },
        },
      },
      prompt: "Play what you see.",
    },
    keys: {
      lessons: {
        concert: {
          body: {
            text: "If something slips, keep going. Most listeners never notice.",
            title: "Take a breath",
          },
        },
        "first-chord": {
          body: {
            text: "Press the keys at the same moment, as if they were one.",
            title: "All at once",
          },
        },
        "first-notes": {
          body: {
            picture: "A hand with curved fingers on the keys",
            text: "Sit tall and pretend you’re holding a small ball. Keep your wrists loose.",
            title: "Curve your fingers",
          },
          newThing: {
            text: "The numbers are your fingers, counted from the thumb.",
            title: "Three notes",
          },
        },
        "four-chords": {
          newThing: {
            text: "With this one, you have the chords of hundreds of songs.",
            title: "The last of the four",
          },
        },
        leaps: {
          body: {
            text: "Keep your fingers near the keys, even while you jump.",
            title: "Stay close",
          },
        },
        "sixth-note": {
          newThing: { text: "Open your hand a little to reach it.", title: "One step further" },
        },
        steady: {
          body: {
            text: "Keep the key down until the next note. If you let go, the sound stops.",
            title: "Press and stay",
          },
        },
        strum: {
          canDo: "Play a chord on every beat",
          newThing: {
            text: "Each chord falls on a beat, like a footstep.",
            title: "One, two, three, four",
          },
          skill: "Chords on the beat",
          title: "Keep the beat",
        },
        "strum-twice": {
          bridge: { text: "Stay close to the keys and bounce a little.", title: "Loose wrist" },
          canDo: "Play a chord twice in one beat",
          newThing: {
            text: "The beat stays the same. The chord sounds twice.",
            title: "Two to a beat",
          },
          result: "A light bounce keeps a song moving.",
          skill: "Quick chords",
          title: "Two chords to a beat",
        },
      },
      prompt: "Play what you see.",
    },
    voice: {
      lessons: {
        "amazing-grace": { canDo: "Sing Amazing Grace" },
        concert: {
          body: {
            text: "If something slips, keep going. Most listeners never notice.",
            title: "Take a breath",
          },
          canDo: "Sing several tunes in a row",
        },
        "fifth-note": {
          body: {
            text: "Keep your jaw loose. If it feels tight, sing softer.",
            title: "High without pushing",
          },
        },
        "first-notes": {
          body: {
            picture: "Someone standing tall and singing, one hand low on the belly",
            text: "Let your belly fill up, shoulders still. You never need to push.",
            title: "Stand tall, breathe low",
          },
          bridge: {
            text: "Hum any note that feels good and we’ll begin there.",
            title: "Start where it’s easy",
          },
          canDo: "Sing three notes and the start of a tune",
          newThing: {
            text: "Each one sits a little lower than the last. Listen first, then sing it back.",
            title: "Three notes",
          },
        },
        "happy-birthday": { canDo: "Sing Happy Birthday" },
        "jingle-bells": { canDo: "Sing the chorus of Jingle Bells" },
        leaps: {
          body: { text: "Imagine the next note, then go there.", title: "Hear it before you sing" },
        },
        "long-and-short": {
          body: {
            text: "Take a quiet breath where the tune pauses.",
            title: "Breathe between lines",
          },
        },
        "mary-had-a-little-lamb": { canDo: "Sing a short tune from start to end" },
        "next-notes": { canDo: "Sing the start of Happy Birthday" },
        "ode-in-time": { canDo: "Sing a whole tune in time" },
        "ode-to-joy": { canDo: "Sing Ode to Joy" },
        saints: { canDo: "Sing When the Saints Go Marching In" },
        steady: {
          body: {
            text: "Open your mouth and keep the air flowing to the end.",
            title: "Sing “ah”",
          },
        },
        twinkle: { canDo: "Sing Twinkle, Twinkle, Little Star" },
        "twinkle-in-time": { canDo: "Sing the same tune slow, then faster" },
        "two-per-beat": {
          body: { text: "It keeps quick notes clear and easy.", title: "Sing “la-la-la”" },
        },
      },
      prompt: "Sing what you see.",
    },
    woodwind: {
      lessons: {
        concert: {
          body: {
            text: "If something slips, keep going. Most listeners never notice.",
            title: "Take a breath",
          },
        },
        "fifth-note": {
          body: {
            text: "Tired lips are normal at first. Take a short break when you need one.",
            title: "Rest your lips",
          },
        },
        "first-sound": {
          body: {
            picture: "Someone playing with the instrument at their lips and both hands on it",
            text: "Breathe in low and blow gently. Soft and even beats loud.",
            title: "A small, steady stream",
          },
        },
        leaps: {
          body: {
            text: "Some jumps move many fingers. Let them all go at the same moment.",
            title: "Move them together",
          },
        },
        "long-and-short": {
          body: {
            text: "Blow through the whole note, right to its end.",
            title: "Keep the air moving",
          },
        },
        "second-note": {
          body: {
            text: "Use the soft part of your fingers. The smallest gap changes the sound.",
            title: "No gaps",
          },
        },
        "third-note": {
          body: {
            text: "Let them float just above their places. Big moves slow you down.",
            title: "Keep your fingers close",
          },
        },
        "two-per-beat": {
          body: {
            text: "Your tongue starts each note while the air keeps flowing.",
            title: "Say “ta-ta”",
          },
        },
      },
      prompt: "Play what you see.",
    },
  },
  instruments: {
    accordion: { aliases: ["piano accordion"], name: "Accordion" },
    altoSax: { aliases: ["alto saxophone", "sax", "saxophone"], name: "Alto sax" },
    bassGuitar: { aliases: ["bass", "electric bass"], name: "Bass guitar" },
    bassoon: { aliases: [], name: "Bassoon" },
    cello: { aliases: ["violoncello"], name: "Cello" },
    clarinet: { aliases: [], name: "Clarinet" },
    doubleBass: {
      aliases: ["upright bass", "contrabass", "string bass", "stand-up bass"],
      name: "Double bass",
    },
    flute: { aliases: ["concert flute", "transverse flute"], name: "Flute" },
    frenchHorn: { aliases: ["horn"], name: "French horn" },
    guitar: { aliases: ["acoustic guitar", "electric guitar", "classical guitar"], name: "Guitar" },
    mandolin: { aliases: [], name: "Mandolin" },
    oboe: { aliases: [], name: "Oboe" },
    piano: {
      aliases: [
        "keyboard",
        "electric piano",
        "digital piano",
        "grand piano",
        "upright piano",
        "electronic keyboard",
      ],
      name: "Piano",
    },
    piccolo: { aliases: ["piccolo flute"], name: "Piccolo" },
    sopranoSax: { aliases: ["soprano saxophone"], name: "Soprano sax" },
    tenorSax: { aliases: ["tenor saxophone"], name: "Tenor sax" },
    trombone: { aliases: ["slide trombone"], name: "Trombone" },
    trumpet: { aliases: [], name: "Trumpet" },
    tuba: { aliases: [], name: "Tuba" },
    ukulele: { aliases: ["uke", "ukelele"], name: "Ukulele" },
    viola: { aliases: [], name: "Viola" },
    violin: { aliases: ["fiddle"], name: "Violin" },
    voice: { aliases: ["sing", "voice", "vocals", "vocal"], name: "Singing" },
  },
  lessons: {
    "amazing-grace": {
      bridge: { text: "This tune sounds best when nobody hurries.", title: "Slow and gentle" },
      canDo: "Play Amazing Grace",
      newThing: {
        text: "This one sways in threes: one, two, three.",
        title: "Hear the first half",
      },
      result: "Slow tunes are where your sound grows.",
      skill: "Amazing Grace",
      title: "Amazing Grace",
    },
    "bass-line": {
      bridge: { text: "Everyone else follows your steady notes.", title: "You hold it together" },
      canDo: "Play the low part under a tune",
      newThing: { text: "These notes carry a song from below.", title: "The low part" },
      result: "This part is what keeps a band together.",
      skill: "The bass line",
      title: "The bass line",
    },
    "change-in-time": {
      bridge: { text: "Keep counting while your fingers move.", title: "Use the empty beat" },
      canDo: "Change chords without losing the beat",
      newThing: { text: "The empty beat is there for your change.", title: "A beat to move" },
      result: "Keeping time matters more than a perfect chord.",
      skill: "Changing on the beat",
      title: "Change on the beat",
    },
    "chord-song": {
      bridge: {
        text: "Hear the tune in your head while you play the chords.",
        title: "Tune first, then its chords",
      },
      canDo: "Play the chords of a song",
      newThing: {
        text: "Two chords carry the tune you already know.",
        title: "The tune’s other half",
      },
      result: "These chords are ready for someone to sing over.",
      skill: "Chords for a tune",
      title: "Chords for a tune",
    },
    concert: {
      bridge: { text: "Invite someone to listen, if you like.", title: "Four tunes in a row" },
      canDo: "Play several tunes in a row",
      result: "Four tunes in a row make a concert.",
      skill: "A small concert",
      title: "Your first concert",
    },
    "fifth-note": {
      bridge: { text: "Go up, turn around and come back.", title: "All five in a row" },
      canDo: "Go up five notes and back down",
      newThing: { text: "It’s the last one you need for a famous tune.", title: "A fifth note" },
      result: "Five notes are enough for hundreds of tunes.",
      skill: "Five notes",
      title: "Five notes",
    },
    "first-chord": {
      bridge: {
        text: "The music waits while your fingers find their places.",
        title: "Take all the time you need",
      },
      canDo: "Play your first chord",
      newThing: {
        text: "Together they make a chord. Place one finger at a time.",
        title: "Many notes at once",
      },
      result: "Fingers find a chord faster every day.",
      skill: "First chord",
      title: "Your first chord",
    },
    "first-notes": {
      bridge: {
        text: "Take your time. Zoonk waits for you.",
        title: "Keep the screen where you can see it",
      },
      canDo: "Play three notes and the start of a tune",
      newThing: {
        text: "Each one has its own place. Listen first, then find it.",
        title: "Three notes",
      },
      result: "Those three notes start a real tune.",
      skill: "First notes",
      title: "Your first notes",
    },
    "first-sound": {
      bridge: {
        text: "Take your time. Zoonk waits for you.",
        title: "Keep the screen where you can see it",
      },
      canDo: "Make one long, steady sound",
      newThing: { text: "Listen to it once. That’s the sound to aim for.", title: "One note" },
      result: "Every player starts with one long sound.",
      skill: "First sound",
      title: "Your first sound",
    },
    "four-chords": {
      bridge: {
        text: "After the last chord, start again from the first.",
        title: "Round and round",
      },
      canDo: "Go around four chords and start again",
      newThing: {
        text: "Hundreds of songs go around these same four chords.",
        title: "The famous four",
      },
      result: "You’ll start hearing these four chords everywhere.",
      skill: "Four chords in a circle",
      title: "Four chords, hundreds of songs",
    },
    "fourth-chord": {
      bridge: { text: "Go as slowly as you like.", title: "Three chords in a row" },
      canDo: "Go through three chords in a row",
      newThing: { text: "Take your time. One finger after the other.", title: "One more shape" },
      result: "Each time you come back, the shape comes faster.",
      skill: "A fourth chord",
      title: "A fourth chord",
    },
    "fourth-note": {
      bridge: {
        text: "The new note comes alone first, then next to one you know.",
        title: "Up and back down",
      },
      canDo: "Go up four notes and back down",
      newThing: { text: "It sits right after the three you know.", title: "A fourth note" },
      result: "Most tunes move like this, step by step.",
      skill: "A fourth note",
      title: "One more note",
    },
    "happy-birthday": {
      bridge: { text: "Learn it in parts, then keep the beat.", title: "Ready for the next party" },
      canDo: "Play Happy Birthday",
      newThing: {
        text: "You know this one by heart. The big jump comes later.",
        title: "Hear the first half",
      },
      result: "There’s always a birthday coming up.",
      skill: "Happy Birthday",
      title: "Happy Birthday",
    },
    "hold-and-rest": {
      bridge: { text: "A silent beat lasts as long as any other.", title: "Count the gaps" },
      canDo: "Hold long notes and keep silent on rests",
      newThing: {
        text: "A rest is a beat without sound. Keep counting through it.",
        title: "Silence counts too",
      },
      result: "Silence is part of the music too.",
      skill: "Holding and resting",
      title: "Hold and rest",
    },
    "jingle-bells": {
      bridge: {
        text: "The first half comes back with a new ending.",
        title: "Half, then all of it",
      },
      canDo: "Play the chorus of Jingle Bells",
      newThing: {
        text: "You’ll know it right away. It needs only five notes.",
        title: "Hear the first half",
      },
      result: "The same notes keep coming back. That’s why it sticks.",
      skill: "Jingle Bells",
      title: "Jingle Bells",
    },
    jump: {
      bridge: {
        text: "Nothing new to find today. Only the order changes.",
        title: "Same notes, new order",
      },
      canDo: "Skip over a note and land on the right one",
      newThing: {
        text: "Go from the first note to the last. Look ahead before you move.",
        title: "Over the middle one",
      },
      result: "Tunes jump around like this all the time.",
      skill: "Skipping a note",
      title: "Skip a note",
    },
    leaps: {
      bridge: { text: "Keep your eyes on the next note, not on this one.", title: "Look ahead" },
      canDo: "Jump from a low note to a high one",
      newThing: {
        text: "These notes aren’t neighbors. Look at the next one before you leave this one.",
        title: "Skip along",
      },
      result: "Looking ahead makes jumps feel smaller.",
      skill: "Bigger jumps",
      title: "Bigger jumps",
    },
    "left-hand": {
      bridge: { text: "It may feel clumsy. That’s normal.", title: "Your right hand can rest" },
      canDo: "Play a tune with your left hand",
      newThing: {
        text: "It’s the same tune, for your other hand. Start with the middle finger.",
        title: "The other hand",
      },
      result: "Each hand learns at its own pace.",
      skill: "Left hand",
      title: "Your left hand",
    },
    "long-and-short": {
      bridge: {
        text: "Short notes move right along. Long ones take their time.",
        title: "Let the long ones last",
      },
      canDo: "Give long and short notes their own time",
      newThing: {
        text: "It’s an old French song. Some notes last twice as long as others.",
        title: "Hear it once",
      },
      result: "Long notes give a tune room to breathe.",
      skill: "Long and short notes",
      title: "Long and short notes",
    },
    "mary-had-a-little-lamb": {
      bridge: { text: "The ending comes first, on its own.", title: "From start to end" },
      canDo: "Play a short tune from start to end",
      newThing: {
        text: "You may have sung this one before. You already know all its notes.",
        title: "Hear it once",
      },
      result: "A whole tune, from the first note to the last.",
      skill: "First tune",
      title: "Your first tune",
    },
    "more-notes": {
      bridge: {
        text: "It comes alone first, then among notes you know.",
        title: "Old and new together",
      },
      canDo: "Add a new note to the ones you know",
      newThing: { text: "It sits next to one you already know.", title: "A new note" },
      result: "Each new note opens the door to more tunes.",
      skill: "A new note",
      title: "A new note",
    },
    "next-notes": {
      bridge: {
        text: "The last part is how Happy Birthday begins.",
        title: "A song everyone knows",
      },
      canDo: "Play the start of Happy Birthday",
      newThing: {
        text: "After this, you have every note for the tunes ahead.",
        title: "Almost there",
      },
      result: "Every note for the tunes ahead is now in place.",
      skill: "Happy Birthday’s first line",
      title: "The start of Happy Birthday",
    },
    "ode-in-time": {
      bridge: { text: "If a note slips by, join in on the next one.", title: "Keep going" },
      canDo: "Play a whole tune in time",
      newThing: {
        text: "The first note stays a little longer. The next one is quick.",
        title: "One long, one short",
      },
      result: "Keeping going is what makes it music.",
      skill: "A tune in time",
      title: "Ode to Joy, in time",
    },
    "ode-to-joy": {
      bridge: {
        text: "The two halves are almost the same. Only the ending changes.",
        title: "Half, half, then all of it",
      },
      canDo: "Play Ode to Joy",
      newThing: {
        text: "Beethoven’s tune uses only the five notes you know.",
        title: "Hear the first half",
      },
      result: "People have loved this tune for two hundred years.",
      skill: "Ode to Joy",
      title: "Ode to Joy",
    },
    "on-the-beat": {
      bridge: {
        text: "Four counts and you’re in. If you miss one, catch the next.",
        title: "Now the music moves",
      },
      canDo: "Keep up with a steady beat",
      newThing: {
        text: "Each note falls on a beat, like a footstep.",
        title: "One, two, three, four",
      },
      result: "A steady beat makes people tap their feet.",
      skill: "Keeping the beat",
      title: "Keep the beat",
    },
    saints: {
      bridge: { text: "Learn it slowly, then keep the beat.", title: "A song for marching" },
      canDo: "Play When the Saints Go Marching In",
      newThing: { text: "The same few notes start line after line.", title: "Hear the first half" },
      result: "Street bands have marched to this one for a hundred years.",
      skill: "When the Saints Go Marching In",
      title: "When the Saints Go Marching In",
    },
    "second-chord": {
      bridge: {
        text: "A calm change matters more than a quick one.",
        title: "One chord, then the other",
      },
      canDo: "Change between two chords",
      newThing: { text: "Look where each finger goes before you move.", title: "A new shape" },
      result: "Slow changes today become quick ones later.",
      skill: "Changing chords",
      title: "A second chord",
    },
    "second-note": {
      bridge: {
        text: "Take your time between them. There’s no rush.",
        title: "One, then the other",
      },
      canDo: "Move between two notes",
      newThing: { text: "See what changes and what stays still.", title: "A second note" },
      result: "Every tune is made of moves like this one.",
      skill: "Two notes",
      title: "Two notes",
    },
    "sixth-note": {
      bridge: {
        text: "The last part is the start of Twinkle, Twinkle, Little Star.",
        title: "It opens a new tune",
      },
      canDo: "Reach a sixth note and come back",
      newThing: { text: "It sits right after the five you know.", title: "One step further" },
      result: "Six notes hold some of the best-known tunes.",
      skill: "A sixth note",
      title: "A sixth note",
    },
    steady: {
      bridge: {
        text: "Give every note the same time and the same strength.",
        title: "Slow is good today",
      },
      canDo: "Keep the same sound from note to note",
      newThing: {
        text: "Let each note last. The next one starts when it ends.",
        title: "Long and even",
      },
      result: "Even notes sound good at any speed.",
      skill: "Steady sound",
      title: "A steady sound",
    },
    strum: {
      bridge: {
        text: "Four counts and you’re in. If you miss one, catch the next.",
        title: "Now the music moves",
      },
      canDo: "Strum once on every beat",
      newThing: {
        text: "Each strum falls on a beat, like a footstep.",
        title: "One, two, three, four",
      },
      result: "A steady beat makes people tap their feet.",
      skill: "Strumming on the beat",
      title: "Keep the beat",
    },
    "strum-twice": {
      bridge: { text: "Let your hand keep swinging, even between strums.", title: "Loose wrist" },
      canDo: "Strum down and up in time",
      newThing: { text: "Down on the beat, up in between.", title: "Two to a beat" },
      result: "That swing is the sound of a lot of songs.",
      skill: "Down and up strums",
      title: "Down and up",
    },
    "third-chord": {
      bridge: { text: "Try to move all your fingers together.", title: "Back and forth" },
      canDo: "Change to a third chord and back",
      newThing: {
        text: "Place one finger at a time, then play it all at once.",
        title: "Another shape",
      },
      result: "Three chords are enough for thousands of songs.",
      skill: "A third chord",
      title: "A third chord",
    },
    "third-note": {
      bridge: {
        text: "The last part is the start of a song you may know.",
        title: "Now they make a tune",
      },
      canDo: "Play three notes and the start of a tune",
      newThing: {
        text: "Find it on its own first. Then it joins the other two.",
        title: "A third note",
      },
      result: "Those three notes start a real tune.",
      skill: "Three notes",
      title: "Three notes, one tune",
    },
    twinkle: {
      bridge: { text: "Then the whole tune, from start to end.", title: "The middle first" },
      canDo: "Play Twinkle, Twinkle, Little Star",
      newThing: { text: "It starts and ends the same way.", title: "Hear it once" },
      result: "It ends the way it began, so there’s less to learn.",
      skill: "Twinkle, Twinkle, Little Star",
      title: "Twinkle, Twinkle, Little Star",
    },
    "twinkle-in-time": {
      bridge: { text: "The second time moves a little faster.", title: "Slow, then quicker" },
      canDo: "Play the same tune slow, then faster",
      newThing: {
        text: "It’s the tune you know. Now it moves with the beat.",
        title: "Slow first",
      },
      result: "Slow is where fast begins.",
      skill: "Speeding up",
      title: "Twinkle, a little faster",
    },
    "two-per-beat": {
      bridge: { text: "Try “one and two and” as you go.", title: "Count in your head" },
      canDo: "Fit two notes into one beat",
      newThing: { text: "The beat stays the same. Two notes share it.", title: "Twice as quick" },
      result: "That was your first tune, twice as quick.",
      skill: "Two notes to a beat",
      title: "Two notes to a beat",
    },
    "wide-leaps": {
      bridge: { text: "The last part is how Amazing Grace begins.", title: "Get ready to climb" },
      canDo: "Go from your lowest note to a high one and back",
      newThing: {
        text: "The tune climbs in big steps, then comes back down.",
        title: "A long way up",
      },
      result: "Big climbs are what give a tune its feeling.",
      skill: "Wide jumps",
      title: "From low to high",
    },
  },
  tunes: {
    "amazing-grace": "Amazing Grace",
    "au-clair-de-la-lune": "Au clair de la lune",
    "happy-birthday": "Happy Birthday",
    "jingle-bells": "Jingle Bells",
    "mary-had-a-little-lamb": "Mary Had a Little Lamb",
    "ode-to-joy": "Ode to Joy",
    twinkle: "Twinkle, Twinkle, Little Star",
    "when-the-saints": "When the Saints Go Marching In",
  },
};
