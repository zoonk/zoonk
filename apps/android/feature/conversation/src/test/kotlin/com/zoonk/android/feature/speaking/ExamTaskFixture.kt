package com.zoonk.android.feature.speaking

/** An exam task's `examTask` for a conversation. */
val EXAM_TASK =
    """
    {"exam":"dele","language":"es","level":"B2","paper":"Prueba 4","source":"https://examenes.cervantes.es/dele-b2","title":"DELE B2",
    "card":{"instructions":["Lee las propuestas."],"photos":[],"prompts":["¿Cuál prefieres?"],"summary":"Choose one of four proposals.",
     "table":null,"text":{"title":"Propuestas","body":"Una.\n\nDos."}},
    "criteria":[
      {"display":"band","halfBands":false,"key":"fluency","levelBand":2,"levelMark":2,"maxBand":3,"name":"Fluidez","points":null,"sound":true,"voiceOnly":true},
      {"display":"band","halfBands":false,"key":"range","levelBand":2,"levelMark":2,"maxBand":3,"name":"Alcance","points":null,"sound":false,"voiceOnly":false}
    ],
    "cues":[],"nextTask":"2","number":1,"sectionId":null,
    "task":{"activity":"weighProposals","key":"1","minutes":{"min":6,"max":7},"mode":"monologueThenInteraction","name":"Valorar propuestas","options":2,"prepMinutes":10,
     "prepShared":null,"role":"examiner","stimulus":"text"},
    "taskCount":4}
    """.trimIndent()
