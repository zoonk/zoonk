package com.zoonk.android.feature.player.language

import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.toLessonStep
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonExercise.LessonExerciseReplyValue
import com.zoonk.api.models.PlayableLibraryStep
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** Core's conversations, one reply step per turn, shared with the Apple app's tests: `italian`, `sameLanguage` and `japanese`. */
object ReplyFixtures {
    private val all: JsonObject by lazy {
        ApiJson.parseToJsonElement(checkNotNull(javaClass.getResource("/reply-conversations.json")).readText()).jsonObject
    }

    private fun conversation(name: String) = checkNotNull(all[name]) { "No conversation $name" }.jsonObject

    fun targetLanguage(name: String): String = conversation(name).getValue("targetLanguage").jsonPrimitive.content

    fun language(name: String): String = conversation(name).getValue("language").jsonPrimitive.content

    fun turn(
        name: String,
        index: Int,
    ) = conversation(name).getValue("steps").jsonArray[index].jsonObject

    fun withAlternative(
        step: LessonStep,
        vararg words: String,
    ): LessonStep {
        val language = step.content as StepContent.Language
        val exercise = (language.exercise as LessonExerciseReplyValue).value
        val sentence = checkNotNull(exercise.sentence).copy(otherSentenceOrders = listOf(words.toList()))
        return step.copy(content = language.copy(exercise = LessonExerciseReplyValue(exercise.copy(sentence = sentence))))
    }

    fun steps(name: String): List<LessonStep> =
        conversation(name).getValue("steps").jsonArray.mapIndexed { index, step ->
            ApiJson.decodeFromJsonElement(PlayableLibraryStep.serializer(), step).toLessonStep(index)
        }
}
