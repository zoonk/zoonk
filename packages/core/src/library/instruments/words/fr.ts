/* oxlint-disable max-lines -- Everything a path says in one language stays in one file. */
import { type LanguageWords } from "./language-words";

export const fr: LanguageWords = {
  chapters: {
    firstChords: { description: "Joue plusieurs notes à la fois", title: "Premiers accords" },
    firstSounds: {
      description: "Installe-toi bien et joue tes premières notes",
      title: "Premiers sons",
    },
    firstTune: {
      description: "Des notes longues et courtes, et un air de Beethoven",
      title: "Premiers airs",
    },
    inTime: { description: "Garde le rythme, du lent au rapide", title: "En rythme" },
    more: {
      description: "Les derniers sons qu’il te faut pour les grandes chansons",
      title: "Plus de sons",
    },
    twoThings: {
      description: "De nouveaux gestes qui ouvrent d’autres chansons",
      title: "Aller plus loin",
    },
    wholePiece: {
      description: "De la première note à la dernière, à partager",
      title: "Chansons entières",
    },
  },
  course: "De tes premières notes à des morceaux entiers, quelques minutes à la fois",
  families: {
    bowed: {
      lessons: {
        concert: {
          body: {
            text: "Si quelque chose t’échappe, continue. Presque personne ne le remarque.",
            title: "Respire un bon coup",
          },
        },
        "first-sound": {
          body: {
            picture: "Une main arrondie sur le bout d’un archet",
            text: "Tiens l’archet comme un petit oiseau. Relâche les épaules.",
            title: "Tiens-le légèrement",
          },
          newThing: {
            text: "La ligne la plus épaisse est ta corde la plus épaisse. Avec un cercle vide, tu ne poses aucun doigt.",
            title: "Une note",
          },
        },
        "fourth-note": {
          body: {
            text: "Si ça sonne un peu faux, déplace ton doigt d’un rien.",
            title: "Fie-toi à ton oreille",
          },
        },
        leaps: {
          body: {
            text: "Pour changer de corde, tout le bras s’incline un peu. L’archet reste droit.",
            title: "Incline le bras",
          },
        },
        "long-and-short": {
          body: {
            text: "Va lentement sur les notes longues, pour qu’il dure jusqu’au bout.",
            title: "Économise l’archet",
          },
        },
        "second-note": {
          body: {
            text: "Tire l’archet lentement, bien à plat. Son poids suffit à faire le son.",
            title: "Une ligne droite",
          },
          newThing: {
            text: "Les numéros sont tes doigts, comptés à partir de l’index.",
            title: "Une deuxième note",
          },
        },
        "third-note": {
          body: {
            text: "Qu’ils se posent comme de petits marteaux, puis se relâchent.",
            title: "Laisse tomber tes doigts",
          },
        },
        "two-per-beat": {
          body: {
            text: "Les notes rapides ne demandent qu’un petit bout, vers le milieu.",
            title: "Moins d’archet",
          },
        },
      },
      prompt: "Joue ce que tu vois.",
    },
    brass: {
      lessons: {
        concert: {
          body: {
            text: "Si quelque chose t’échappe, continue. Presque personne ne le remarque.",
            title: "Respire un bon coup",
          },
        },
        "fifth-note": {
          body: {
            text: "Des lèvres fatiguées, c’est normal au début. Fais une petite pause quand il le faut.",
            title: "Repose tes lèvres",
          },
        },
        "first-sound": {
          body: {
            picture: "Une personne souffle dans l’embouchure, vue de côté",
            text: "Ferme les lèvres et souffle jusqu’à ce qu’elles vibrent. Puis fais pareil dans l’embouchure.",
            title: "D’abord, fais vibrer tes lèvres",
          },
        },
        leaps: {
          body: {
            text: "Souffle plus vite pour monter. Appuyer plus fort sur les lèvres n’aide pas.",
            title: "Un souffle plus rapide, une note plus aiguë",
          },
        },
        "long-and-short": {
          body: {
            text: "Tiens la note entière, jusqu’à sa toute fin.",
            title: "Souffle sans t’arrêter",
          },
        },
        "second-note": {
          body: {
            text: "Remplis ton ventre, sans lever les épaules. Un grand souffle donne un son plein.",
            title: "Respire par le ventre",
          },
        },
        "third-note": {
          body: {
            text: "La même position de la main peut donner plusieurs notes. Des lèvres plus rapides en donnent une plus aiguë.",
            title: "Tes lèvres choisissent",
          },
        },
        "two-per-beat": {
          body: {
            text: "Ta langue lance chaque note pendant que tu continues de souffler.",
            title: "Dis « ta-ta »",
          },
        },
      },
      prompt: "Joue ce que tu vois.",
    },
    frets: {
      lessons: {
        concert: {
          body: {
            text: "Si quelque chose t’échappe, continue. Presque personne ne le remarque.",
            title: "Respire un bon coup",
          },
        },
        "first-chord": {
          body: {
            text: "Pose-les sur leur pointe. Le bout des doigts sensible, c’est normal au début, la douleur non.",
            title: "Arrondis les doigts",
          },
          newThing: {
            text: "La ligne la plus épaisse est ta corde la plus épaisse, et un cercle vide veut dire aucun doigt. Les numéros sont tes doigts, comptés à partir de l’index.",
            title: "Plusieurs notes à la fois",
          },
        },
        "first-notes": {
          body: {
            picture:
              "Une personne assise, l’instrument sur une jambe, une main sur le manche et l’autre au-dessus des cordes",
            text: "Garde le dos droit et appuie l’instrument contre toi. Relâche les épaules.",
            title: "Pose-le sur ta jambe",
          },
          newThing: {
            text: "La ligne la plus épaisse est ta corde la plus épaisse, et un cercle vide veut dire aucun doigt. Les numéros sont tes doigts, comptés à partir de l’index.",
            title: "Trois notes",
          },
        },
        "fourth-note": {
          body: {
            text: "Garde-le souple derrière le manche. Une main crispée fatigue vite.",
            title: "Pouce détendu",
          },
        },
        leaps: {
          body: {
            text: "La main qui joue reste tout près. De petits gestes suffisent.",
            title: "Pince doucement",
          },
        },
        steady: {
          body: {
            text: "Reste tout près de la barrette de métal devant ton doigt. Il y faut moins de force.",
            title: "Appuie du bout des doigts",
          },
        },
        strum: {
          body: {
            text: "Garde-le souple. Son poids fait presque tout le travail.",
            title: "Laisse tomber ton bras",
          },
        },
      },
      prompt: "Joue ce que tu vois.",
    },
    keys: {
      lessons: {
        concert: {
          body: {
            text: "Si quelque chose t’échappe, continue. Presque personne ne le remarque.",
            title: "Respire un bon coup",
          },
        },
        "first-chord": {
          body: {
            text: "Appuie sur les touches au même instant, comme si c’était une seule.",
            title: "Toutes à la fois",
          },
        },
        "first-notes": {
          body: {
            picture: "Une main aux doigts arrondis sur les touches",
            text: "Assieds-toi le dos droit, comme si tu tenais une petite balle. Garde les poignets souples.",
            title: "Arrondis les doigts",
          },
          newThing: {
            text: "Les numéros sont tes doigts, comptés à partir du pouce.",
            title: "Trois notes",
          },
        },
        "four-chords": {
          newThing: {
            text: "Avec lui, tu as les accords de centaines de chansons.",
            title: "Le dernier des quatre",
          },
        },
        leaps: {
          body: {
            text: "Garde les doigts près des touches, même quand tu sautes.",
            title: "Reste tout près",
          },
        },
        "sixth-note": {
          newThing: { text: "Ouvre un peu la main pour l’atteindre.", title: "Un pas de plus" },
        },
        steady: {
          body: {
            text: "Garde la touche enfoncée jusqu’à la note suivante. Si tu la lâches, le son s’arrête.",
            title: "Appuie et reste",
          },
        },
        strum: {
          canDo: "Jouer un accord sur chaque temps",
          newThing: {
            text: "Chaque accord tombe sur un temps, comme un pas.",
            title: "Un, deux, trois, quatre",
          },
          skill: "Accords en rythme",
          title: "Garde le rythme",
        },
        "strum-twice": {
          bridge: { text: "Reste près des touches et rebondis un peu.", title: "Poignet souple" },
          canDo: "Jouer un accord deux fois dans un temps",
          newThing: {
            text: "Le temps ne change pas. L’accord sonne deux fois.",
            title: "Deux par temps",
          },
          result: "Un léger rebond fait avancer la chanson.",
          skill: "Accords rapides",
          title: "Deux accords par temps",
        },
      },
      prompt: "Joue ce que tu vois.",
    },
    voice: {
      lessons: {
        "amazing-grace": { canDo: "Chanter Amazing Grace" },
        concert: {
          body: {
            text: "Si quelque chose t’échappe, continue. Presque personne ne le remarque.",
            title: "Respire un bon coup",
          },
          canDo: "Chanter plusieurs airs à la suite",
        },
        "fifth-note": {
          body: {
            text: "Garde la mâchoire souple. Si ça serre, chante plus doucement.",
            title: "Aigu sans forcer",
          },
        },
        "first-notes": {
          body: {
            picture: "Une personne chante debout, bien droite, une main sur le bas du ventre",
            text: "Remplis ton ventre, sans lever les épaules. Tu n’as jamais besoin de forcer.",
            title: "Le corps droit, le souffle en bas",
          },
          bridge: {
            text: "Fredonne une note confortable et on part de là.",
            title: "Commence là où c’est facile",
          },
          canDo: "Chanter trois notes et le début d’un air",
          newThing: {
            text: "Chacune est un peu plus grave que la précédente. Écoute d’abord, puis chante-la.",
            title: "Trois notes",
          },
        },
        "happy-birthday": { canDo: "Chanter Joyeux anniversaire" },
        "jingle-bells": { canDo: "Chanter le refrain de Vive le vent" },
        leaps: {
          body: {
            text: "Imagine la prochaine note, puis va vers elle.",
            title: "Entends-la avant de la chanter",
          },
        },
        "long-and-short": {
          body: {
            text: "Prends de l’air sans bruit là où la mélodie se pose.",
            title: "Respire entre les phrases",
          },
        },
        "mary-had-a-little-lamb": { canDo: "Chanter un petit air du début à la fin" },
        "next-notes": { canDo: "Chanter le début de Joyeux anniversaire" },
        "ode-in-time": { canDo: "Chanter un air entier en rythme" },
        "ode-to-joy": { canDo: "Chanter l’Hymne à la joie" },
        saints: { canDo: "Chanter Oh When the Saints" },
        steady: {
          body: {
            text: "Ouvre la bouche et laisse couler le souffle jusqu’au bout.",
            title: "Chante « ah »",
          },
        },
        twinkle: { canDo: "Chanter Ah ! vous dirai-je, maman" },
        "twinkle-in-time": { canDo: "Chanter le même air lentement, puis plus vite" },
        "two-per-beat": {
          body: {
            text: "Les notes rapides restent claires et faciles.",
            title: "Chante « la-la-la »",
          },
        },
      },
      prompt: "Chante ce que tu vois.",
    },
    woodwind: {
      lessons: {
        concert: {
          body: {
            text: "Si quelque chose t’échappe, continue. Presque personne ne le remarque.",
            title: "Respire un bon coup",
          },
        },
        "fifth-note": {
          body: {
            text: "Des lèvres fatiguées, c’est normal au début. Fais une petite pause quand il le faut.",
            title: "Repose tes lèvres",
          },
        },
        "first-sound": {
          body: {
            picture: "Une personne joue, l’instrument aux lèvres et les deux mains dessus",
            text: "Respire par le ventre et souffle doucement. Doux et égal vaut mieux que fort.",
            title: "Un souffle doux et régulier",
          },
        },
        leaps: {
          body: {
            text: "Certains sauts bougent beaucoup de doigts. Qu’ils partent tous au même instant.",
            title: "Bouge-les ensemble",
          },
        },
        "long-and-short": {
          body: {
            text: "Tiens la note entière, jusqu’à sa toute fin.",
            title: "Souffle sans t’arrêter",
          },
        },
        "second-note": {
          body: {
            text: "Sers-toi du gras des doigts. Le plus petit vide change le son.",
            title: "Sans fuite",
          },
        },
        "third-note": {
          body: {
            text: "Qu’ils flottent juste au-dessus de leur place. Les grands gestes te ralentissent.",
            title: "Garde les doigts tout près",
          },
        },
        "two-per-beat": {
          body: {
            text: "Ta langue lance chaque note pendant que tu continues de souffler.",
            title: "Dis « ta-ta »",
          },
        },
      },
      prompt: "Joue ce que tu vois.",
    },
  },
  instruments: {
    accordion: { aliases: ["accordéon piano", "accordéon à touches piano"], name: "Accordéon" },
    altoSax: { aliases: ["sax alto", "sax", "saxo", "saxophone"], name: "Saxophone alto" },
    bassGuitar: { aliases: ["guitare basse", "basse électrique"], name: "Basse" },
    bassoon: { aliases: [], name: "Basson" },
    cello: { aliases: ["cello"], name: "Violoncelle" },
    clarinet: { aliases: [], name: "Clarinette" },
    doubleBass: { aliases: [], name: "Contrebasse" },
    flute: { aliases: ["traversière", "flûte"], name: "Flûte traversière" },
    frenchHorn: { aliases: ["cor", "cor français"], name: "Cor d’harmonie" },
    guitar: {
      aliases: ["guitare acoustique", "guitare électrique", "guitare classique", "guitare folk"],
      name: "Guitare",
    },
    mandolin: { aliases: [], name: "Mandoline" },
    oboe: { aliases: [], name: "Hautbois" },
    piano: { aliases: ["clavier", "piano numérique"], name: "Piano" },
    piccolo: { aliases: ["petite flûte"], name: "Piccolo" },
    sopranoSax: { aliases: ["sax soprano", "saxo soprano"], name: "Saxophone soprano" },
    tenorSax: { aliases: ["sax ténor", "saxo ténor"], name: "Saxophone ténor" },
    trombone: { aliases: ["trombone à coulisse"], name: "Trombone" },
    trumpet: { aliases: [], name: "Trompette" },
    tuba: { aliases: [], name: "Tuba" },
    ukulele: { aliases: ["ukulele", "uke"], name: "Ukulélé" },
    viola: { aliases: ["violon alto"], name: "Alto" },
    violin: { aliases: [], name: "Violon" },
    voice: { aliases: ["chanter", "voix"], name: "Chant" },
  },
  lessons: {
    "amazing-grace": {
      bridge: { text: "Cet air est plus beau quand personne ne se presse.", title: "Lent et doux" },
      canDo: "Jouer Amazing Grace",
      newThing: {
        text: "Celui-ci se balance par trois : un, deux, trois.",
        title: "Écoute la première moitié",
      },
      result: "C’est dans les airs lents que ton son grandit.",
      skill: "Amazing Grace",
      title: "Amazing Grace",
    },
    "bass-line": {
      bridge: {
        text: "Les autres suivent tes notes régulières.",
        title: "C’est toi qui tiens tout",
      },
      canDo: "Jouer la partie grave d’une chanson",
      newThing: { text: "Ces notes portent la chanson par en dessous.", title: "La partie grave" },
      result: "C’est cette partie qui tient un groupe ensemble.",
      skill: "La ligne de basse",
      title: "La ligne de basse",
    },
    "change-in-time": {
      bridge: {
        text: "Continue de compter pendant que tes doigts bougent.",
        title: "Sers-toi du temps vide",
      },
      canDo: "Changer d’accord sans perdre le rythme",
      newThing: {
        text: "Le temps vide est là pour ton changement.",
        title: "Un temps pour bouger",
      },
      result: "Garder le rythme compte plus qu’un accord parfait.",
      skill: "Changer en rythme",
      title: "Change en rythme",
    },
    "chord-song": {
      bridge: {
        text: "Entends l’air dans ta tête pendant que tu joues les accords.",
        title: "L’air, puis ses accords",
      },
      canDo: "Jouer les accords d’une chanson",
      newThing: {
        text: "Deux accords portent l’air que tu connais déjà.",
        title: "L’autre moitié de l’air",
      },
      result: "Avec ces accords, quelqu’un peut déjà chanter.",
      skill: "Accords d’une chanson",
      title: "Des accords pour un air",
    },
    concert: {
      bridge: { text: "Invite quelqu’un à écouter, si tu veux.", title: "Quatre airs à la suite" },
      canDo: "Jouer plusieurs airs à la suite",
      result: "Quatre airs à la suite, c’est un concert.",
      skill: "Un petit concert",
      title: "Ton premier concert",
    },
    "fifth-note": {
      bridge: { text: "Monte, fais demi-tour et redescends.", title: "Les cinq à la suite" },
      canDo: "Monter cinq notes et redescendre",
      newThing: {
        text: "C’est la dernière qu’il te faut pour un air célèbre.",
        title: "Une cinquième note",
      },
      result: "Cinq notes suffisent pour des centaines d’airs.",
      skill: "Cinq notes",
      title: "Cinq notes",
    },
    "first-chord": {
      bridge: {
        text: "La musique attend que tes doigts trouvent leur place.",
        title: "Prends tout ton temps",
      },
      canDo: "Jouer ton premier accord",
      newThing: {
        text: "Ensemble, elles forment un accord. Pose un doigt à la fois.",
        title: "Plusieurs notes à la fois",
      },
      result: "Les doigts trouvent un accord plus vite chaque jour.",
      skill: "Premier accord",
      title: "Ton premier accord",
    },
    "first-notes": {
      bridge: { text: "Prends ton temps. Zoonk t’attend.", title: "Garde l’écran bien en vue" },
      canDo: "Jouer trois notes et le début d’un air",
      newThing: {
        text: "Chacune a sa place. Écoute d’abord, puis trouve-la.",
        title: "Trois notes",
      },
      result: "Ces trois notes sont le début d’un vrai air.",
      skill: "Premières notes",
      title: "Tes premières notes",
    },
    "first-sound": {
      bridge: { text: "Prends ton temps. Zoonk t’attend.", title: "Garde l’écran bien en vue" },
      canDo: "Faire un son long et régulier",
      newThing: { text: "Écoute-la une fois. C’est le son à chercher.", title: "Une note" },
      result: "On commence toujours par un seul son long.",
      skill: "Premier son",
      title: "Ton premier son",
    },
    "four-chords": {
      bridge: { text: "Après le dernier accord, reprends au premier.", title: "Encore un tour" },
      canDo: "Faire le tour de quatre accords et recommencer",
      newThing: {
        text: "Des centaines de chansons tournent sur ces quatre accords.",
        title: "Les quatre célèbres",
      },
      result: "Tu vas commencer à entendre ces quatre accords partout.",
      skill: "Quatre accords en boucle",
      title: "Quatre accords, des centaines de chansons",
    },
    "fourth-chord": {
      bridge: { text: "Va aussi lentement que tu veux.", title: "Trois accords à la suite" },
      canDo: "Enchaîner trois accords",
      newThing: { text: "Prends ton temps. Un doigt après l’autre.", title: "Encore une forme" },
      result: "Chaque fois que tu y reviens, la forme vient plus vite.",
      skill: "Un quatrième accord",
      title: "Un quatrième accord",
    },
    "fourth-note": {
      bridge: {
        text: "La nouvelle vient seule d’abord, puis à côté d’une que tu connais.",
        title: "Monter et redescendre",
      },
      canDo: "Monter quatre notes et redescendre",
      newThing: {
        text: "Elle vient juste après les trois que tu connais.",
        title: "Une quatrième note",
      },
      result: "La plupart des airs avancent ainsi, pas à pas.",
      skill: "Une quatrième note",
      title: "Une note de plus",
    },
    "happy-birthday": {
      bridge: {
        text: "Apprends-la par morceaux, puis garde le rythme.",
        title: "Pour la prochaine fête",
      },
      canDo: "Jouer Joyeux anniversaire",
      newThing: {
        text: "Celle-ci, tu la connais par cœur. Le grand saut vient plus tard.",
        title: "Écoute la première moitié",
      },
      result: "Il y a toujours un anniversaire qui approche.",
      skill: "Joyeux anniversaire",
      title: "Joyeux anniversaire",
    },
    "hold-and-rest": {
      bridge: { text: "Un temps de silence dure autant qu’un autre.", title: "Compte les vides" },
      canDo: "Tenir les notes longues et se taire pendant les silences",
      newThing: {
        text: "Un silence est un temps sans son. Continue de compter.",
        title: "Le silence compte aussi",
      },
      result: "Le silence fait aussi partie de la musique.",
      skill: "Notes tenues et silences",
      title: "Tenir et se taire",
    },
    "jingle-bells": {
      bridge: {
        text: "La première moitié revient avec une nouvelle fin.",
        title: "La moitié, puis tout",
      },
      canDo: "Jouer le refrain de Vive le vent",
      newThing: {
        text: "Tu vas le reconnaître tout de suite. Il ne lui faut que cinq notes.",
        title: "Écoute la première moitié",
      },
      result: "Les mêmes notes reviennent sans cesse. C’est pour ça qu’il reste en tête.",
      skill: "Vive le vent",
      title: "Vive le vent",
    },
    jump: {
      bridge: {
        text: "Rien de nouveau à trouver aujourd’hui. Seul l’ordre change.",
        title: "Mêmes notes, autre ordre",
      },
      canDo: "Sauter une note et arriver sur la bonne",
      newThing: {
        text: "Va de la première note à la dernière. Regarde avant de bouger.",
        title: "Par-dessus celle du milieu",
      },
      result: "Les airs sautent comme ça tout le temps.",
      skill: "Sauter une note",
      title: "Saute une note",
    },
    leaps: {
      bridge: {
        text: "Garde les yeux sur la prochaine note, pas sur celle-ci.",
        title: "Regarde devant",
      },
      canDo: "Sauter d’une note grave à une note aiguë",
      newThing: {
        text: "Ces notes ne sont pas voisines. Regarde la suivante avant de quitter celle-ci.",
        title: "En sautant",
      },
      result: "Regarder devant rend les sauts plus petits.",
      skill: "Grands sauts",
      title: "De plus grands sauts",
    },
    "left-hand": {
      bridge: {
        text: "Ça peut sembler maladroit. C’est normal.",
        title: "Ta main droite peut se reposer",
      },
      canDo: "Jouer un air de la main gauche",
      newThing: {
        text: "C’est le même air, avec l’autre main. Commence par le majeur.",
        title: "L’autre main",
      },
      result: "Chaque main apprend à son rythme.",
      skill: "Main gauche",
      title: "Ta main gauche",
    },
    "long-and-short": {
      bridge: {
        text: "Les courtes passent vite. Les longues prennent leur temps.",
        title: "Laisse durer les longues",
      },
      canDo: "Donner leur temps aux notes longues et courtes",
      newThing: {
        text: "C’est une vieille chanson que tu connais sûrement. Certaines notes durent deux fois plus longtemps.",
        title: "Écoute-le une fois",
      },
      result: "Les notes longues laissent respirer un air.",
      skill: "Notes longues et courtes",
      title: "Notes longues et courtes",
    },
    "mary-had-a-little-lamb": {
      bridge: { text: "La fin vient d’abord, toute seule.", title: "Du début à la fin" },
      canDo: "Jouer un petit air du début à la fin",
      newThing: {
        text: "Tu l’as peut-être déjà chanté. Tu connais déjà toutes ses notes.",
        title: "Écoute-le une fois",
      },
      result: "Un air entier, de la première note à la dernière.",
      skill: "Premier air",
      title: "Ton premier air",
    },
    "more-notes": {
      bridge: {
        text: "Elle vient seule d’abord, puis parmi celles que tu connais.",
        title: "La nouvelle avec les autres",
      },
      canDo: "Ajouter une note à celles que tu connais",
      newThing: { text: "Elle est à côté d’une que tu connais déjà.", title: "Une nouvelle note" },
      result: "Chaque nouvelle note ouvre la porte à d’autres airs.",
      skill: "Une nouvelle note",
      title: "Une nouvelle note",
    },
    "next-notes": {
      bridge: {
        text: "La dernière partie est le début de Joyeux anniversaire.",
        title: "Une chanson que tout le monde connaît",
      },
      canDo: "Jouer le début de Joyeux anniversaire",
      newThing: {
        text: "Après ça, tu as toutes les notes des prochains airs.",
        title: "On y est presque",
      },
      result: "Toutes les notes des prochains airs sont là.",
      skill: "Début de Joyeux anniversaire",
      title: "Le début de Joyeux anniversaire",
    },
    "ode-in-time": {
      bridge: { text: "Si une note t’échappe, reprends à la suivante.", title: "Continue" },
      canDo: "Jouer un air entier en rythme",
      newThing: {
        text: "La première note reste un peu plus. La suivante est rapide.",
        title: "Une longue, une courte",
      },
      result: "C’est en continuant qu’on fait de la musique.",
      skill: "Un air en rythme",
      title: "L’Hymne à la joie, en rythme",
    },
    "ode-to-joy": {
      bridge: {
        text: "Les deux moitiés sont presque pareilles. Seule la fin change.",
        title: "Une moitié, l’autre, puis tout",
      },
      canDo: "Jouer l’Hymne à la joie",
      newThing: {
        text: "L’air de Beethoven n’utilise que les cinq notes que tu connais.",
        title: "Écoute la première moitié",
      },
      result: "On aime cet air depuis deux cents ans.",
      skill: "Hymne à la joie",
      title: "Hymne à la joie",
    },
    "on-the-beat": {
      bridge: {
        text: "Compte quatre temps et entre. Si tu en rates une, prends la suivante.",
        title: "Maintenant, la musique avance",
      },
      canDo: "Suivre un rythme régulier",
      newThing: {
        text: "Chaque note tombe sur un temps, comme un pas.",
        title: "Un, deux, trois, quatre",
      },
      result: "Un rythme régulier fait taper du pied.",
      skill: "Garder le rythme",
      title: "Garde le rythme",
    },
    saints: {
      bridge: {
        text: "Apprends-la lentement, puis garde le rythme.",
        title: "Une chanson pour défiler",
      },
      canDo: "Jouer Oh When the Saints",
      newThing: {
        text: "Les mêmes notes ouvrent une phrase après l’autre.",
        title: "Écoute la première moitié",
      },
      result: "Les fanfares défilent sur cette chanson depuis cent ans.",
      skill: "Oh When the Saints",
      title: "Oh When the Saints",
    },
    "second-chord": {
      bridge: {
        text: "Un changement calme vaut mieux qu’un changement rapide.",
        title: "Un accord, puis l’autre",
      },
      canDo: "Passer d’un accord à l’autre",
      newThing: {
        text: "Regarde où va chaque doigt avant de bouger.",
        title: "Une nouvelle forme",
      },
      result: "Les changements lents d’aujourd’hui seront rapides demain.",
      skill: "Changer d’accord",
      title: "Un deuxième accord",
    },
    "second-note": {
      bridge: {
        text: "Prends ton temps entre les deux. Rien ne presse.",
        title: "L’une, puis l’autre",
      },
      canDo: "Passer d’une note à l’autre",
      newThing: {
        text: "Regarde ce qui change et ce qui ne bouge pas.",
        title: "Une deuxième note",
      },
      result: "Tous les airs sont faits de passages comme celui-ci.",
      skill: "Deux notes",
      title: "Deux notes",
    },
    "sixth-note": {
      bridge: {
        text: "La dernière partie est le début de Ah ! vous dirai-je, maman.",
        title: "Elle ouvre un nouvel air",
      },
      canDo: "Atteindre une sixième note et revenir",
      newThing: {
        text: "Elle vient juste après les cinq que tu connais.",
        title: "Un pas de plus",
      },
      result: "Six notes suffisent pour des airs que tout le monde connaît.",
      skill: "Une sixième note",
      title: "Une sixième note",
    },
    steady: {
      bridge: {
        text: "Donne à chaque note le même temps et la même force.",
        title: "Aujourd’hui, on va lentement",
      },
      canDo: "Garder le même son d’une note à l’autre",
      newThing: {
        text: "Laisse durer chaque note. La suivante commence quand elle finit.",
        title: "Long et égal",
      },
      result: "Des notes égales sonnent bien à toute vitesse.",
      skill: "Son régulier",
      title: "Un son régulier",
    },
    strum: {
      bridge: {
        text: "Compte quatre temps et entre. Si tu en rates un, prends le suivant.",
        title: "Maintenant, la musique avance",
      },
      canDo: "Gratter une fois sur chaque temps",
      newThing: {
        text: "Chaque coup tombe sur un temps, comme un pas.",
        title: "Un, deux, trois, quatre",
      },
      result: "Un rythme régulier fait taper du pied.",
      skill: "Gratter en rythme",
      title: "Garde le rythme",
    },
    "strum-twice": {
      bridge: {
        text: "Laisse ta main se balancer, même entre les coups.",
        title: "Poignet souple",
      },
      canDo: "Gratter vers le bas et vers le haut en rythme",
      newThing: {
        text: "Vers le bas sur le temps, vers le haut entre deux.",
        title: "Deux par temps",
      },
      result: "Ce balancement, c’est le son de beaucoup de chansons.",
      skill: "Gratter en bas et en haut",
      title: "En bas, en haut",
    },
    "third-chord": {
      bridge: { text: "Essaie de bouger tous les doigts ensemble.", title: "Aller et retour" },
      canDo: "Passer à un troisième accord et revenir",
      newThing: {
        text: "Pose un doigt à la fois, puis joue tout ensemble.",
        title: "Une autre forme",
      },
      result: "Trois accords suffisent pour des milliers de chansons.",
      skill: "Un troisième accord",
      title: "Un troisième accord",
    },
    "third-note": {
      bridge: {
        text: "La dernière partie est le début d’une chanson que tu connais peut-être.",
        title: "Maintenant, c’est un air",
      },
      canDo: "Jouer trois notes et le début d’un air",
      newThing: {
        text: "Trouve-la d’abord toute seule. Puis elle rejoint les deux autres.",
        title: "Une troisième note",
      },
      result: "Ces trois notes sont le début d’un vrai air.",
      skill: "Trois notes",
      title: "Trois notes, un air",
    },
    twinkle: {
      bridge: { text: "Puis l’air entier, du début à la fin.", title: "Le milieu d’abord" },
      canDo: "Jouer Ah ! vous dirai-je, maman",
      newThing: { text: "Il commence et finit de la même façon.", title: "Écoute-le une fois" },
      result: "Il finit comme il a commencé : il y a moins à apprendre.",
      skill: "Ah ! vous dirai-je, maman",
      title: "Ah ! vous dirai-je, maman",
    },
    "twinkle-in-time": {
      bridge: { text: "La deuxième fois va un peu plus vite.", title: "Lentement, puis plus vite" },
      canDo: "Jouer le même air lentement, puis plus vite",
      newThing: {
        text: "C’est l’air que tu connais. Maintenant, il avance en rythme.",
        title: "D’abord lentement",
      },
      result: "La vitesse commence par la lenteur.",
      skill: "Prendre de la vitesse",
      title: "Le même air, un peu plus vite",
    },
    "two-per-beat": {
      bridge: { text: "Essaie « un et deux et » en avançant.", title: "Compte dans ta tête" },
      canDo: "Placer deux notes dans un temps",
      newThing: {
        text: "Le temps ne change pas. Deux notes se le partagent.",
        title: "Deux fois plus vite",
      },
      result: "C’était ton premier air, deux fois plus vite.",
      skill: "Deux notes par temps",
      title: "Deux notes par temps",
    },
    "wide-leaps": {
      bridge: { text: "La dernière partie est le début d’Amazing Grace.", title: "Ça va monter" },
      canDo: "Aller de ta note la plus grave à une aiguë et revenir",
      newThing: { text: "L’air monte à grands pas, puis redescend.", title: "Une longue montée" },
      result: "Les grandes montées donnent son émotion à un air.",
      skill: "Très grands sauts",
      title: "Du grave à l’aigu",
    },
  },
  tunes: {
    "amazing-grace": "Amazing Grace",
    "au-clair-de-la-lune": "Au clair de la lune",
    "happy-birthday": "Joyeux anniversaire",
    "jingle-bells": "Vive le vent",
    "mary-had-a-little-lamb": "Marie avait un petit agneau",
    "ode-to-joy": "Hymne à la joie",
    twinkle: "Ah ! vous dirai-je, maman",
    "when-the-saints": "Oh When the Saints",
  },
};
