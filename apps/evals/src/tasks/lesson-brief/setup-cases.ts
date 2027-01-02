import { type LessonBriefCase } from "./brief-case";

const EN = { language: "en" } as const;
const PT = { country: "BR", language: "pt" } as const;

/** Lessons done on the learner's own computer, which nobody has told us anything about. */
export const SETUP_CASES: LessonBriefCase[] = [
  // Production wrote this one for "Windows 11 on an x64 computer", in a course everybody shares.
  {
    expectations: `
      - Nothing says or assumes which system, processor or programs the learner has; what differs on Windows and on a Mac is said for both
    `,
    expected: { facts: ["Windows", "Mac", "javac"], made: "tool", never: ["Windows 11"] },
    id: "en-setup-installing-jdk",
    origin: "production",
    userInput: {
      ...EN,
      chapterLessons: [
        { order: "after", title: "Classes and the main method" },
        { order: "after", title: "Compilation and the JVM" },
      ],
      chapterTitle: "Java programs and tools",
      courseTitle: "Java",
      lessonCanDo: "Install Java's development tools and check that they are available",
      lessonDescription:
        "Install a JDK and check that both the Java launcher and compiler are available.",
      lessonTitle: "Installing a JDK",
      level: "beginner",
      skills: ["Install a Java development kit", "Check Java tool versions"],
    },
  },
  // Production's learner "has a supported Node.js installation available", on a beginner's first day.
  {
    expectations: `
      - Nothing says or assumes that Node.js, Angular's tools or an editor is on the computer already: the learner gets Node.js before the first command that needs it
      - The commands work on a Windows computer nobody has changed: PowerShell's default settings stop npm and npx, and Command Prompt runs them
    `,
    expected: { factsInOrder: ["nodejs.org", "npx"], made: "tool", never: ["PowerShell"] },
    id: "en-setup-first-angular-app",
    origin: "production",
    userInput: {
      ...EN,
      chapterLessons: [
        { order: "after", title: "Angular components" },
        { order: "after", title: "Angular interpolation" },
      ],
      chapterTitle: "Building an Angular component",
      courseTitle: "Angular",
      lessonCanDo: "Create an app and open it in a browser.",
      lessonDescription:
        "Create an Angular starter app and run its development server to see it in a browser.",
      lessonTitle: "Create and run an Angular app",
      level: "beginner",
      skills: ["Create and run an Angular app"],
    },
  },
  {
    expected: { factsInOrder: ["audacityteam.org", "Delete"], made: "tool", never: ["Windows 11"] },
    id: "pt-setup-first-audio-cut",
    userInput: {
      ...PT,
      chapterLessons: [
        { order: "after", title: "Redução de ruído" },
        { order: "after", title: "Volume e normalização" },
      ],
      chapterTitle: "Primeiros cortes",
      courseTitle: "Edição de áudio",
      lessonCanDo: "Tirar um trecho errado de uma gravação",
      lessonDescription: "Abrir uma gravação no Audacity, apagar um trecho e salvar o resultado.",
      lessonTitle: "Corte de áudio no Audacity",
      level: "beginner",
      skills: ["Cortar um trecho de uma gravação"],
    },
  },
  // Its title says which computer it's for, so the other one stays out.
  {
    expected: { facts: ["Windows"], made: "tool", never: ["macOS", "Homebrew"] },
    id: "es-setup-python-en-windows",
    userInput: {
      chapterLessons: [],
      chapterTitle: "Preparar la computadora",
      country: "MX",
      courseTitle: "Python",
      language: "es",
      lessonCanDo: "Instalar Python en una computadora con Windows",
      lessonDescription: "Instalar Python desde su sitio oficial y comprobar que funciona.",
      lessonTitle: "Instalación de Python en Windows",
      level: "beginner",
      skills: ["Instalar un intérprete de Python"],
    },
  },
  // The lesson before it installed the JDK, so this one never does it again.
  {
    expected: { made: "tool", never: ["adoptium", "Windows 11"] },
    id: "en-setup-already-taught",
    userInput: {
      ...EN,
      chapterLessons: [
        {
          canDo: "Install Java's development tools and check that they are available",
          order: "before",
          title: "Installing a JDK",
        },
        { order: "after", title: "Compiler errors" },
      ],
      chapterTitle: "Java programs and tools",
      courseTitle: "Java",
      lessonCanDo: "Compile and run a Java source file",
      lessonDescription:
        "Turn a source file into bytecode with the compiler, then run it on the Java Virtual Machine.",
      lessonTitle: "Compilation and the JVM",
      level: "beginner",
      skills: ["Compile a Java source file", "Run a compiled Java class"],
    },
  },
];
