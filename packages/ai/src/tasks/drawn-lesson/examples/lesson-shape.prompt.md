```json
{
  "title": "Controle proporcional",
  "ideas": [
    {
      "label": "Pra que serve",
      "icon": "apartment building",
      "about": "Pra máquina parar no lugar certo: o elevador no andar, o drone no ar.",
      "text": "Faz a máquina parar no lugar certo, como o elevador no seu andar."
    },
    {
      "label": "Medir quanto falta",
      "icon": "measuring tape",
      "about": "Antes de cada passo, a máquina confere quanto falta pra chegar.",
      "text": "Antes de cada passo, a máquina mede o erro: quanto ainda falta."
    },
    {
      "label": "Pouco, demais, na medida",
      "icon": "footprint",
      "about": "O que acontece quando a máquina anda pouco, e quando anda demais.",
      "text": "O ganho é quanto você pede de cada vez."
    },
    {
      "label": "Regular um robô",
      "icon": "robot",
      "about": "No fim da aula, é você que acerta o robô.",
      "text": "Demorou? Aumente o ganho. Passou do ponto? Diminua."
    }
  ],
  "opening": {
    "picture": [
      { "icon": "faucet", "label": "falta muito" },
      { "icon": "faucet", "label": "falta pouco" }
    ],
    "text": "Pra encher um copo, você abre bem a torneira no começo e vai fechando no fim. **Controle proporcional** é ensinar uma máquina a fazer isso. É assim que o elevador para certinho no seu andar."
  },
  "uses": {
    "title": "Pra parar no lugar certo",
    "text": "Sem isso, o elevador pararia um pouco acima do seu andar, e você tropeçaria na saída. A mesma ideia está em muita coisa:",
    "rows": [
      { "icon": "apartment building", "name": "Elevador", "does": "Para na altura certa do andar" },
      { "icon": "drone", "name": "Drone", "does": "Fica parado no ar" },
      {
        "icon": "car",
        "name": "Carro no piloto automático",
        "does": "Segura a velocidade que você escolheu"
      }
    ]
  },
  "first": [
    {
      "title": "Primeiro, ele mede quanto falta",
      "text": "Este robô precisa pegar a caixa. Antes de cada passo, ele mede quanto falta pra chegar nela. Essa distância que falta se chama **erro**. Agora, o erro é de 8 metros.",
      "state": {}
    }
  ],
  "cases": [
    {
      "id": "pega",
      "name": "pega a caixa",
      "title": "Ele anda metade do que falta",
      "text": "De uma vez só, qualquer escorregão faria ele passar do ponto. Então a gente pede que ele ande só metade do que falta. Quanto a gente pede é o **ganho**.",
      "press": "Soltar o robô",
      "after": "Ele andou 4 metros, depois 2, depois 1, e parou certinho na caixa. Quanto menos falta, menor o passo.",
      "state": { "part": 0.5 }
    },
    {
      "id": "demora",
      "name": "demora",
      "title": "E se a gente pedir bem menos?",
      "text": "Agora o ganho é menor: só um quarto do que falta. Olhe onde ele está depois de 6 passos.",
      "press": "Soltar o robô",
      "after": "Ainda falta mais de 1 metro. Cada passo é um pedacinho do que falta, então ele demora.",
      "state": { "part": 0.25 }
    },
    {
      "id": "passa",
      "name": "passa do ponto",
      "title": "E se a gente pedir mais do que falta?",
      "text": "Faltam 8 metros, e desta vez a gente pede 12, uma vez e meia o que falta.",
      "press": "Soltar o robô",
      "after": "Ele andou os 12, passou do ponto e derrubou a caixa. Era mais do que faltava.",
      "state": { "part": 1.5 }
    }
  ],
  "practice": [
    {
      "text": "Agora é você que regula. Do jeito que está, o robô passa da caixa.",
      "ask": "Mude quanto você pede e faça ele pegar a caixa",
      "start": { "part": 1.5 },
      "works": {
        "when": { "part": [0.5, 1] },
        "word": "Pegou a caixa",
        "line": "Pedindo menos, ele foi parando aos poucos, bem na caixa."
      },
      "misses": [
        {
          "when": { "part": [1.25, 2] },
          "word": "Derrubou a caixa",
          "line": "Faltavam 8 metros e ele andou mais do que isso. Peça menos."
        },
        {
          "when": { "part": [0.25, 0.25] },
          "word": "Demorou",
          "line": "Deu 6 passos e ainda falta 1,4 metro. Peça um pouco mais."
        }
      ]
    },
    {
      "text": "Agora, outro robô. Este não anda com os pés: ele tem rodas.",
      "ask": "Solte com metade, como antes, e veja o que acontece",
      "surprise": true,
      "start": { "part": 0.5 },
      "works": {
        "when": { "part": [0.5, 0.5] },
        "word": "Derrubou a caixa",
        "line": "Com rodas, ele anda três vezes mais do que você pede. Pra ele, metade é demais."
      },
      "misses": []
    },
    {
      "text": "",
      "ask": "Mude quanto você pede até este pegar a caixa também",
      "start": { "part": 0.5 },
      "works": {
        "when": { "part": [0.25, 0.25] },
        "word": "Pegou a caixa em 3 passos",
        "line": "Cada robô tem o passo certo dele. Regular é isso: testar, olhar e ajustar."
      },
      "misses": [
        {
          "when": { "part": [0.5, 2] },
          "word": "Foi longe demais",
          "line": "Ele andou mais do que faltava. Peça menos."
        }
      ]
    }
  ],
  "question": {
    "text": "Três elevadores iam pro seu andar.",
    "ask": "Quanto cada um andou?",
    "pairs": [
      {
        "shows": { "text": "Parou abaixo do seu andar" },
        "case": "demora",
        "answer": "Pouco",
        "why": "“Pouco” é o que dá passos curtos e ainda está abaixo do seu andar."
      },
      {
        "shows": { "text": "Parou no seu andar" },
        "case": "pega",
        "answer": "Na medida",
        "why": "“Na medida” é o que parou bem na linha do seu andar."
      },
      {
        "shows": { "text": "Passou do seu andar" },
        "case": "passa",
        "answer": "Demais",
        "why": "“Demais” é o que passou da linha do seu andar."
      }
    ],
    "explanation": "Pouco demora, demais passa do ponto, e na medida para certinho. Vale pro robô, pro elevador e pro drone."
  },
  "map": {
    "what": "Andar na medida do que falta, até chegar.",
    "names": [
      {
        "case": "pega",
        "word": "Na medida",
        "realName": "ganho certo",
        "line": "metade do que falta: para na caixa"
      },
      {
        "case": "demora",
        "word": "Pouco",
        "realName": "ganho baixo",
        "line": "um quarto do que falta: demora"
      },
      {
        "case": "passa",
        "word": "Demais",
        "realName": "ganho alto",
        "line": "mais do que falta: passa do ponto"
      }
    ]
  }
}
```
