package com.zoonk.android.feature.activities.code

import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.player.model.ActivityStepContent
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.api.ApiJson
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

object JavaCodeRunner {
    private val starter =
        listOf(
            "public class Main {",
            "    public static void main(String[] args) {",
            "        int total = 0;",
            "        for (int n = 1; n < 100; n++) total += n;",
            "        System.out.println(total);",
            "    }",
            "}",
        ).joinToString("\n")

    private val json: JsonObject =
        ApiJson
            .parseToJsonElement(
                """
                {
                  "check": { "explanation": "n <= 100 lets the loop add 100 too, so it prints 5050.", "kind": "interaction" },
                  "fields": {
                    "editableLines": [4],
                    "expectedOutput": "5050",
                    "language": "java",
                    "mistakes": [{ "feedback": "The loop stops before it adds 100.", "output": "4950" }],
                    "solution": ${ApiJson.encodeToString(starter.replace("n < 100", "n <= 100"))},
                    "starterCode": ${ApiJson.encodeToString(starter)}
                  },
                  "prompt": "Fix the loop so it adds every whole number from 1 to 100.",
                  "template": "codeRunner"
                }
                """.trimIndent(),
            ) as JsonObject

    val content: ActivityStepContent get() = ApiJson.decodeFromJsonElement(ActivityStepContent.serializer(), json)

    fun content(language: String): ActivityStepContent = withFields("language" to JsonPrimitive(language))

    /** [program] as both starter and solution, with only line [editable] the learner's. */
    fun content(
        program: String,
        editable: Int,
    ): ActivityStepContent =
        withFields(
            "starterCode" to JsonPrimitive(program),
            "solution" to JsonPrimitive(program),
            "editableLines" to JsonArray(listOf(JsonPrimitive(editable))),
        )

    /** The runner with an Input card holding [lines]. */
    fun withInput(vararg lines: String): ActivityStepContent = withFields("input" to JsonArray(lines.map(::JsonPrimitive)))

    private fun withFields(vararg changes: Pair<String, JsonElement>): ActivityStepContent {
        val fields = json.getValue("fields") as JsonObject
        val changed = JsonObject(json + ("fields" to JsonObject(fields + changes)))
        return ApiJson.decodeFromJsonElement(ActivityStepContent.serializer(), changed)
    }

    fun step(id: String): LessonStep = ActivityFixtures.step(json, id)
}
