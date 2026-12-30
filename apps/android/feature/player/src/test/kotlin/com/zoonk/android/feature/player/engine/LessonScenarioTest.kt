package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepImage
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.model.toApi
import com.zoonk.android.feature.player.model.toLessonAnswer
import com.zoonk.android.feature.player.model.toLessonStep
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonMap
import com.zoonk.api.models.LessonPlace
import com.zoonk.api.models.LessonStepAnswer
import com.zoonk.api.models.PlayableLibraryStep
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.Parameterized
import java.io.File
import java.util.UUID
import kotlin.time.Instant

/**
 * The lessons the web's own reducer tests play (`lesson-player-reducer.test.ts` writes the file), replayed here: after each
 * action, the learner sees here what they see on the web.
 */
@RunWith(Parameterized::class)
class LessonScenarioTest(
    @Suppress("unused") private val title: String,
    private val written: JsonObject,
) {
    /** The API's screens are named by UUID, the web's test screens by a word. */
    private val names =
        (written.openers() + written.list("steps")).associate {
            it.jsonObject.text("id")!!.let { name ->
                uuid(name) to name
            }
        }
    private val scenario = written.withUuids().jsonObject

    @Test
    fun playsAsOnTheWeb() {
        val read = { step: JsonElement -> ApiJson.decodeFromJsonElement(PlayableLibraryStep.serializer(), step).toLessonStep() }
        val screens = scenario.list("steps").map(read)
        val openers = scenario.openers().map(read)
        val map = listOf(MAP).filter { scenario.flag("hasMap") }
        val states =
            mutableListOf<LessonPlayerState?>(
                LessonPlayerState.initial("lesson", screens + map, now = 0, openers, scenario.text("targetLanguage")),
            )
        val expected = mutableListOf(written.getValue("opens").jsonObject.toMap())
        compare("as the lesson opens", expected.first(), states.first()!!)

        scenario.list("moves").forEachIndexed { index, item ->
            val move = item.jsonObject
            val from =
                move
                    .getValue("from")
                    .jsonPrimitive.content
                    .toInt()
            val shown =
                expected[from] +
                    written
                        .list("moves")[index]
                        .jsonObject
                        .getValue("after")
                        .jsonObject
            val next = states[from]?.play(move.getValue("action").jsonObject)
            val restarts = written.list("moves")[index].jsonObject["restarted"]
            if (next != null && restarts != null) {
                val restarted = (openers + screens).map(LessonStep::id).filter { next.round(it) != states[from]!!.round(it) }
                val moment = "restarted by move ${index + 1}, ${move.getValue("action").jsonObject.text("type")}"
                assertEquals(moment, restarts.plain(), restarted.named())
            }
            states += next
            expected += shown
            if (next != null) compare("after move ${index + 1}, ${move.getValue("action").jsonObject.text("type")}", shown, next)
        }
    }

    private fun compare(
        moment: String,
        expected: Map<String, JsonElement>,
        state: LessonPlayerState,
    ) {
        val shown = state.shown()
        val lines = { read: (String) -> Any? -> expected.keys.sorted().joinToString("\n") { "$it: ${read(it)}" } }
        assertEquals(moment, lines { expected.getValue(it).plain() }, lines { shown.getValue(it).named() })
    }

    /** Null for what this app plays outside its reducer. */
    private fun LessonPlayerState.play(action: JsonObject): LessonPlayerState? {
        val played = lessonAction(action, this)
        if (played is Played.Resumed) return resume(played.answers, now = 0)
        if (played !is Played.Action) return null
        return reduce(this, played.action, 0).recordPlace(this, played.action)
    }

    private fun lessonAction(
        action: JsonObject,
        state: LessonPlayerState,
    ): Played {
        val stepId = action.text("stepId").orEmpty()
        val opening = action["opening"] != null && action.flag("opening")
        val stepIds = action["stepIds"]?.ids().orEmpty()
        return when (val type = action.text("type")) {
            "checkConfirmed" -> LessonAction.CheckConfirmed(stepId, action.text("attemptId")!!, action.flag("savedMistake"))

            "checkFailed" -> LessonAction.CheckFailed(stepId)

            "checkResolved" -> LessonAction.CheckResolved(stepId, action.getValue("result").jsonObject.toResult(), action.flag("counts"))

            "checkStarted" -> LessonAction.CheckStarted(stepId)

            "completionFailed" -> LessonAction.CompletionFailed

            "completionRetried" -> LessonAction.CompletionRetried

            "continue" -> LessonAction.Continue

            "explainFirst" -> LessonAction.ExplainFirst

            "knowThis" -> LessonAction.KnowThis

            "navigate" -> if (action.text("direction") == "prev") LessonAction.GoBack else LessonAction.Continue

            "runResynced" -> action.toResync()

            "runStarted" -> action.toStart()

            "selectAnswer" -> LessonAction.SelectAnswer(stepId, action["answer"]?.toAnswer())

            "skipRestored" -> LessonAction.RestoreSkill

            "skipSpeaking" -> LessonAction.SkipSkill(state.speakingLeftOut(stepIds), opening)

            "skipSteps" -> LessonAction.SkipSteps(stepIds)

            "skipWriting" -> if (stepId.isEmpty()) LessonAction.SkipSkill(DaySkill.Writing, opening) else LessonAction.DontKnow(stepId)

            "takeDisputed" -> LessonAction.TakeDisputed(stepId)

            "tryAgain" -> LessonAction.TryAgain

            "unsentPlaced" -> return Played.Resumed(action.answers("answers"))

            // The view model opens the lesson again in the other script, with its answers as the server writes them.
            "stepsRewritten" -> return Played.Elsewhere

            else -> error("The replay doesn't know $type")
        }.let(Played::Action)
    }

    private sealed interface Played {
        class Action(
            val action: LessonAction,
        ) : Played

        class Resumed(
            val answers: List<RunAnswer>,
        ) : Played

        data object Elsewhere : Played
    }

    private fun LessonPlayerState.speakingLeftOut(stepIds: List<String>): DaySkill =
        DaySkill.Speaking(cantListen = stepIds.any { steps[it]?.isUnspeakable(cantListen = false) == false })

    private fun JsonObject.toStart() =
        LessonAction.RunStarted(
            runId = text("runId")!!,
            answers = answers("answers"),
            hyperdrive =
                getValue("hyperdrive").jsonObject.let {
                    HyperdriveStart(
                        it.getValue("knownStepIds").ids().toSet(),
                        it
                            .getValue("streak")
                            .jsonPrimitive.content
                            .toInt(),
                    )
                },
            startedAt = Instant.parse(text("startedAt")!!),
            optionalStepIds = this["optionalStepIds"]?.ids().orEmpty(),
            heldAnswers = answers("held"),
            keepsScreen = flag("keepsScreen"),
            workedStepIds = getValue("workedStepIds").ids().toSet(),
            place = place(),
        )

    private fun JsonObject.toResync() =
        LessonAction.RunResynced(
            runId = text("runId"),
            answers = answers("answers"),
            optionalStepIds = this["optionalStepIds"]?.ids().orEmpty(),
            pictures =
                (this["pictures"] as? JsonArray).orEmpty().associate {
                    val image = it.jsonObject.getValue("image").jsonObject
                    it.jsonObject.text("stepId")!! to StepImage(image.text("id")!!, image.text("url")!!, image.text("alt")!!, null, null)
                },
            place = place(),
        )

    private fun JsonObject.place() = this["place"]?.let { ApiJson.decodeFromJsonElement(LessonPlace.serializer(), it) }

    private fun JsonObject.answers(key: String) =
        list(key).map(JsonElement::jsonObject).map {
            RunAnswer(
                stepId = it.text("stepId")!!,
                isCorrect = it.flag("isCorrect"),
                answeredAt = Instant.parse(it.text("answeredAt")!!),
                answer = it["answer"]?.toAnswer(),
                result = it.getValue("result").jsonObject.toResult(),
            )
        }

    private fun JsonObject.toResult() =
        StepResult(
            isCorrect = flag("isCorrect"),
            checked = flag("checked"),
            answerText = text("answerText"),
            correctAnswer = text("correctAnswer"),
            feedback = text("feedback"),
            savedMistake = flag("savedMistake"),
            score = getValue("score").jsonPrimitive.doubleOrNull,
            attemptId = text("attemptId"),
            disputed = flag("disputed"),
        )

    private fun JsonElement.toAnswer(): LessonAnswer? =
        when {
            this is JsonNull -> null
            jsonObject.text("kind") == "hook" -> LessonAnswer.Hook(jsonObject.text("optionId")!!)
            else -> ApiJson.decodeFromJsonElement(LessonStepAnswer.serializer(), this).toLessonAnswer()
        }

    /** What the web writes after each action, in the web's words. */
    private fun LessonPlayerState.shown(): Map<String, Any?> {
        val screen = screen()
        val onMap = currentStep?.id == LESSON_MAP_STEP_ID && phase != LessonPhase.Completed
        val step = screen.step.takeUnless { onMap }
        val inView = showAttemptInView()

        return mapOf(
            "answers" to answers.mapValues { it.value.written() },
            "canExplainFirst" to screen.canExplainFirst,
            "canGoBack" to screen.canGoBack,
            "canKnowThis" to screen.canKnowThis,
            "checkFailed" to checkFailed,
            "completion" to completion?.let { mapOf("status" to it.status.word(), "testedOut" to it.testedOut) },
            "firstVerdicts" to firstVerdicts,
            "helped" to steps.keys.filter { it in helped },
            "hyperdriveStreak" to screen.hyperdriveStreak?.toDouble(),
            "notice" to noticeWord(),
            "phase" to if (onMap) "map" else phase.word(),
            "position" to position.toDouble().takeIf { step != null },
            "queue" to queue - LESSON_MAP_STEP_ID,
            "quickCheck" to (quickCheck != null),
            "results" to results.mapValues { it.value.shown() },
            "revealed" to revealed.mapValues { it.value.toDouble() },
            "reviewing" to reviewing,
            "screen" to step?.id,
            "secondTry" to (step != null && screen.secondTry),
            "segments" to screen.segments.map { it.word() },
            "shownAnswer" to step?.let { inView.answers[it.id]?.written() },
            "shownResult" to step?.let { inView.results[it.id]?.shown() },
            "skippedWritingStepIds" to skippedWritingStepIds,
            "struggleOffer" to screen.struggleOffer?.id,
            "tryAgain" to (missedTry != null),
            "unavailableStepIds" to unavailableStepIds.filterNot(queue::contains),
        )
    }

    private fun StepResult.shown(): Map<String, Any?> {
        if (disputed) return mapOf("disputed" to true)

        return mapOf(
            "answerText" to answerText,
            "checked" to checked,
            "correctAnswer" to correctAnswer,
            "feedback" to feedback,
            "isCorrect" to isCorrect,
            "savedMistake" to savedMistake,
        )
    }

    private fun LessonPlayerState.noticeWord(): String? =
        when {
            notice != LessonNotice.SkillSkipped -> notice?.word()
            skillRestore?.skill is DaySkill.Speaking -> "speakingSkipped"
            else -> "writingSkipped"
        }

    private fun LessonAnswer.written(): Any? =
        when (this) {
            is LessonAnswer.Hook -> mapOf("kind" to "hook", "optionId" to optionId)
            else -> ApiJson.encodeToJsonElement(LessonStepAnswer.serializer(), toApi()!!).plain()
        }

    /** The screens' UUIDs back in the test's words, in keys too. */
    private fun Any?.named(): Any? =
        when (this) {
            is Map<*, *> -> entries.sortedBy { it.key.named().toString() }.associate { it.key.named() to it.value.named() }
            is Collection<*> -> map { it.named() }
            is String -> names[this] ?: this
            else -> this
        }

    private fun JsonElement.withUuids(key: String? = null): JsonElement =
        when (this) {
            is JsonObject -> JsonObject(mapValues { it.value.withUuids(it.key) })
            is JsonArray -> JsonArray(map { it.withUuids(key) })
            is JsonPrimitive -> if (key in ID_KEYS && content in names.values) JsonPrimitive(uuid(content)) else this
        }

    companion object {
        private val ID_KEYS = setOf("id", "stepId", "stepIds", "optionalStepIds", "workedStepIds", "knownStepIds", "samples")

        private val MAP =
            LessonStep(
                LESSON_MAP_STEP_ID,
                null,
                StepContent
                    .Map(LessonMap(ideas = emptyList(), shape = LessonMap.Shape.HUB), "Clouds"),
            )

        private fun uuid(name: String) = UUID.nameUUIDFromBytes(name.toByteArray()).toString()

        private fun Enum<*>.word() = name.replaceFirstChar(Char::lowercase)

        private fun JsonObject.text(key: String) = (this[key] as? JsonPrimitive)?.contentOrNull

        private fun JsonObject.flag(key: String) = getValue(key).jsonPrimitive.booleanOrNull!!

        private fun JsonObject.list(key: String) = getValue(key).jsonArray

        private fun JsonObject.openers() = (this["openers"] as? JsonArray).orEmpty()

        private fun JsonElement.ids() = jsonArray.map { it.jsonPrimitive.content }

        private fun JsonElement.plain(): Any? =
            when (this) {
                is JsonObject -> entries.sortedBy { it.key }.associate { it.key to it.value.plain() }
                is JsonArray -> map { it.plain() }
                is JsonNull -> null
                is JsonPrimitive -> if (isString) content else booleanOrNull ?: doubleOrNull
            }

        @JvmStatic
        @Parameterized.Parameters(name = "{0}")
        fun scenarios(): List<Array<Any>> =
            ApiJson
                .parseToJsonElement(File(requireNotNull(System.getProperty("zoonk.lessonScenarios"))).readText())
                .jsonArray
                .map { arrayOf(it.jsonObject.text("title")!!, it.jsonObject) }
    }
}
