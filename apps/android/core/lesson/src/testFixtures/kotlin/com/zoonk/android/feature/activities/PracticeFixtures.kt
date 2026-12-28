package com.zoonk.android.feature.activities

import com.zoonk.api.ApiJson

object PracticeFixtures {
    val mug =
        ApiJson.parseToJsonElement(
            """
            {
              "check": {
                "kind": "explore",
                "explanation": "No exemplo, um retângulo forma o corpo da caneca, um oval mostra a abertura e uma curva ligada ao corpo faz a alça."
              },
              "fields": {
                "criteria": [{"strength": "O corpo lembra um retângulo.", "revision": "Use um retângulo para o corpo."}, {"strength": "Um oval mostra a abertura no alto.", "revision": "Desenhe um oval no alto para mostrar a abertura."}, {"strength": "A curva da alça toca o corpo nas duas pontas.", "revision": "Ligue as duas pontas da curva da alça ao corpo."}],
                "comparison": "Compare as etiquetas.",
                "reference": {
                  "alt": "Caneca branca com flores e alça à direita, vista um pouco de cima.",
                  "prompt": "A single tall straight-sided white mug seen slightly from above, with small flowers, an oval opening and a curved handle on the right."
                },
                "construction": {
                  "alt": "Retângulo com um oval no alto e uma curva na lateral direita.",
                  "prompt": "A simple line drawing of a tall mug on white, seen slightly from above. An upright rectangle with a horizontal oval replacing its top edge and a C-shaped curve attached to the right side. No decoration."
                }
              },
              "practice": {
                "bridge": {
                  "title": "Uma caneca na etiqueta",
                  "text": "Na etiqueta da mudança, as flores de Nayara viraram um borrão. Vamos desenhar a caneca com poucas linhas."
                },
                "hints": [
                  {
                    "text": "Comece pela maior forma da caneca."
                  },
                  {
                    "text": "Onde as pontas da alça encostam?"
                  }
                ]
              },
              "prompt": "Desenhe a caneca com poucas linhas.",
              "template": "sketch"
            }
            """.trimIndent(),
        )

    val libraryVolunteers =
        ApiJson.parseToJsonElement(
            """
            {
              "check": {
                "explanation": "A pergunta final convida o grupo a decidir quando testar a ideia.",
                "kind": "explore"
              },
              "fields": {
                "sample": "Sugiro uma caixa com etiqueta, para achar tudo. Testamos hoje?",
                "situation": "As canetas e fichas da biblioteca vivem sumindo."
              },
              "practice": {
                "bridge": {
                  "text": "Os materiais da biblioteca somem. Grave uma sugestão para os voluntários e ouça como ficou.",
                  "title": "Uma sugestão para o grupo"
                },
                "hints": [
                  {
                    "text": "Toque em Gravar e fale com os voluntários."
                  },
                  {
                    "text": "O que o grupo pode fazer no próximo encontro?"
                  }
                ]
              },
              "prompt": "Faça uma sugestão ao grupo.",
              "template": "speak"
            }
            """.trimIndent(),
        )

    val email =
        ApiJson.parseToJsonElement(
            """
            {
              "template":"shortWriting","prompt":"Rewrite the two lines.",
              "fields":{
                "situation":"Bea has the sales report for June. You need a copy by Friday.",
                "parts":[
                  {"id":"subject","label":"Subject","original":"Numbers","sample":"June sales report"},
                  {"id":"opening","label":"First sentence","sample":"Bea, could you send me the report?"}
                ]
              },
              "practice":{"bridge":{"title":"Email","text":"Write to Bea."},"hints":[{"text":"Type."},{"text":"Ask."}]},
              "check":{"kind":"explore","explanation":"A direct question tells Bea how to help."}
            }
            """.trimIndent(),
        )

    val ohmsLaw =
        ApiJson.parseToJsonElement(
            """
            {
              "check": {
                "answer": 0.5,
                "explanation": "Com 12 Ω, a corrente é 6 V ÷ 12 Ω = 0,5 A. Ao reduzir a resistência de 30 Ω para 12 Ω, passa mais corrente pela lâmpada.",
                "inputs": [
                  {
                    "name": "R",
                    "value": 12
                  }
                ],
                "kind": "numeric",
                "output": "current",
                "question": "Qual é a corrente na lâmpada?",
                "tolerance": {
                  "kind": "absolute",
                  "value": 0
                },
                "unit": "A"
              },
              "fields": {
                "outputs": [
                  {
                    "formula": "6 / R",
                    "id": "current",
                    "label": "Corrente",
                    "unit": "A"
                  }
                ],
                "variables": [
                  {
                    "initial": 30,
                    "label": "Resistência total",
                    "max": 30,
                    "min": 6,
                    "name": "R",
                    "step": 2,
                    "unit": "Ω"
                  }
                ]
              },
              "practice": {
                "bridge": {
                  "text": "Uma bateria de 6 V alimenta uma lâmpada. Mude a resistência total do circuito e observe a corrente. Quanto mais corrente passa por essa lâmpada, mais forte ela brilha.",
                  "title": "Vamos ajustar o brilho de uma lâmpada."
                },
                "hints": [
                  {
                    "text": "Mova o controle e observe a leitura em amperes acima do gráfico."
                  },
                  {
                    "text": "Se a corrente estiver baixa demais, reduza a resistência. Se passar do alvo, aumente a resistência."
                  }
                ]
              },
              "prompt": "Ajuste a resistência até a corrente chegar a 0,5 A.",
              "template": "formulaModel"
            }
            """.trimIndent(),
        )
}
