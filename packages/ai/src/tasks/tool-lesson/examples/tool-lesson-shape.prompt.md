````json
{
  "title": "Variável",
  "ideas": [
    {
      "label": "Pra que serve",
      "icon": "shopping cart",
      "about": "Onde um programa guarda um valor que muda, como o total da compra.",
      "text": "Guarda um valor que muda, como o total do carrinho."
    },
    {
      "label": "O nome e o valor",
      "icon": "labeled jar",
      "about": "Como um valor ganha um nome.",
      "text": "`preco = 5` guarda o 5 com o nome `preco`."
    },
    {
      "label": "O que fica guardado",
      "icon": "storage box",
      "about": "O que acontece quando o mesmo nome recebe outro valor.",
      "text": "Um nome guarda um valor só: o último que chegou."
    },
    {
      "label": "Guardar e mudar",
      "icon": "pencil",
      "about": "No fim, é você que guarda e muda os valores.",
      "text": "`cafe = cafe + 2` pega o que estava lá, soma 2 e guarda de novo."
    }
  ],
  "opening": {
    "picture": [
      { "icon": "labeled jar", "label": "o nome" },
      { "icon": "coffee bean", "label": "o que tem dentro" }
    ],
    "text": "Você lê “café” no pote e já sabe o que tem dentro. **Variável** é isso num programa: um nome que guarda um valor. No aplicativo do banco, o seu saldo é uma."
  },
  "uses": {
    "title": "Pra mudar num lugar só",
    "text": "Sem isso, um preço estaria escrito em dez lugares do programa, e pra mudar um você teria que achar os dez. Tem variável em:",
    "rows": [
      { "icon": "shopping cart", "name": "Carrinho de compras", "does": "Guarda quanto já deu" },
      { "icon": "game controller", "name": "Jogo", "does": "Guarda quantas vidas você tem" },
      {
        "icon": "thermometer",
        "name": "Previsão do tempo",
        "does": "Guarda a temperatura de agora"
      }
    ]
  },
  "first": [
    {
      "title": "O nome, o igual e o valor",
      "text": "Uma linha assim guarda um valor:\n\n```python\npreco = 5\n```\n\nO computador lê: guarde 5 com o nome `preco`. O `=` aqui não compara nada. Ele guarda."
    }
  ],
  "cases": [
    {
      "title": "O programa usa o nome",
      "text": "A primeira linha guarda o 5. A segunda, com `print`, mostra na tela o que tem em `preco`.",
      "shows": { "language": "python", "code": "preco = 5\nprint(preco)" },
      "word": "apareceu 5",
      "after": "Apareceu 5, e não a palavra `preco`. O computador foi ver o que estava guardado com esse nome."
    },
    {
      "title": "E se a gente guardar outro valor depois?",
      "text": "Agora tem uma linha no meio, que guarda 8 com o mesmo nome. Olhe qual dos dois aparece.",
      "shows": { "language": "python", "code": "preco = 5\npreco = 8\nprint(preco)" },
      "word": "apareceu 8",
      "after": "O 5 sumiu. Um nome guarda um valor só, e o que chega depois fica no lugar do que estava."
    }
  ],
  "practice": [
    {
      "text": "Agora é sua vez. O pão aumentou, e a tela ainda mostra o preço velho.",
      "ask": "Mude o que está guardado pra tela mostrar o preço novo",
      "hints": ["O número da segunda linha vem da primeira.", "Troque só o que vem depois do `=`."],
      "fields": {
        "language": "python",
        "starterCode": "pao = 6\nprint(pao)",
        "editableLines": [1],
        "solution": "pao = 7\nprint(pao)",
        "expectedOutput": "7",
        "mistakes": []
      },
      "why": "Você mudou num lugar, e a outra linha mostrou o valor novo sem ninguém mexer nela."
    },
    {
      "text": "Esta conta soma o pão e o café, mas ninguém guardou o preço do café, que é 4.",
      "ask": "Escreva a linha que falta pra conta funcionar",
      "hints": [
        "A última linha procura um valor com o nome `cafe`.",
        "É como a linha de cima, com o outro nome e o outro preço."
      ],
      "fields": {
        "language": "python",
        "starterCode": "pao = 7\n\nprint(pao + cafe)",
        "editableLines": [2],
        "solution": "pao = 7\ncafe = 4\nprint(pao + cafe)",
        "expectedOutput": "11",
        "mistakes": []
      },
      "why": "Com os dois guardados, o computador trocou cada nome pelo seu valor e somou 7 com 4."
    },
    {
      "text": "O café aumentou 2 reais. A linha tem que funcionar com qualquer preço que estivesse guardado.",
      "ask": "Some 2 ao que já está em cafe",
      "hints": [
        "Depois do `=` pode vir uma conta, e ela pode usar o próprio nome.",
        "A conta começa com o que já está em `cafe`, e só depois soma."
      ],
      "fields": {
        "language": "python",
        "starterCode": "cafe = 4\n\nprint(cafe)",
        "editableLines": [2],
        "solution": "cafe = 4\ncafe = cafe + 2\nprint(cafe)",
        "expectedOutput": "6",
        "mistakes": [
          {
            "output": "2",
            "feedback": "Ficou só o 2, e o preço que estava lá sumiu. A conta tem que começar com ele."
          }
        ]
      },
      "why": "O computador faz primeiro a conta da direita, 4 mais 2, e guarda o 6 no lugar do 4."
    }
  ],
  "question": {
    "text": "Num jogo, `vidas` vale 3. O jogador perde uma: `vidas = vidas - 1`. Depois acha um coração: `vidas = vidas + 1`.",
    "ask": "Quanto vale `vidas` no fim?",
    "answers": [
      { "text": "3", "right": true, "why": "3 menos 1 ficou 2, e 2 mais 1 voltou pra 3." },
      {
        "text": "4",
        "right": false,
        "why": "Quando achou o coração, já tinha 2 guardado, e não 3."
      },
      {
        "text": "1",
        "right": false,
        "why": "O 1 é o que entra e sai. O que fica guardado é o resultado da conta."
      }
    ]
  },
  "map": { "what": "Um nome que guarda um valor." }
}
````
