package com.zoonk.android.feature.mock.result

import com.zoonk.android.feature.mock.runner.ITEM_THREE
import com.zoonk.android.feature.mock.runner.runningMock
import com.zoonk.api.ApiJson
import com.zoonk.api.models.MockExam
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject

private const val ESSAY_ONE = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b31"
internal const val ESSAY_TWO = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b32"
private const val IRT_SCALE = """{"max":1000,"min":0}"""

/** Two areas, one right of three: Mathematics went 1 of 2, Languages 0 of 1. */
internal fun result(
    scoring: String = "raw",
    extra: String = "",
): String {
    val mathScore = if (scoring == "irt") """{"high":710,"low":620,"scale":$IRT_SCALE,"score":660}""" else "null"
    val languagesScore = if (scoring == "irt") """{"high":650,"low":570,"scale":$IRT_SCALE,"score":610}""" else "null"
    val fields =
        """"areas":[{"correct":1,"name":"Mathematics","colorKey":"math","score":$mathScore,"secondsPerQuestion":95,"targetSecondsPerQuestion":60,"total":2},
        {"correct":0,"name":"Languages","colorKey":"languages","score":$languagesScore,"secondsPerQuestion":30,"targetSecondsPerQuestion":null,"total":1}],
        "blank":0,"calibration":null,"coherence":null,"correct":1,"irt":null,"minutesUsed":20,"net":null,"plannedMinutes":60,
        "preparation":null,"previous":null,"scoring":"$scoring",
        "topics":[{"area":"Mathematics","correct":1,"name":"Addition","skillId":"s1","total":2},
        {"area":"Languages","correct":0,"name":"Nouns","skillId":"s2","total":1}],"total":3,"unansweredAtTimeout":0"""
    val more = if (extra.isEmpty()) emptyMap() else ApiJson.parseToJsonElement("{$extra}").jsonObject
    return JsonObject(ApiJson.parseToJsonElement("{$fields}").jsonObject + more).toString()
}

internal const val NET =
    """"net":{"blank":10,"max":120,"net":41.5,"partial":0,"penalty":1,"right":58,"wrong":52},"previous":35"""

/** A full mock in the notice's points: P1 missed its minimum, the rest reached theirs and the discursive test is still ahead. */
internal const val FULL_POINTS =
    """"points":{"asked":260,"earned":182,"max":260,"met":true,"minimum":{"unit":"points","value":130},"projected":null,"short":null,
    "parts":[{"asked":60,"earned":6,"max":60,"met":false,"minimum":{"unit":"points","value":8},"projected":null,"short":2,"name":"P1","qualifying":false},
    {"asked":200,"earned":176,"max":200,"met":true,"minimum":{"unit":"percent","value":40},"projected":null,"short":null,"name":"P2","qualifying":false},
    {"asked":10,"earned":8,"max":10,"met":true,"minimum":{"unit":"percent","value":50},"projected":null,"short":null,"name":"Libras","qualifying":true}],
    "unjudged":[{"minimum":{"unit":"points","value":20},"name":"Discursive test"}]}"""

/** What core sends with a result in the notice's points. */
internal const val POINTS_NOTES = """"scoreNotes":{"counts":"points","noticeScoring":null,"relative":false,"scale":null}"""

/** A scaled exam's primary points (ЕГЭ physics: 12 tasks at 1 point, 8 at 2), before the real exam converts them. */
internal const val RAW_POINTS =
    """"points":{"asked":28,"earned":16,"max":28,"met":null,"minimum":null,"projected":null,"short":null,"parts":[],"unjudged":[]},
    "areas":[{"correct":6,"name":"Mechanics","colorKey":"math","points":{"asked":14,"earned":9},"score":null,"secondsPerQuestion":95,"targetSecondsPerQuestion":null,"total":10},
    {"correct":5,"name":"Electrodynamics","colorKey":"science","points":{"asked":14,"earned":7},"score":null,"secondsPerQuestion":80,"targetSecondsPerQuestion":null,"total":10}],
    "topics":[{"area":"Mechanics","correct":6,"name":"Kinematics","points":{"asked":14,"earned":9},"skillId":"s1","total":10},
    {"area":"Electrodynamics","correct":5,"name":"Circuits","points":{"asked":14,"earned":7},"skillId":"s2","total":10}],"correct":11,"total":20"""

internal const val RAW_POINTS_NOTES =
    """"scoreNotes":{"counts":"rawPoints","noticeScoring":null,"relative":false,
    "scale":{"max":100,"min":0,"name":"100-point scale","passScore":null,"score":null}}"""

internal const val CONVERTED_NOTES =
    """"scoreNotes":{"counts":"rawPoints","noticeScoring":null,"relative":false,"total":{"low":24,"high":28,"max":45},
    "scale":{"max":100,"min":0,"name":null,"passScore":36,"score":70,"range":{"low":68,"high":72}}}"""

internal const val COMBINED_POINTS =
    """"total":20,"correct":8,"areas":[],"topics":[],"points":{"asked":28,"earned":16,"max":28,"met":null,"minimum":null,"projected":null,"short":null,"parts":[],"unjudged":[],
    "written":[{"name":"Written test","max":17,"minimum":null,"range":{"low":8,"high":12},"standing":null,"tasks":[]}]}"""

internal fun writtenPoints(
    standing: String,
    range: String?,
): String =
    """"points":{"asked":260,"earned":182,"max":260,"met":true,"minimum":{"unit":"points","value":130},"projected":null,"short":null,
    "parts":[{"asked":60,"earned":40,"max":60,"met":true,"minimum":{"unit":"points","value":8},"projected":null,"short":null,"name":"P1","qualifying":false},
    {"asked":200,"earned":142,"max":200,"met":true,"minimum":{"unit":"percent","value":40},"projected":null,"short":null,"name":"P2","qualifying":false}],
    "unjudged":[],
    "written":[{"name":"Discursive test","max":100,"minimum":{"unit":"points","value":50},"range":$range,"standing":"$standing","decimals":0,
      "tasks":[{"key":"q1","name":"Question 1","max":100,"range":$range}]}]}"""

/** Half of the same exam: each test projected onto its whole length, nothing judged. */
internal const val HALF_POINTS =
    """"points":{"asked":130,"earned":91,"max":260,"met":null,"minimum":{"unit":"points","value":130},"projected":182,"short":null,
    "parts":[{"asked":30,"earned":9,"max":60,"met":null,"minimum":{"unit":"points","value":8},"projected":18,"short":null,"name":"P1","qualifying":false},
    {"asked":100,"earned":82,"max":200,"met":null,"minimum":{"unit":"percent","value":40},"projected":164,"short":null,"name":"P2","qualifying":false}],
    "unjudged":[]}"""

internal const val HALF_SHAPE = """"fullLength":false,"shape":{"area":null,"day":1,"kind":"half"}"""

internal const val IRT = """"irt":{"high":680,"low":610,"scale":$IRT_SCALE,"score":645,"se":18,"theta":0.4},"previous":612"""

internal const val MISSED =
    """{"area":"Languages","citation":null,"context":null,"correctAnswer":"house","explanation":"A noun names a thing.",
    "format":"multipleChoice","itemId":"$ITEM_THREE","learnerAnswer":"run","number":3,"outcome":"wrong",
    "question":"Which word is a noun?","options":null,"seconds":0,"set":null,"topic":null,"unsure":false}"""

private const val ESSAY_WRITING =
    """{"charactersPerLine":87,"keySource":"practiceKey","lines":30,"maxCharactersPerLine":160,"minimumWords":30,"points":null,
    "taskKey":"essay","title":"Cities and transport","criteria":[{"id":"c1","name":"Argument","points":null},
    {"id":"c2","name":"Cohesion","points":null}]}"""

internal fun pendingEssay(
    item: String = ESSAY_ONE,
    unsure: Boolean = false,
    grading: Boolean = false,
) =
    """{"area":"Writing","context":null,"grade":null,"grading":$grading,"itemId":"$item","question":"Write about cities.","status":"pending","text":"Cities grow.","unsure":$unsure,
    "writing":$ESSAY_WRITING}"""

internal fun gradedEssay(unsure: Boolean = false) =
    """{"area":"Writing","context":null,"itemId":"$ESSAY_ONE","question":"Write about cities.","status":"graded","unsure":$unsure,
    "text":"Cities grow and that is it. Transport must follow them.",
    "writing":$ESSAY_WRITING,
    "grade":{"kind":"levels","guide":{"steps":[{"kind":"fix"}]},"errors":[],"ignoredFrom":null,"progress":null,
     "criteria":[{"comment":"Loose.","id":"c1","level":"partial","name":"Argument","quote":"Cities grow and that is it."},
      {"comment":"Linked.","id":"c2","level":"strong","name":"Cohesion","quote":null}],
     "nextStep":{"criterionId":"c1","kind":"criterion","title":"Tie your argument to the thesis",
      "example":"Because cities grow, transport must too.","quote":"Cities grow and that is it.",
      "text":"Say why each point supports what you claim about cities."}}}"""

internal const val SPEAKING =
    """{"exam":"dele","language":"es","level":"B2","paper":"Prueba 4","source":"https://examenes.cervantes.es/dele-b2","title":"DELE B2",
    "estimate":{"complete":true,"high":17,"low":14,"total":25,"typed":false},"id":"6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b41",
    "pass":{"kind":"group","min":30,"of":50},"prepMinutes":20,"prepTasks":["1","2"],
    "tasks":[{"activity":"weighProposals","key":"1","minutes":{"min":6,"max":7},"mode":"monologueThenInteraction","name":"Valorar propuestas","options":2,"prepMinutes":10,
      "prepShared":null,"role":"examiner","stimulus":"text","conversationId":"6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b51","status":"completed"},
     {"activity":"imaginePhoto","key":"2","minutes":{"min":5,"max":5},"mode":"monologue","name":"Describir una situación","options":1,"prepMinutes":0,
      "prepShared":null,"role":"partner","stimulus":"photos","conversationId":"6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b52","status":"completed"}]}"""

/** A finished mock; [extra]'s top-level fields replace the defaults. */
internal fun finishedMock(
    result: String = result(),
    extra: String = "",
): MockExam =
    runningMock(
        current = "null",
        extra = """"status":"finished","result":$result,"sections":[]${if (extra.isEmpty()) "" else ",$extra"}""",
    )
