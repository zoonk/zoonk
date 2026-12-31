package com.zoonk.android.feature.mock.result

import com.zoonk.android.feature.mock.runner.runningMock
import com.zoonk.api.ApiJson
import com.zoonk.api.models.MockExam
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject

private const val ESSAY_ONE = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b31"

/** Two areas, one right of three: Mathematics went 1 of 2, Languages 0 of 1. */
internal fun result(extra: String = ""): String {
    val fields =
        """"areas":[{"correct":1,"name":"Mathematics","colorKey":"math","score":null,"secondsPerQuestion":95,"targetSecondsPerQuestion":60,"total":2},
        {"correct":0,"name":"Languages","colorKey":"languages","score":null,"secondsPerQuestion":30,"targetSecondsPerQuestion":null,"total":1}],
        "blank":0,"calibration":null,"coherence":null,"correct":1,"irt":null,"minutesUsed":20,"net":null,"plannedMinutes":60,
        "preparation":null,"previous":null,"scoring":"raw",
        "topics":[{"area":"Mathematics","correct":1,"name":"Addition","skillId":"s1","total":2},
        {"area":"Languages","correct":0,"name":"Nouns","skillId":"s2","total":1}],"total":3,"unansweredAtTimeout":0"""
    val more = if (extra.isEmpty()) emptyMap() else ApiJson.parseToJsonElement("{$extra}").jsonObject
    return JsonObject(ApiJson.parseToJsonElement("{$fields}").jsonObject + more).toString()
}

private const val ESSAY_WRITING =
    """{"charactersPerLine":87,"keySource":"practiceKey","answerLength":{"max":30,"min":null,"unit":"lines"},"lines":30,"maxCharactersPerLine":160,"minimumWords":30,"points":null,
    "taskKey":"essay","title":"Cities and transport","criteria":[{"id":"c1","name":"Argument","points":null},
    {"id":"c2","name":"Cohesion","points":null}]}"""

internal fun pendingEssay(grading: Boolean = false) =
    """{"area":"Writing","context":null,"grade":null,"grading":$grading,"itemId":"$ESSAY_ONE","question":"Write about cities.","status":"pending","text":"Cities grow.","unsure":false,
    "writing":$ESSAY_WRITING}"""

internal fun gradedEssay() =
    """{"area":"Writing","context":null,"itemId":"$ESSAY_ONE","question":"Write about cities.","status":"graded","unsure":false,
    "text":"Cities grow and that is it. Transport must follow them.",
    "writing":$ESSAY_WRITING,
    "grade":{"kind":"levels","guide":{"steps":[{"kind":"fix"}]},"errors":[],"ignoredFrom":null,"progress":null,
     "criteria":[{"comment":"Loose.","id":"c1","level":"partial","name":"Argument","quote":"Cities grow and that is it."},
      {"comment":"Linked.","id":"c2","level":"strong","name":"Cohesion","quote":null}],
     "nextStep":{"criterionId":"c1","kind":"criterion","title":"Tie your argument to the thesis",
      "example":"Because cities grow, transport must too.","quote":"Cities grow and that is it.",
      "text":"Say why each point supports what you claim about cities."}}}"""

/** A finished mock; [extra]'s top-level fields replace the defaults. */
internal fun finishedMock(
    result: String = result(),
    extra: String = "",
): MockExam =
    runningMock(
        current = "null",
        extra = """"status":"finished","result":$result,"sections":[]${if (extra.isEmpty()) "" else ",$extra"}""",
    )
