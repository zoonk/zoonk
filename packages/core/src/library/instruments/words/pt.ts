/* oxlint-disable max-lines -- Everything a path says in one language stays in one file. */
import { type LanguageWords } from "./language-words";

export const pt: LanguageWords = {
  chapters: {
    firstChords: { description: "Toque várias notas ao mesmo tempo", title: "Primeiros acordes" },
    firstSounds: {
      description: "Fique à vontade e faça suas primeiras notas",
      title: "Primeiros sons",
    },
    firstTune: {
      description: "Notas longas e curtas, e uma melodia de Beethoven",
      title: "Primeiras músicas",
    },
    inTime: { description: "Mantenha o ritmo, do devagar ao rápido", title: "No ritmo" },
    more: { description: "Os últimos sons que faltam para as grandes músicas", title: "Mais sons" },
    twoThings: { description: "Movimentos novos que abrem mais músicas", title: "Indo mais longe" },
    wholePiece: {
      description: "Da primeira à última nota, para mostrar a quem quiser",
      title: "Músicas inteiras",
    },
  },
  course: "Das primeiras notas a músicas inteiras, alguns minutos por vez",
  families: {
    bowed: {
      lessons: {
        concert: {
          body: {
            text: "Se algo escapar, siga em frente. Quase ninguém percebe.",
            title: "Respire fundo",
          },
        },
        "first-sound": {
          body: {
            picture: "Uma mão curvada sobre a ponta de um arco",
            text: "Segure o arco como se fosse um passarinho. Solte os ombros.",
            title: "Segure com leveza",
          },
          newThing: {
            text: "A linha mais grossa é a sua corda mais grossa. Um círculo vazio quer dizer nenhum dedo.",
            title: "Uma nota",
          },
        },
        "fourth-note": {
          body: {
            text: "Se soar um pouco fora, mexa o dedo só um tiquinho.",
            title: "Confie no ouvido",
          },
        },
        leaps: {
          body: {
            text: "Para mudar de corda, o braço todo se inclina um pouco. O arco continua reto.",
            title: "Incline o braço",
          },
        },
        "long-and-short": {
          body: {
            text: "Mova devagar nas notas longas, para ele durar até o fim.",
            title: "Economize o arco",
          },
        },
        "second-note": {
          body: {
            text: "Passe o arco devagar e nivelado. O peso dele já faz o som.",
            title: "Uma linha reta",
          },
          newThing: {
            text: "Os números são seus dedos, contados a partir do indicador.",
            title: "Uma segunda nota",
          },
        },
        "third-note": {
          body: {
            text: "Deixe eles caírem como martelinhos e depois relaxe.",
            title: "Solte os dedos de cima",
          },
        },
        "two-per-beat": {
          body: {
            text: "Notas rápidas pedem só um pedacinho dele, perto do meio.",
            title: "Use menos arco",
          },
        },
      },
      prompt: "Toque o que aparece.",
    },
    brass: {
      lessons: {
        concert: {
          body: {
            text: "Se algo escapar, siga em frente. Quase ninguém percebe.",
            title: "Respire fundo",
          },
        },
        "fifth-note": {
          body: {
            text: "Lábios cansados são normais no começo. Faça uma pausa curta quando precisar.",
            title: "Descanse os lábios",
          },
        },
        "first-sound": {
          body: {
            picture: "Uma pessoa soprando no bocal, vista de lado",
            text: "Feche os lábios e sopre até eles vibrarem. Depois faça o mesmo no bocal.",
            title: "Primeiro, vibre os lábios",
          },
        },
        leaps: {
          body: {
            text: "Sopre mais rápido para subir. Pressionar mais contra os lábios não ajuda.",
            title: "Ar mais rápido, nota mais aguda",
          },
        },
        "long-and-short": {
          body: {
            text: "Sopre a nota inteira, até o finzinho dela.",
            title: "Mantenha o ar andando",
          },
        },
        "second-note": {
          body: {
            text: "Encha a barriga, com os ombros parados. Ar cheio dá som cheio.",
            title: "Respire fundo e baixo",
          },
        },
        "third-note": {
          body: {
            text: "A mesma posição da mão pode dar várias notas. Lábios mais rápidos dão uma mais aguda.",
            title: "Quem escolhe são os lábios",
          },
        },
        "two-per-beat": {
          body: {
            text: "A língua começa cada nota enquanto o ar continua saindo.",
            title: "Diga “tá-tá”",
          },
        },
      },
      prompt: "Toque o que aparece.",
    },
    frets: {
      lessons: {
        concert: {
          body: {
            text: "Se algo escapar, siga em frente. Quase ninguém percebe.",
            title: "Respire fundo",
          },
        },
        "first-chord": {
          body: {
            text: "Apoie nas pontas deles. Pontas doloridas são normais no começo, dor não.",
            title: "Curve os dedos",
          },
          newThing: {
            text: "A linha mais grossa é a sua corda mais grossa, e um círculo vazio quer dizer nenhum dedo. Os números são seus dedos, contados a partir do indicador.",
            title: "Várias notas juntas",
          },
        },
        "first-notes": {
          body: {
            picture:
              "Uma pessoa sentada com o instrumento sobre uma perna, uma mão no braço e a outra sobre as cordas",
            text: "Sente com as costas retas e encoste o instrumento no corpo. Solte os ombros.",
            title: "Apoie na perna",
          },
          newThing: {
            text: "A linha mais grossa é a sua corda mais grossa, e um círculo vazio quer dizer nenhum dedo. Os números são seus dedos, contados a partir do indicador.",
            title: "Três notas",
          },
        },
        "fourth-note": {
          body: {
            text: "Deixe ele relaxado atrás do braço do instrumento. Mão tensa cansa rápido.",
            title: "Polegar solto",
          },
        },
        leaps: {
          body: {
            text: "A mão que toca fica por perto. Movimentos pequenos bastam.",
            title: "Toque de leve",
          },
        },
        steady: {
          body: {
            text: "Fique perto da barrinha de metal à frente do dedo. Ali precisa de menos força.",
            title: "Aperte com a ponta dos dedos",
          },
        },
        strum: {
          body: {
            text: "Solte ele. O próprio peso faz quase todo o trabalho.",
            title: "Deixe o braço cair",
          },
        },
      },
      prompt: "Toque o que aparece.",
    },
    keys: {
      lessons: {
        concert: {
          body: {
            text: "Se algo escapar, siga em frente. Quase ninguém percebe.",
            title: "Respire fundo",
          },
        },
        "first-chord": {
          body: {
            text: "Aperte as teclas no mesmo instante, como se fossem uma só.",
            title: "Todas de uma vez",
          },
        },
        "first-notes": {
          body: {
            picture: "Uma mão com os dedos curvados sobre as teclas",
            text: "Sente com as costas retas e finja que segura uma bolinha. Deixe os pulsos soltos.",
            title: "Curve os dedos",
          },
          newThing: {
            text: "Os números são seus dedos, contados a partir do polegar.",
            title: "Três notas",
          },
        },
        "four-chords": {
          newThing: {
            text: "Com ele, você tem os acordes de centenas de músicas.",
            title: "O último dos quatro",
          },
        },
        leaps: {
          body: {
            text: "Deixe os dedos perto das teclas, até na hora de saltar.",
            title: "Fique por perto",
          },
        },
        "sixth-note": {
          newThing: { text: "Abra um pouco a mão para alcançar.", title: "Um passo a mais" },
        },
        steady: {
          body: {
            text: "Segure a tecla até a próxima nota. Se soltar, o som para.",
            title: "Aperte e fique",
          },
        },
        strum: {
          canDo: "Tocar um acorde em cada tempo",
          newThing: {
            text: "Cada acorde cai num tempo, como um passo.",
            title: "Um, dois, três, quatro",
          },
          skill: "Acordes no tempo",
          title: "Mantenha o ritmo",
        },
        "strum-twice": {
          bridge: { text: "Fique perto das teclas e quique de leve.", title: "Pulso solto" },
          canDo: "Tocar um acorde duas vezes em um tempo",
          newThing: {
            text: "O tempo continua igual. O acorde soa duas vezes.",
            title: "Dois por tempo",
          },
          result: "Um quique leve faz a música andar.",
          skill: "Acordes rápidos",
          title: "Dois acordes por tempo",
        },
      },
      prompt: "Toque o que aparece.",
    },
    voice: {
      lessons: {
        "amazing-grace": { canDo: "Cantar Amazing Grace" },
        concert: {
          body: {
            text: "Se algo escapar, siga em frente. Quase ninguém percebe.",
            title: "Respire fundo",
          },
          canDo: "Cantar várias músicas seguidas",
        },
        "fifth-note": {
          body: {
            text: "Deixe o queixo solto. Se apertar, cante mais baixinho.",
            title: "Agudo sem forçar",
          },
        },
        "first-notes": {
          body: {
            picture:
              "Uma pessoa em pé, com a postura reta, cantando com uma mão na parte de baixo da barriga",
            text: "Encha a barriga, com os ombros parados. Nunca precisa forçar.",
            title: "Corpo ereto, ar embaixo",
          },
          bridge: {
            text: "Cante de boca fechada uma nota confortável e a gente parte dela.",
            title: "Comece onde for fácil",
          },
          canDo: "Cantar três notas e o começo de uma música",
          newThing: {
            text: "Cada uma é um pouco mais grave que a anterior. Primeiro ouça, depois cante de volta.",
            title: "Três notas",
          },
        },
        "happy-birthday": { canDo: "Cantar Parabéns pra Você" },
        "jingle-bells": { canDo: "Cantar o refrão de Bate o Sino" },
        leaps: {
          body: {
            text: "Imagine a próxima nota e então vá até ela.",
            title: "Ouça antes de cantar",
          },
        },
        "long-and-short": {
          body: {
            text: "Pegue ar em silêncio onde a música descansa.",
            title: "Respire entre as frases",
          },
        },
        "mary-had-a-little-lamb": { canDo: "Cantar uma música curta do começo ao fim" },
        "next-notes": { canDo: "Cantar o começo do Parabéns pra Você" },
        "ode-in-time": { canDo: "Cantar uma música inteira no ritmo" },
        "ode-to-joy": { canDo: "Cantar a Ode à Alegria" },
        saints: { canDo: "Cantar When the Saints Go Marching In" },
        steady: { body: { text: "Abra a boca e deixe o ar sair até o fim.", title: "Cante “ah”" } },
        twinkle: { canDo: "Cantar Brilha, Brilha, Estrelinha" },
        "twinkle-in-time": { canDo: "Cantar a mesma música devagar e depois mais rápido" },
        "two-per-beat": {
          body: { text: "Assim as notas rápidas saem claras e fáceis.", title: "Cante “lá-lá-lá”" },
        },
      },
      prompt: "Cante o que aparece.",
    },
    woodwind: {
      lessons: {
        concert: {
          body: {
            text: "Se algo escapar, siga em frente. Quase ninguém percebe.",
            title: "Respire fundo",
          },
        },
        "fifth-note": {
          body: {
            text: "Lábios cansados são normais no começo. Faça uma pausa curta quando precisar.",
            title: "Descanse os lábios",
          },
        },
        "first-sound": {
          body: {
            picture: "Uma pessoa tocando com o instrumento nos lábios e as duas mãos nele",
            text: "Respire fundo e baixo e sopre com calma. Suave e igual é melhor que forte.",
            title: "Um sopro leve e firme",
          },
        },
        leaps: {
          body: {
            text: "Alguns saltos mexem muitos dedos. Mexa todos no mesmo instante.",
            title: "Mexa todos juntos",
          },
        },
        "long-and-short": {
          body: {
            text: "Sopre a nota inteira, até o finzinho dela.",
            title: "Mantenha o ar andando",
          },
        },
        "second-note": {
          body: {
            text: "Use a parte macia dos dedos. A menor fresta muda o som.",
            title: "Sem frestas",
          },
        },
        "third-note": {
          body: {
            text: "Deixe eles pairando logo acima do lugar. Movimentos grandes atrasam você.",
            title: "Dedos por perto",
          },
        },
        "two-per-beat": {
          body: {
            text: "A língua começa cada nota enquanto o ar continua saindo.",
            title: "Diga “tá-tá”",
          },
        },
      },
      prompt: "Toque o que aparece.",
    },
  },
  instruments: {
    accordion: { aliases: ["sanfona", "acordeon", "acordeão de teclas"], name: "Acordeão" },
    altoSax: { aliases: ["saxofone alto", "sax", "saxofone"], name: "Sax alto" },
    bassGuitar: {
      aliases: ["baixo elétrico", "contrabaixo elétrico", "guitarra baixo", "contrabaixo"],
      name: "Baixo",
    },
    bassoon: { aliases: [], name: "Fagote" },
    cello: { aliases: ["cello", "celo"], name: "Violoncelo" },
    clarinet: { aliases: ["clarineta"], name: "Clarinete" },
    doubleBass: {
      aliases: ["baixo acústico", "contrabaixo de arco", "rabecão"],
      name: "Contrabaixo acústico",
    },
    flute: {
      aliases: ["flauta transversa", "flauta travessa", "flauta"],
      name: "Flauta transversal",
    },
    frenchHorn: { aliases: ["trompa francesa"], name: "Trompa" },
    guitar: {
      aliases: [
        "guitarra",
        "guitarra elétrica",
        "violão clássico",
        "violão popular",
        "violão acústico",
      ],
      name: "Violão",
    },
    mandolin: { aliases: [], name: "Bandolim" },
    oboe: { aliases: [], name: "Oboé" },
    piano: { aliases: ["teclado", "piano digital", "piano elétrico"], name: "Piano" },
    piccolo: { aliases: ["piccolo"], name: "Flautim" },
    sopranoSax: { aliases: ["saxofone soprano"], name: "Sax soprano" },
    tenorSax: { aliases: ["saxofone tenor"], name: "Sax tenor" },
    trombone: { aliases: ["trombone de vara"], name: "Trombone" },
    trumpet: { aliases: [], name: "Trompete" },
    tuba: { aliases: [], name: "Tuba" },
    ukulele: { aliases: ["uke", "ukelele"], name: "Ukulele" },
    viola: { aliases: ["viola clássica", "viola erudita"], name: "Viola de arco" },
    violin: { aliases: [], name: "Violino" },
    voice: { aliases: ["cantar", "voz", "técnica vocal", "canto popular"], name: "Canto" },
  },
  lessons: {
    "amazing-grace": {
      bridge: {
        text: "Essa música fica mais bonita quando ninguém corre.",
        title: "Devagar e com leveza",
      },
      canDo: "Tocar Amazing Grace",
      newThing: {
        text: "Esta balança de três em três: um, dois, três.",
        title: "Ouça a primeira metade",
      },
      result: "É nas músicas lentas que seu som cresce.",
      skill: "Amazing Grace",
      title: "Amazing Grace",
    },
    "bass-line": {
      bridge: { text: "Todo mundo segue as suas notas firmes.", title: "É você que segura tudo" },
      canDo: "Tocar a parte grave de uma música",
      newThing: { text: "Essas notas sustentam a música por baixo.", title: "A parte grave" },
      result: "É essa parte que mantém a banda unida.",
      skill: "A linha de baixo",
      title: "A linha de baixo",
    },
    "change-in-time": {
      bridge: { text: "Continue contando enquanto os dedos se mexem.", title: "Use o tempo vazio" },
      canDo: "Trocar de acorde sem perder o ritmo",
      newThing: { text: "O tempo vazio está ali para a sua troca.", title: "Um tempo para mudar" },
      result: "Manter o ritmo vale mais do que um acorde perfeito.",
      skill: "Troca no tempo",
      title: "Troque no tempo",
    },
    "chord-song": {
      bridge: {
        text: "Ouça a melodia na cabeça enquanto toca os acordes.",
        title: "A melodia, depois os acordes",
      },
      canDo: "Tocar os acordes de uma música",
      newThing: {
        text: "Dois acordes sustentam a melodia que você já conhece.",
        title: "A outra metade da música",
      },
      result: "Com esses acordes, alguém já pode cantar junto.",
      skill: "Acordes de uma música",
      title: "Acordes para uma música",
    },
    concert: {
      bridge: { text: "Chame alguém para ouvir, se quiser.", title: "Quatro músicas seguidas" },
      canDo: "Tocar várias músicas seguidas",
      result: "Quatro músicas seguidas já são um concerto.",
      skill: "Um pequeno concerto",
      title: "Seu primeiro concerto",
    },
    "fifth-note": {
      bridge: { text: "Suba, dê a volta e desça.", title: "As cinco em fila" },
      canDo: "Subir cinco notas e voltar",
      newThing: { text: "É a última que falta para uma melodia famosa.", title: "Uma quinta nota" },
      result: "Cinco notas bastam para centenas de músicas.",
      skill: "Cinco notas",
      title: "Cinco notas",
    },
    "first-chord": {
      bridge: {
        text: "A música espera enquanto seus dedos acham o lugar.",
        title: "Leve o tempo que precisar",
      },
      canDo: "Tocar seu primeiro acorde",
      newThing: {
        text: "Juntas elas formam um acorde. Coloque um dedo de cada vez.",
        title: "Várias notas juntas",
      },
      result: "Os dedos acham o acorde mais rápido a cada dia.",
      skill: "Primeiro acorde",
      title: "Seu primeiro acorde",
    },
    "first-notes": {
      bridge: {
        text: "Vá com calma. O Zoonk espera você.",
        title: "Deixe a tela onde você consiga ver",
      },
      canDo: "Tocar três notas e o começo de uma música",
      newThing: {
        text: "Cada uma tem seu lugar. Primeiro ouça, depois encontre.",
        title: "Três notas",
      },
      result: "Essas três notas são o começo de uma música de verdade.",
      skill: "Primeiras notas",
      title: "Suas primeiras notas",
    },
    "first-sound": {
      bridge: {
        text: "Vá com calma. O Zoonk espera você.",
        title: "Deixe a tela onde você consiga ver",
      },
      canDo: "Fazer um som longo e firme",
      newThing: { text: "Ouça uma vez. É esse som que você vai buscar.", title: "Uma nota" },
      result: "Todo mundo que toca começou com um som longo.",
      skill: "Primeiro som",
      title: "Seu primeiro som",
    },
    "four-chords": {
      bridge: {
        text: "Depois do último acorde, comece de novo pelo primeiro.",
        title: "Dando voltas",
      },
      canDo: "Dar a volta em quatro acordes e recomeçar",
      newThing: {
        text: "Centenas de músicas giram em torno desses quatro acordes.",
        title: "Os quatro famosos",
      },
      result: "Você vai começar a ouvir esses quatro acordes em todo lugar.",
      skill: "Quatro acordes em roda",
      title: "Quatro acordes, centenas de músicas",
    },
    "fourth-chord": {
      bridge: { text: "Vá tão devagar quanto quiser.", title: "Três acordes seguidos" },
      canDo: "Passar por três acordes seguidos",
      newThing: { text: "Vá com calma. Um dedo depois do outro.", title: "Mais um formato" },
      result: "Cada vez que você volta, o formato sai mais rápido.",
      skill: "Um quarto acorde",
      title: "Um quarto acorde",
    },
    "fourth-note": {
      bridge: {
        text: "A nota nova vem sozinha primeiro, depois ao lado de uma conhecida.",
        title: "Subir e voltar",
      },
      canDo: "Subir quatro notas e voltar",
      newThing: {
        text: "Ela vem logo depois das três que você conhece.",
        title: "Uma quarta nota",
      },
      result: "A maioria das músicas anda assim, passo a passo.",
      skill: "Uma quarta nota",
      title: "Mais uma nota",
    },
    "happy-birthday": {
      bridge: {
        text: "Aprenda por partes, depois mantenha o ritmo.",
        title: "Para a próxima festa",
      },
      canDo: "Tocar Parabéns pra Você",
      newThing: {
        text: "Essa você sabe de cor. O salto grande vem depois.",
        title: "Ouça a primeira metade",
      },
      result: "Sempre tem um aniversário chegando.",
      skill: "Parabéns pra Você",
      title: "Parabéns pra Você",
    },
    "hold-and-rest": {
      bridge: {
        text: "Um tempo em silêncio dura tanto quanto qualquer outro.",
        title: "Conte os espaços",
      },
      canDo: "Segurar notas longas e ficar em silêncio nas pausas",
      newThing: {
        text: "A pausa é um tempo sem som. Continue contando.",
        title: "O silêncio também conta",
      },
      result: "O silêncio também faz parte da música.",
      skill: "Notas longas e pausas",
      title: "Segure e descanse",
    },
    "jingle-bells": {
      bridge: { text: "A primeira metade volta com um final novo.", title: "Metade, depois tudo" },
      canDo: "Tocar o refrão de Bate o Sino",
      newThing: {
        text: "Você vai reconhecer na hora. Ela só precisa de cinco notas.",
        title: "Ouça a primeira metade",
      },
      result: "As mesmas notas voltam sempre. É por isso que ela gruda.",
      skill: "Bate o Sino",
      title: "Bate o Sino",
    },
    jump: {
      bridge: {
        text: "Hoje não tem nada novo para achar. Só muda a ordem.",
        title: "As mesmas notas, em outra ordem",
      },
      canDo: "Pular uma nota e chegar na certa",
      newThing: {
        text: "Vá da primeira nota para a última. Olhe antes de se mexer.",
        title: "Por cima da nota do meio",
      },
      result: "As músicas pulam assim o tempo todo.",
      skill: "Pular uma nota",
      title: "Pule uma nota",
    },
    leaps: {
      bridge: { text: "Fique de olho na próxima nota, não nesta.", title: "Olhe à frente" },
      canDo: "Saltar de uma nota grave para uma aguda",
      newThing: {
        text: "Essas notas não são vizinhas. Olhe a próxima antes de sair desta.",
        title: "Pulando notas",
      },
      result: "Olhar à frente faz o salto parecer menor.",
      skill: "Saltos maiores",
      title: "Saltos maiores",
    },
    "left-hand": {
      bridge: {
        text: "Pode parecer desajeitado. É normal.",
        title: "A mão direita pode descansar",
      },
      canDo: "Tocar uma música com a mão esquerda",
      newThing: {
        text: "É a mesma música, na outra mão. Comece com o dedo do meio.",
        title: "A outra mão",
      },
      result: "Cada mão aprende no seu ritmo.",
      skill: "Mão esquerda",
      title: "Sua mão esquerda",
    },
    "long-and-short": {
      bridge: {
        text: "As curtas passam logo. As longas não têm pressa.",
        title: "Deixe as longas durarem",
      },
      canDo: "Dar o tempo certo a notas longas e curtas",
      newThing: {
        text: "É uma canção francesa antiga. Algumas notas duram o dobro das outras.",
        title: "Ouça uma vez",
      },
      result: "As notas longas deixam a música respirar.",
      skill: "Notas longas e curtas",
      title: "Notas longas e curtas",
    },
    "mary-had-a-little-lamb": {
      bridge: { text: "O final vem primeiro, sozinho.", title: "Do começo ao fim" },
      canDo: "Tocar uma música curta do começo ao fim",
      newThing: {
        text: "Talvez você já tenha cantado essa. Você já conhece todas as notas.",
        title: "Ouça uma vez",
      },
      result: "Uma música inteira, da primeira à última nota.",
      skill: "Primeira música",
      title: "Sua primeira música",
    },
    "more-notes": {
      bridge: {
        text: "Ela vem sozinha primeiro, depois no meio das conhecidas.",
        title: "A nova com as antigas",
      },
      canDo: "Juntar uma nota nova às que você conhece",
      newThing: { text: "Ela fica ao lado de uma que você já conhece.", title: "Uma nota nova" },
      result: "Cada nota nova abre a porta para mais músicas.",
      skill: "Uma nota nova",
      title: "Uma nota nova",
    },
    "next-notes": {
      bridge: {
        text: "A última parte é o começo do Parabéns pra Você.",
        title: "Uma música que todos conhecem",
      },
      canDo: "Tocar o começo do Parabéns pra Você",
      newThing: {
        text: "Depois disso, você tem todas as notas das próximas músicas.",
        title: "Quase lá",
      },
      result: "Todas as notas das próximas músicas já estão aí.",
      skill: "Primeira frase do Parabéns",
      title: "O começo do Parabéns",
    },
    "ode-in-time": {
      bridge: { text: "Se uma nota escapar, entre na próxima.", title: "Siga em frente" },
      canDo: "Tocar uma música inteira no ritmo",
      newThing: {
        text: "A primeira nota fica um pouco mais. A seguinte é rápida.",
        title: "Uma longa, uma curta",
      },
      result: "Seguir em frente é o que faz virar música.",
      skill: "Uma música no ritmo",
      title: "Ode à Alegria, no ritmo",
    },
    "ode-to-joy": {
      bridge: {
        text: "As duas metades são quase iguais. Só muda o final.",
        title: "Metade, metade, depois tudo",
      },
      canDo: "Tocar a Ode à Alegria",
      newThing: {
        text: "A melodia de Beethoven só usa as cinco notas que você conhece.",
        title: "Ouça a primeira metade",
      },
      result: "Essa melodia emociona gente há duzentos anos.",
      skill: "Ode à Alegria",
      title: "Ode à Alegria",
    },
    "on-the-beat": {
      bridge: {
        text: "Conte até quatro e entre. Se perder uma, pegue a próxima.",
        title: "Agora a música anda",
      },
      canDo: "Acompanhar um ritmo firme",
      newThing: {
        text: "Cada nota cai num tempo, como um passo.",
        title: "Um, dois, três, quatro",
      },
      result: "Um ritmo firme faz todo mundo bater o pé.",
      skill: "Manter o ritmo",
      title: "Mantenha o ritmo",
    },
    saints: {
      bridge: {
        text: "Aprenda devagar, depois mantenha o ritmo.",
        title: "Uma música para marchar",
      },
      canDo: "Tocar When the Saints Go Marching In",
      newThing: {
        text: "As mesmas poucas notas começam uma frase atrás da outra.",
        title: "Ouça a primeira metade",
      },
      result: "Bandas de rua marcham com essa música há cem anos.",
      skill: "When the Saints Go Marching In",
      title: "When the Saints Go Marching In",
    },
    "second-chord": {
      bridge: {
        text: "Trocar com calma vale mais do que trocar rápido.",
        title: "Um acorde, depois o outro",
      },
      canDo: "Trocar entre dois acordes",
      newThing: { text: "Veja onde cada dedo vai antes de se mexer.", title: "Um formato novo" },
      result: "A troca lenta de hoje vira a rápida de amanhã.",
      skill: "Troca de acordes",
      title: "Um segundo acorde",
    },
    "second-note": {
      bridge: {
        text: "Vá com calma de uma para a outra. Não tem pressa.",
        title: "Uma, depois a outra",
      },
      canDo: "Passar de uma nota para outra",
      newThing: { text: "Veja o que muda e o que fica parado.", title: "Uma segunda nota" },
      result: "Toda música é feita de passagens como essa.",
      skill: "Duas notas",
      title: "Duas notas",
    },
    "sixth-note": {
      bridge: {
        text: "A última parte é o começo de Brilha, Brilha, Estrelinha.",
        title: "Ela abre outra música",
      },
      canDo: "Chegar na sexta nota e voltar",
      newThing: {
        text: "Ela vem logo depois das cinco que você conhece.",
        title: "Um passo a mais",
      },
      result: "Em seis notas cabem algumas das músicas mais conhecidas.",
      skill: "Uma sexta nota",
      title: "Uma sexta nota",
    },
    steady: {
      bridge: {
        text: "Dê a cada nota o mesmo tempo e a mesma força.",
        title: "Hoje é bom ir devagar",
      },
      canDo: "Manter o mesmo som de uma nota para outra",
      newThing: {
        text: "Deixe cada nota durar. A próxima começa quando ela termina.",
        title: "Longo e igual",
      },
      result: "Notas iguais soam bem em qualquer velocidade.",
      skill: "Som firme",
      title: "Um som firme",
    },
    strum: {
      bridge: {
        text: "Conte até quatro e entre. Se perder uma, pegue a próxima.",
        title: "Agora a música anda",
      },
      canDo: "Tocar uma vez em cada tempo",
      newThing: {
        text: "Cada batida cai num tempo, como um passo.",
        title: "Um, dois, três, quatro",
      },
      result: "Um ritmo firme faz todo mundo bater o pé.",
      skill: "Batida no tempo",
      title: "Mantenha o ritmo",
    },
    "strum-twice": {
      bridge: {
        text: "Deixe a mão balançar sem parar, até entre as batidas.",
        title: "Pulso solto",
      },
      canDo: "Tocar para baixo e para cima no ritmo",
      newThing: { text: "Para baixo no tempo, para cima no meio dele.", title: "Duas por tempo" },
      result: "Esse balanço é o som de muitas músicas.",
      skill: "Batida para baixo e para cima",
      title: "Para baixo e para cima",
    },
    "third-chord": {
      bridge: { text: "Tente mexer todos os dedos ao mesmo tempo.", title: "Ida e volta" },
      canDo: "Trocar para um terceiro acorde e voltar",
      newThing: {
        text: "Coloque um dedo de cada vez, depois toque tudo junto.",
        title: "Mais um formato",
      },
      result: "Três acordes bastam para milhares de músicas.",
      skill: "Um terceiro acorde",
      title: "Um terceiro acorde",
    },
    "third-note": {
      bridge: {
        text: "A última parte é o começo de uma canção que você talvez conheça.",
        title: "Agora elas viram música",
      },
      canDo: "Tocar três notas e o começo de uma música",
      newThing: {
        text: "Primeiro encontre ela sozinha. Depois ela se junta às outras duas.",
        title: "Uma terceira nota",
      },
      result: "Essas três notas são o começo de uma música de verdade.",
      skill: "Três notas",
      title: "Três notas, uma música",
    },
    twinkle: {
      bridge: { text: "Depois a música inteira, do começo ao fim.", title: "Primeiro o meio" },
      canDo: "Tocar Brilha, Brilha, Estrelinha",
      newThing: { text: "Ela começa e termina do mesmo jeito.", title: "Ouça uma vez" },
      result: "Ela termina como começou, então tem menos para aprender.",
      skill: "Brilha, Brilha, Estrelinha",
      title: "Brilha, Brilha, Estrelinha",
    },
    "twinkle-in-time": {
      bridge: {
        text: "Na segunda vez ela anda um pouco mais rápido.",
        title: "Devagar, depois mais rápido",
      },
      canDo: "Tocar a mesma música devagar e depois mais rápido",
      newThing: {
        text: "É a música que você conhece. Agora ela anda no ritmo.",
        title: "Primeiro devagar",
      },
      result: "É no devagar que o rápido começa.",
      skill: "Ganhar velocidade",
      title: "Estrelinha, um pouco mais rápido",
    },
    "two-per-beat": {
      bridge: { text: "Experimente “um e dois e” enquanto segue.", title: "Conte na cabeça" },
      canDo: "Encaixar duas notas em um tempo",
      newThing: {
        text: "O tempo continua igual. Duas notas dividem ele.",
        title: "O dobro da velocidade",
      },
      result: "Essa foi sua primeira música, com o dobro da velocidade.",
      skill: "Duas notas por tempo",
      title: "Duas notas por tempo",
    },
    "wide-leaps": {
      bridge: { text: "A última parte é o começo de Amazing Grace.", title: "Hora de subir" },
      canDo: "Ir da sua nota mais grave a uma aguda e voltar",
      newThing: {
        text: "A melodia sobe em passos grandes e depois desce.",
        title: "Uma longa subida",
      },
      result: "São as grandes subidas que dão emoção à música.",
      skill: "Saltos largos",
      title: "Do grave ao agudo",
    },
  },
  tunes: {
    "amazing-grace": "Amazing Grace",
    "au-clair-de-la-lune": "Au clair de la lune",
    "happy-birthday": "Parabéns pra Você",
    "jingle-bells": "Bate o Sino",
    "mary-had-a-little-lamb": "Maria Tinha um Cordeirinho",
    "ode-to-joy": "Ode à Alegria",
    twinkle: "Brilha, Brilha, Estrelinha",
    "when-the-saints": "When the Saints Go Marching In",
  },
};
