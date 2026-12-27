```json
{
  "title": "Por que a dívida do cartão cresce tão rápido",
  "ideas": [
    {
      "label": "Pra que serve saber",
      "icon": "credit card",
      "about": "Pra saber se o que você paga está mesmo diminuindo a dívida.",
      "text": "Mostra por que pagar só o mínimo quase não baixa a dívida."
    },
    {
      "label": "Juros e pagamento",
      "icon": "percent sign",
      "about": "O que entra na dívida todo mês, e o que sai dela.",
      "text": "O pagamento cobre primeiro os juros. Só o resto baixa a dívida."
    },
    {
      "label": "Cai, para ou cresce",
      "icon": "bar chart",
      "about": "O que acontece com a mesma dívida quando o pagamento muda.",
      "text": "O que decide é o pagamento comparado com os juros do mês."
    },
    {
      "label": "Escolher quanto pagar",
      "icon": "hand coin",
      "about": "No fim, é você que escolhe o pagamento e faz a dívida cair.",
      "text": "Com juros menores, os mesmos R$ 150 já fazem a dívida cair."
    }
  ],
  "opening": {
    "picture": [
      { "icon": "credit card", "label": "fatura" },
      { "icon": "percent sign", "label": "juros" },
      { "icon": "bar chart", "label": "dívida" }
    ],
    "text": "Você paga o mínimo da fatura e, no mês seguinte, a dívida continua quase igual. São os **juros**, o preço de dever: uma porcentagem cobrada todo mês sobre tudo o que falta pagar. A sua vem escrita na fatura."
  },
  "uses": {
    "title": "Pra saber se a dívida está diminuindo",
    "text": "Sem olhar os juros, dá pra pagar todo mês e continuar devendo a mesma coisa. Olhar pra eles ajuda em:",
    "rows": [
      {
        "icon": "credit card",
        "name": "Fatura do cartão",
        "does": "Ver se o que você paga baixa a dívida"
      },
      {
        "icon": "calendar",
        "name": "Parcelas do banco",
        "does": "Ver quanto de cada uma é só juros"
      },
      {
        "icon": "hand coin",
        "name": "Dinheiro emprestado",
        "does": "Saber quanto custa ficar devendo"
      }
    ]
  },
  "first": [
    {
      "title": "Esta é a dívida de hoje",
      "text": "A coluna “hoje” é a parte da fatura que ficou sem pagar: R$ 1.000. O crédito caro que cobre essa parte até a próxima fatura se chama **rotativo**. Os “?” são os próximos meses, sem compras novas.",
      "state": { "pay": 300, "loan": false, "step": 0 }
    },
    {
      "title": "Todo mês, entram os juros",
      "text": "A barra “juros 15%” é o que entra na dívida todo mês: 15% do que falta pagar. De R$ 1.000, são R$ 150 no mês 1. Depois do rotativo, o banco oferece parcelar, e os juros podem mudar. Aqui, ficam em 15%.",
      "state": { "pay": 300, "loan": false, "step": 0 }
    },
    {
      "title": "Depois, sai o que você paga",
      "text": "A barra “você paga” é o pagamento de cada mês. A linha que desce do fim dos juros mostra até onde ele precisa chegar pra cobrir os juros do mês 1.",
      "state": { "pay": 300, "loan": false, "step": 0 }
    }
  ],
  "cases": [
    {
      "id": "cai",
      "name": "a dívida cai",
      "title": "Pagando R$ 300 por mês",
      "text": "Nem sempre dá pra pagar tudo de uma vez. Então aqui são R$ 300 por mês, o dobro dos juros do mês 1. Olhe a altura das colunas.",
      "press": "Passar 3 meses",
      "after": "No mês 1, R$ 150 cobriram os juros e os outros R$ 150 baixaram a dívida. Dívida menor gera menos juros, então ela cai cada vez mais rápido.",
      "state": { "pay": 300, "loan": false, "step": 0 }
    },
    {
      "id": "parada",
      "name": "a dívida fica parada",
      "title": "E se a gente pagar só R$ 150?",
      "text": "É a metade de antes, e perto do **pagamento mínimo**: o menor valor que o banco aceita sem considerar atraso. Olhe as colunas.",
      "press": "Passar 3 meses",
      "after": "Os juros também eram de R$ 150, então não sobrou nada pra baixar a dívida. Em 3 meses, foram R$ 450 pagos, e ainda R$ 1.000 pra pagar.",
      "state": { "pay": 150, "loan": false, "step": 0 }
    },
    {
      "id": "cresce",
      "name": "a dívida cresce",
      "title": "E se for menos que os juros?",
      "text": "Agora são R$ 100 por mês. A barra “você paga” para antes da linha dos juros: faltam R$ 50. As colunas contam só os juros, sem multa por atraso. Olhe o topo delas.",
      "press": "Passar 3 meses",
      "after": "Os R$ 50 que faltaram no mês 1 entraram na dívida. Com ela maior, os juros seguintes também aumentam. Foram R$ 300 pagos, e a dívida subiu.",
      "state": { "pay": 100, "loan": false, "step": 0 }
    },
    {
      "id": "dispara",
      "name": "a dívida dispara",
      "title": "E se a gente não pagar nada?",
      "text": "Agora o pagamento é R$ 0. As colunas continuam contando só os juros de 15%. Olhe quanto elas sobem de um mês pro outro.",
      "press": "Passar 3 meses",
      "after": "Subiu R$ 150, depois R$ 172,50, depois cerca de R$ 198. Os juros não pagos geram mais juros: são os **juros compostos**. Na vida real, o banco ainda pode cobrar multa e juros extras pelo atraso.",
      "state": { "pay": 0, "loan": false, "step": 0 }
    }
  ],
  "practice": [
    {
      "text": "Agora é você que escolhe o pagamento. Com R$ 100, a dívida cresce.",
      "ask": "Puxe a bolinha “você paga” e faça a dívida cair o mais rápido",
      "start": { "pay": 100, "loan": false, "step": 0 },
      "works": {
        "when": { "debt": "479" },
        "word": "Caiu o mais rápido",
        "line": "Até zerar, seriam cerca de R$ 1.489 pagos no total. Quanto mais o pagamento passa dos juros, menos meses sobram pra cobrar juros de você."
      },
      "misses": [
        {
          "when": { "debt": "826" },
          "word": "Caiu, mas devagar",
          "line": "R$ 200 passam só R$ 50 dos juros do mês 1. Puxe a bolinha mais pra direita, até o fim."
        },
        {
          "when": { "debt": "1.000" },
          "word": "Ficou parada",
          "line": "R$ 150 cobrem os juros e não sobra nada. Puxe a bolinha pra direita, até o fim."
        },
        {
          "when": { "debt": "1.174" },
          "word": "Cresceu",
          "line": "R$ 100 não cobrem os R$ 150 de juros do mês 1. Puxe a bolinha pra direita, até o fim."
        },
        {
          "when": { "debt": "1.521" },
          "word": "Disparou",
          "line": "Com R$ 0, todos os juros entram na dívida. Puxe a bolinha pra direita, até o fim."
        }
      ],
      "other": {
        "word": "Ainda dá pra cair mais",
        "line": "Puxe a bolinha “você paga” pra direita, até R$ 300, e passe 3 meses."
      }
    },
    {
      "text": "Agora a dívida do cartão foi trocada por um empréstimo, com juros de 5% ao mês.",
      "ask": "Pague os mesmos R$ 150 e veja como ela fica em 3 meses",
      "surprise": true,
      "start": { "pay": 150, "loan": true, "step": 0 },
      "works": {
        "when": { "debt": "685" },
        "word": "Desta vez, ela caiu",
        "line": "Os juros do mês 1 encolheram de R$ 150 pra R$ 50. Os mesmos R$ 150 cobrem os juros, e ainda sobram R$ 100 pra baixar a dívida."
      },
      "misses": [],
      "other": {
        "word": "Falta passar os meses",
        "line": "O pagamento já está em R$ 150. Toque em “Passar 3 meses” e olhe as colunas."
      }
    },
    {
      "text": "De volta ao cartão, com juros de 15%. Só que R$ 300 por mês não cabem no bolso.",
      "ask": "Pague menos de R$ 300 e ainda faça a dívida cair",
      "start": { "pay": 150, "loan": false, "step": 0 },
      "works": {
        "when": { "debt": "826" },
        "word": "Caiu com R$ 200",
        "line": "No mês 1, R$ 150 foram pros juros e R$ 50 baixaram a dívida. Em qualquer dívida é assim: ela só cai com o que passa dos juros do mês."
      },
      "misses": [
        {
          "when": { "debt": "479" },
          "word": "Caiu, mas com R$ 300",
          "line": "Esse valor não cabe no bolso desta vez. Puxe a bolinha um pouco pra esquerda, até R$ 200."
        },
        {
          "when": { "debt": "1.000" },
          "word": "Ficou parada",
          "line": "No cartão, os R$ 150 vão todos pros juros. Puxe a bolinha um pouco pra direita, pra passar da linha."
        },
        {
          "when": { "debt": "1.174" },
          "word": "Cresceu",
          "line": "Com R$ 100, faltam R$ 50 pra cobrir os juros do mês 1. Puxe a bolinha pra direita, até passar da linha."
        },
        {
          "when": { "debt": "1.521" },
          "word": "Disparou",
          "line": "Com R$ 0, nada cobre os juros. Puxe a bolinha pra direita, até passar da linha."
        }
      ],
      "other": {
        "word": "Ainda não caiu",
        "line": "Puxe a bolinha “você paga” até R$ 200, logo depois da linha dos juros, e passe 3 meses."
      }
    }
  ],
  "question": {
    "text": "Agora são outras dívidas, cada uma com seus juros do mês.",
    "places": [
      { "case": "cai", "text": "Cai" },
      { "case": "parada", "text": "Fica parada" },
      { "case": "cresce", "text": "Cresce" }
    ],
    "put": [
      {
        "shows": { "icon": "car", "text": "Juros de R$ 500, pagamento de R$ 400" },
        "ask": "Como fica a dívida do carro?",
        "at": 2,
        "why": "R$ 400 parece bastante, mas os juros são de R$ 500. Faltam R$ 100, e eles entram na dívida."
      },
      {
        "shows": { "icon": "storefront", "text": "Juros de R$ 20, pagamento de R$ 60" },
        "ask": "Como fica a dívida da loja?",
        "at": 0,
        "why": "R$ 60 parece pouco, mas cobre os R$ 20 de juros e ainda sobram R$ 40."
      },
      {
        "shows": { "icon": "tooth", "text": "Juros de R$ 80, pagamento de R$ 80" },
        "ask": "Como fica a dívida do dentista?",
        "at": 1,
        "why": "Entram R$ 80 de juros e saem R$ 80 de pagamento. Não falta nem sobra nada."
      },
      {
        "shows": { "icon": "handshake", "text": "Juros baixam pra R$ 30, paga R$ 80" },
        "ask": "E se o dentista baixar os juros?",
        "at": 0,
        "why": "O pagamento ainda é de R$ 80, mas agora só R$ 30 vão pros juros. Sobram R$ 50."
      }
    ],
    "explanation": "Não é o tamanho do pagamento sozinho que decide: é se ele passa dos juros daquele mês."
  },
  "map": {
    "what": "Todo mês entram juros sobre tudo o que falta pagar.",
    "names": [
      { "case": "cai", "word": "Cai", "realName": "", "line": "R$ 300 por mês: o dobro dos juros" },
      {
        "case": "parada",
        "word": "Fica parada",
        "realName": "",
        "line": "R$ 150 por mês: igual aos juros"
      },
      {
        "case": "cresce",
        "word": "Cresce",
        "realName": "",
        "line": "R$ 100 por mês: menos que os juros"
      },
      {
        "case": "dispara",
        "word": "Dispara",
        "realName": "juros compostos",
        "line": "R$ 0 por mês: juros geram mais juros"
      }
    ]
  }
}
```

```json
{
  "title": "Quando usar crase",
  "ideas": [
    {
      "label": "Pra que serve",
      "icon": "speech bubble",
      "about": "Um acento pequeno que muda o que a frase diz.",
      "text": "Deixa claro pra quem ou pra onde: “apresentei à chefe”."
    },
    {
      "label": "As duas peças",
      "icon": "puzzle piece",
      "about": "O que o verbo pede e o que o nome traz.",
      "text": "O verbo pode pedir um “a”. O nome pode trazer uma palavrinha: “o” ou “a”."
    },
    {
      "label": "Um “a” ou dois",
      "icon": "magnet",
      "about": "O que acontece quando as duas peças estão lá, e quando falta uma.",
      "text": "O acento grave é a marca da junção. Sem junção, sem acento."
    },
    {
      "label": "Escolher a letra",
      "icon": "pencil",
      "about": "Um jeito de descobrir a letra trocando uma palavra.",
      "text": "Troque por uma palavra com “o”: deu “ao”, escreva “à”. Brasília vem sem “a”: “vou a Brasília”."
    }
  ],
  "opening": {
    "picture": [
      { "icon": "speech bubble", "label": "minha amiga" },
      { "icon": "sound wave", "label": "“minhamiga”" }
    ],
    "text": "Fale rápido “minha amiga”: os dois “a” viram um só, mas só na fala. **Crase** é a junção que a gente também escreve: o “a” que liga as palavras mais o “a” de “a direita” dão “à”. É o “vire à direita” do GPS."
  },
  "uses": {
    "title": "Pra frase dizer o que você quer",
    "text": "Sem o acento, o sentido pode mudar. “Apresentei a chefe” é dizer quem ela é. “Apresentei à chefe” é mostrar algo pra ela. Ele aparece em:",
    "rows": [
      {
        "icon": "smartphone",
        "name": "Mensagem",
        "does": "Diz aonde você chegou: “cheguei à festa”"
      },
      {
        "icon": "envelope",
        "name": "E-mail de trabalho",
        "does": "Diz pra quem vai: “envie à cliente”"
      },
      {
        "icon": "welcome sign",
        "name": "Placa na porta",
        "does": "Diz onde você entrou: “bem-vindo à padaria”"
      }
    ]
  },
  "first": [
    {
      "title": "O verbo pode pedir um “a”",
      "text": "Veja “Vou ao mercado” em peças, na linha de cima. Quem vai, vai “a” algum lugar. Esse “a” de ligação se chama **preposição** e fica embaixo de “verbo”.",
      "state": { "phrase": "feira", "mode": "show" }
    },
    {
      "title": "O nome pode trazer a palavrinha dele",
      "text": "“Nome”, aqui, é a palavra da coisa ou do lugar. Ela costuma trazer um “o” ou um “a”, o **artigo**: o mercado, a feira. Em “ao”, dá pra ouvir as duas peças: “a” e “o”.",
      "state": { "phrase": "feira", "mode": "show" }
    }
  ],
  "cases": [
    {
      "id": "feira",
      "name": "os dois “a” se juntam",
      "title": "E quando o lugar é a feira?",
      "text": "No cartão branco, falta o que vai entre “Vou” e “feira”. As peças vão entrar ali. Olhe a interrogação.",
      "press": "Encaixar as peças",
      "after": "“Vou” pede um “a”, e “feira” traz outro. Como são iguais, viram um só. O risquinho do “à” é o **acento grave**: ele mostra essa junção.",
      "state": { "phrase": "feira", "mode": "show" }
    },
    {
      "id": "visitei",
      "name": "só o “a” do nome",
      "title": "E se o verbo for “Visitei”?",
      "text": "Agora as duas frases começam com “Visitei”. Os lugares são os mesmos. Olhe o que entra no cartão branco.",
      "press": "Encaixar as peças",
      "after": "Quem visita, visita o lugar direto, sem “a” de ligação. Por isso “verbo” está vazio nas duas linhas. O único “a” é o que “feira” traz.",
      "state": { "phrase": "visitei", "mode": "show" }
    },
    {
      "id": "uma",
      "name": "só o “a” do verbo",
      "title": "E se for “uma feira”?",
      "text": "O verbo volta a ser “Vou”. O que mudou foi a palavrinha: “um” em cima, “uma” embaixo. Olhe o cartão branco.",
      "press": "Encaixar as peças",
      "after": "“Vou” pediu o “a” dele. Mas “uma” ocupou o lugar da outra peça: ou a gente diz “a feira”, ou diz “uma feira”. Não há dois “a” pra juntar.",
      "state": { "phrase": "uma", "mode": "show" }
    }
  ],
  "practice": [
    {
      "text": "Agora é sua vez. Ao tocar em “praia”, a frase com “parque” aparece em cima.",
      "ask": "Toque em “praia” e escolha a letra que completa a frase",
      "start": { "phrase": "praia", "mode": "ask" },
      "works": {
        "when": { "write": "à", "chosen": "à" },
        "word": "Os dois se juntaram",
        "line": "Com “parque” deu “ao”, duas peças. Então com “praia” também são duas: o “a” de “vou” e o “a” de “praia”."
      },
      "misses": [
        {
          "when": { "write": "à", "chosen": "a" },
          "word": "Aqui são dois “a”",
          "line": "Em cima apareceu “ao”: “vou” pede um “a”, e “praia” traz outro. Troque sua escolha por “à”."
        }
      ],
      "other": {
        "word": "Falta a letra",
        "line": "Olhe a frase com “parque”, em cima. Depois toque em “a” ou “à”, embaixo, e encaixe as peças."
      }
    },
    {
      "text": "Você quer contar pra um amigo que lugar conheceu.",
      "ask": "Toque em “escola” e escolha a letra que completa a frase",
      "start": { "phrase": "escola", "mode": "ask" },
      "works": {
        "when": { "write": "a", "chosen": "a" },
        "word": "Só o “a” de “escola”",
        "line": "Com “museu” deu só “o”, e não “ao”. “Visitei” não pede “a” de ligação, então não há o que juntar."
      },
      "misses": [
        {
          "when": { "write": "a", "chosen": "à" },
          "word": "Aqui é um “a” só",
          "line": "Em cima apareceu só “o”, e não “ao”: “visitei” não pede “a” de ligação. Troque sua escolha por “a”."
        }
      ],
      "other": {
        "word": "Falta a letra",
        "line": "Olhe a frase com “museu”, em cima. Depois toque em “a” ou “à”, embaixo, e encaixe as peças."
      }
    },
    {
      "text": "O verbo é “vou”, como na feira e na praia. O lugar agora é uma cidade.",
      "ask": "Encaixe as peças e veja a letra antes de “Brasília”",
      "surprise": true,
      "start": { "phrase": "brasilia", "mode": "show" },
      "works": {
        "when": { "write": "a" },
        "word": "Só o “a” de “vou”",
        "line": "A gente diz “Brasília é bonita”, não “a Brasília é bonita”. O nome vem sem “a”, então o lugar dele fica vazio, como em Portugal."
      },
      "misses": [],
      "other": {
        "word": "Falta encaixar",
        "line": "Aperte “Encaixar as peças” e olhe o cartão branco."
      }
    },
    {
      "text": "Agora é você que escreve essa frase, numa mensagem.",
      "ask": "Toque em “Brasília” e escolha a letra que completa a frase",
      "start": { "phrase": "brasilia", "mode": "ask" },
      "works": {
        "when": { "write": "a", "chosen": "a" },
        "word": "Um “a” só, sem acento",
        "line": "Com outro lugar, pense na volta. “Volto da feira”: “da” é “de” mais “a”, então o nome traz “a”. “Volto de Brasília”: é só “de”, então o nome vem sem."
      },
      "misses": [
        {
          "when": { "write": "a", "chosen": "à" },
          "word": "Falta um “a” pra juntar",
          "line": "Em cima apareceu “Vou a Portugal”, só com o “a” do verbo. “Brasília” também vem sem “a”. Troque sua escolha por “a”."
        }
      ],
      "other": {
        "word": "Falta a letra",
        "line": "Olhe a frase com “Portugal”, em cima. Depois toque em “a” ou “à”, embaixo, e encaixe as peças."
      }
    }
  ],
  "question": {
    "text": "Em cada frase falta “a” ou “à”.",
    "places": [
      { "case": "feira", "text": "Dos dois" },
      { "case": "visitei", "text": "Só do nome" },
      { "case": "uma", "text": "Só do verbo" }
    ],
    "put": [
      {
        "shows": { "icon": "refrigerator", "text": "Comprei __ geladeira" },
        "ask": "De onde vem o “a” antes de “geladeira”?",
        "at": 1,
        "why": "Troque por “fogão”: “comprei o fogão”, e não “ao fogão”. Quem compra, compra a coisa direto."
      },
      {
        "shows": { "icon": "clinic", "text": "Voltei __ esta clínica" },
        "ask": "De onde vem o “a” antes de “esta clínica”?",
        "at": 2,
        "why": "Troque por “hospital”: “voltei a este hospital”, e não “ao este hospital”. O “esta” já ocupa o lugar da palavrinha de “clínica”."
      },
      {
        "shows": { "icon": "library", "text": "Fui __ biblioteca" },
        "ask": "De onde vem o “a” antes de “biblioteca”?",
        "at": 0,
        "why": "Troque por “cinema”: “fui ao cinema”. Apareceu “ao”, com duas peças."
      },
      {
        "shows": { "icon": "window", "text": "Abri __ janela" },
        "ask": "De onde vem o “a” antes de “janela”?",
        "at": 1,
        "why": "Troque por “portão”: “abri o portão”, e não “ao portão”. Quem abre, abre a coisa direto."
      }
    ],
    "explanation": "Quando o verbo pede um “a” e o nome traz outro, sai “à”. Se só um deles tem “a”, fica sem acento."
  },
  "map": {
    "what": "A junção do “a” de ligação com o “a” do nome, escrita “à”.",
    "names": [
      {
        "case": "feira",
        "word": "Os dois “a”",
        "realName": "crase",
        "line": "“vou” pede, “feira” traz: vou à feira"
      },
      {
        "case": "visitei",
        "word": "Só o “a” do nome",
        "realName": "artigo",
        "line": "“visitei” não pede: visitei a feira"
      },
      {
        "case": "uma",
        "word": "Só o “a” do verbo",
        "realName": "preposição",
        "line": "“uma” ocupa o lugar: vou a uma feira"
      }
    ]
  }
}
```

```json
{
  "title": "Por que a maré sobe e desce",
  "ideas": [
    {
      "label": "Pra que serve",
      "icon": "beach umbrella",
      "about": "Pra saber a hora boa de passear, navegar ou estender a canga.",
      "text": "A tábua de marés diz a hora do mar alto e do mar baixo em cada praia."
    },
    {
      "label": "A força da Lua",
      "icon": "crescent moon",
      "about": "O que a Lua faz com o mar, mesmo de tão longe.",
      "text": "A gravidade da Lua puxa mais forte a água que está mais perto dela."
    },
    {
      "label": "Mar alto, mar baixo",
      "icon": "wave",
      "about": "Onde a sua praia está quando o mar sobe e quando ele desce.",
      "text": "A Terra gira e leva a praia pelas duas pontas cheias do mar."
    },
    {
      "label": "Escolher a hora",
      "icon": "clock",
      "about": "No fim, é você que acha o melhor momento pra ir à praia.",
      "text": "De uma alta à outra, umas 12 h e 25 min. Na meia-lua, o mar sobe menos."
    }
  ],
  "opening": {
    "picture": [
      { "icon": "beach umbrella", "label": "areia seca" },
      { "icon": "wave", "label": "horas depois" }
    ],
    "text": "Você estende a canga longe do mar e, horas depois, a água chega nela. Esse sobe e desce do mar se chama **maré**, e quem mais causa isso é a Lua. É por isso que a faixa de areia muda de tamanho durante o dia."
  },
  "uses": {
    "title": "Pra saber a hora do mar",
    "text": "Sem saber a hora da maré, você pode ir andando até uma pedra e ficar sem caminho de volta. Por isso existe uma tabela com os horários de cada lugar, a **tábua de marés**. Ela ajuda aqui:",
    "rows": [
      { "icon": "pond", "name": "Piscina natural", "does": "Aparece quando o mar está baixo" },
      {
        "icon": "sailing ship",
        "name": "Barco grande",
        "does": "Entra no porto com o mar alto, sem encalhar"
      },
      {
        "icon": "footprint",
        "name": "Caminhada na praia",
        "does": "Com o mar baixo, sobra mais areia pra andar"
      }
    ]
  },
  "first": [
    {
      "title": "A mesma praia, de dois jeitos",
      "text": "Em cima, a Terra vista do espaço, com o Polo Sul no meio. A bolinha é a sua praia, que embaixo aparece de lado, com o mar e a areia. O relógio conta as horas a partir de agora: “0 h” é o começo, não meia-noite.",
      "state": { "moon": "quarter", "hour": 0, "showNew": false, "showFull": false }
    },
    {
      "title": "A Lua puxa o mar",
      "text": "A Lua puxa a Terra e o mar com uma força, a **gravidade**, maior no que está mais perto. Hoje é meia-lua: com o Sol de lado, daqui a gente vê só metade do disco iluminada. No desenho, a Lua aparece inteira.",
      "state": { "moon": "quarter", "hour": 0, "showNew": false, "showFull": false }
    }
  ],
  "cases": [
    {
      "id": "frente",
      "name": "maré alta",
      "title": "Sua praia está virada pra Lua",
      "text": "O mar em volta da Terra tem duas pontas cheias. A de cima se forma porque a Lua puxa mais a água perto dela. Sua praia está ali, com a Lua bem no alto do céu e o mar cheio: é a **maré alta**, ou preamar.",
      "state": { "moon": "quarter", "hour": 0, "showNew": false, "showFull": false }
    },
    {
      "id": "baixa",
      "name": "maré baixa",
      "title": "E seis horas depois?",
      "text": "A Terra dá uma volta por dia e leva sua praia junto. A bolinha vai sair de cima e parar à direita. Olhe o mar no desenho de baixo.",
      "press": "Passar 6 horas",
      "after": "Entre as duas pontas, quem está na praia vê a Lua no horizonte. A água foi pras pontas, e aqui o mar ficou raso: é a **maré baixa**, ou baixa-mar. A linha acima do mar mostra até onde ele ia.",
      "start": { "moon": "quarter", "hour": 0, "showNew": false, "showFull": false },
      "state": { "moon": "quarter", "hour": 6, "showNew": false, "showFull": false }
    },
    {
      "id": "oposta",
      "name": "maré alta de novo",
      "title": "E do lado contrário ao da Lua?",
      "text": "Passam mais 6 horas. A bolinha vai da direita pra baixo, e a Lua fica do outro lado da Terra. Olhe o mar na sua praia.",
      "press": "Passar 6 horas",
      "after": "A Lua puxa a Terra mais do que puxa essa água, que está mais longe. A água fica pra trás e forma a outra ponta. Por isso o mar costuma subir duas vezes por dia.",
      "start": { "moon": "quarter", "hour": 6, "showNew": false, "showFull": false },
      "state": { "moon": "quarter", "hour": 12, "showNew": false, "showFull": false }
    },
    {
      "id": "nova",
      "name": "a mais alta",
      "title": "E num dia de lua nova?",
      "text": "O Sol também mexe com o mar, só que menos que a Lua. Na lua nova, a Lua vai pro lado dele, e sua praia segue no lado contrário. Olhe até onde a água chega.",
      "press": "Ir pra lua nova",
      "after": "Sol e Lua estão em linha, então a água que o Sol junta, “+ Sol”, soma com a que a Lua junta. É uma das marés mais altas do mês, a **maré de sizígia**.",
      "start": { "moon": "quarter", "hour": 12, "showNew": false, "showFull": false },
      "state": { "moon": "new", "hour": 12, "showNew": true, "showFull": false }
    }
  ],
  "practice": [
    {
      "text": "Agora é a sua vez. Você quer caminhar com bastante areia livre.",
      "ask": "Arraste a bolinha da sua praia até a maré baixa",
      "start": { "moon": "quarter", "hour": 0, "showNew": false, "showFull": false },
      "works": {
        "when": { "tide": "low" },
        "word": "Areia de sobra",
        "line": "Em +6 h, sua praia está entre as duas pontas cheias, onde o mar é raso."
      },
      "misses": [
        {
          "when": { "hour": 3 },
          "word": "Ainda está descendo",
          "line": "Em +3 h, sua praia ainda está saindo da ponta cheia. Gire mais um pouco, até +6 h."
        },
        {
          "when": { "hour": 9 },
          "word": "Já está subindo",
          "line": "Em +9 h, sua praia já está entrando na outra ponta. Volte um pouco, até +6 h."
        },
        {
          "when": { "hour": 12 },
          "word": "Chegou na outra ponta",
          "line": "Em +12 h, o mar está cheio de novo. Volte a bolinha pra direita, até +6 h."
        }
      ],
      "other": {
        "word": "O mar está cheio",
        "line": "No começo da contagem, em 0 h, sua praia está na ponta cheia de cima. Leve a bolinha pra direita, até +6 h."
      },
      "only": ["beach"]
    },
    {
      "text": "O mar está descendo, e um barco encalhou. Ele precisa de água pra sair.",
      "ask": "Arraste a bolinha até a próxima maré alta",
      "start": { "moon": "quarter", "hour": 3, "showNew": false, "showFull": false },
      "works": {
        "when": { "hour": 12 },
        "word": "O barco flutuou",
        "line": "De uma alta à outra são umas 12 h e 25 min, porque a Lua também anda; o relógio arredonda. A costa pode atrasar a água, então a hora certa está na tábua de marés."
      },
      "misses": [
        {
          "when": { "hour": 0 },
          "word": "Essa já passou",
          "line": "“0 h” é o começo da contagem: essa maré alta foi antes, e o barco precisa da próxima. Leve a bolinha pela direita até embaixo, em +12 h."
        },
        {
          "when": { "hour": 6 },
          "word": "Menos água ainda",
          "line": "Em +6 h, sua praia está entre as pontas cheias. Siga girando até embaixo, em +12 h."
        },
        {
          "when": { "hour": 9 },
          "word": "Está quase",
          "line": "Em +9 h, o mar está subindo, mas ainda não chegou no alto. Gire mais um pouco, até +12 h."
        }
      ],
      "other": {
        "word": "Ainda está descendo",
        "line": "Em +3 h, o mar continua baixando. Leve a bolinha pela direita até embaixo, em +12 h."
      },
      "only": ["beach"]
    },
    {
      "text": "Na lua cheia, a Lua fica do outro lado. Parece que ela e o Sol vão se atrapalhar.",
      "ask": "Toque em “lua cheia” e olhe até onde o mar sobe",
      "surprise": true,
      "start": { "moon": "new", "hour": 12, "showNew": true, "showFull": true },
      "works": {
        "when": { "moon": "full" },
        "word": "Tão alto quanto na lua nova",
        "line": "A bolinha foi pra esquerda, pra seguir longe da Lua, mas à direita o mar estaria igual. Sol e Lua formam duas pontas cada um. Com os três em linha, elas caem nos mesmos lugares e somam."
      },
      "misses": [],
      "other": {
        "word": "A Lua ainda não está lá",
        "line": "Toque no lugar “lua cheia”, à direita da Terra."
      },
      "only": ["place-full"]
    },
    {
      "text": "Você quer um dia em que nem a maré alta chegue tão perto do guarda-sol.",
      "ask": "Toque no lugar da Lua em que o mar sobe menos",
      "start": { "moon": "full", "hour": 12, "showNew": true, "showFull": true },
      "works": {
        "when": { "moon": "quarter" },
        "word": "Sobrou mais areia",
        "line": "A bolinha foi pra cima, e ali também é maré alta. Mas o Sol, de lado, tira um pouco de água das pontas da Lua (o desenho não mostra). As mais altas vêm perto da lua nova e da cheia."
      },
      "misses": [
        {
          "when": { "moon": "new" },
          "word": "Subiu igual",
          "line": "Na lua nova, Sol, Lua e Terra também estão em linha, e a água soma. Toque em “meia-lua”, em cima, fora dessa linha."
        }
      ],
      "other": {
        "word": "O mar segue bem alto",
        "line": "Na lua cheia, os três estão em linha. Toque em “meia-lua”, em cima, fora dessa linha."
      },
      "only": ["place-quarter", "place-new"]
    }
  ],
  "question": {
    "text": "Três praias, sem contar o atraso que a costa pode dar.",
    "places": [
      { "case": "frente", "text": "Maré alta" },
      { "case": "baixa", "text": "Maré baixa" },
      { "case": "nova", "text": "A mais alta" }
    ],
    "put": [
      {
        "shows": { "icon": "globe", "text": "Sol e Lua bem do outro lado da Terra" },
        "ask": "Como fica o mar nesta praia?",
        "at": 2,
        "why": "O Sol e a Lua estão do mesmo lado, em linha com a Terra. Aí a água que os dois juntam soma, também na ponta de cá."
      },
      {
        "shows": { "icon": "coastline", "text": "Meia-lua lá no horizonte, bem de lado" },
        "ask": "E nesta, como está o mar?",
        "at": 1,
        "why": "Com a Lua bem de lado, a praia não está virada pra ela nem do lado contrário: está entre as duas pontas cheias."
      },
      {
        "shows": { "icon": "beach umbrella", "text": "Meia-lua no alto, bem em cima da praia" },
        "ask": "E aqui, como está o mar?",
        "at": 0,
        "why": "A praia está virada pra Lua, mas na meia-lua o Sol fica de lado, fora da linha, e não soma."
      }
    ],
    "explanation": "Onde a Lua está diz se o mar está alto ou baixo, e o Sol em linha com ela faz subir mais."
  },
  "map": {
    "what": "O sobe e desce do mar, causado pela Lua e pelo Sol.",
    "names": [
      {
        "case": "frente",
        "word": "Maré alta",
        "realName": "preamar",
        "line": "praia virada pra Lua"
      },
      {
        "case": "baixa",
        "word": "Maré baixa",
        "realName": "baixa-mar",
        "line": "praia entre as duas pontas cheias"
      },
      {
        "case": "oposta",
        "word": "Maré alta de novo",
        "realName": "",
        "line": "praia do lado contrário ao da Lua"
      },
      {
        "case": "nova",
        "word": "A mais alta",
        "realName": "maré de sizígia",
        "line": "Sol e Lua em linha: lua nova ou cheia"
      }
    ]
  }
}
```
