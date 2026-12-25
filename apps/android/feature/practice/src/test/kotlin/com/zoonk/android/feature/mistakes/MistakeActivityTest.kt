package com.zoonk.android.feature.mistakes

import android.os.Looper
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.activities.PracticeFixtures
import com.zoonk.android.feature.activities.controlAnswer
import com.zoonk.android.feature.guide.GuideWork
import com.zoonk.android.feature.guide.PracticeGuides
import com.zoonk.android.feature.player.engine.guided
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.practice.RunPhase
import com.zoonk.android.feature.session.fixture
import com.zoonk.api.models.GuideMove
import com.zoonk.api.models.LessonStepAnswer
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerTurnsValue
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.MistakePracticeAnswerInput
import com.zoonk.api.models.MistakePracticeAnswerInputStepAnswer.LessonStepAnswerValue
import com.zoonk.api.models.MistakePracticePracticeInnerSubmitted
import com.zoonk.api.models.MistakePracticeProgress
import com.zoonk.api.models.MistakePracticeProgress.Verdict
import com.zoonk.api.models.PlayedTurn
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf

@RunWith(AndroidJUnit4::class)
class MistakeActivityTest {
    @Test
    fun notebookKeepsTheLastEditAndHoldsTheRecordedVerdictUntilContinue() =
        runTest {
            fun cache() =
                AppCache(
                    FakeSession(AuthenticatedSession(ANA, "token", "local")),
                    CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
                )
            val entry = fixture("mistake-practice-lesson-entry")
            val lesson = entry.getValue("lesson").jsonObject
            val step = lesson.getValue("step").jsonObject + ("offersSolution" to JsonPrimitive(true))
            val original = JsonObject(step + mapOf("kind" to JsonPrimitive("activity"), "content" to PracticeFixtures.ohmsLaw))
            val read = practice(JsonObject(entry + ("lesson" to JsonObject(lesson + ("step" to original)))))
            val api = FakeMistakesApi(read)
            val first = practiceViewModel(cache(), api)
            val id = requireNotNull(first.started().lesson?.currentStep).id
            val answer = controlAnswer(mapOf("R" to 20.0))
            first.selectLesson(LessonAnswer.Activity(answer))
            shadowOf(Looper.getMainLooper()).idle()
            val draft = requireNotNull(api.places.last().draft)
            val resumed = read.practice.single().copy(draft = draft)
            val lessonState = practiceViewModel(cache(), FakeMistakesApi(read.copy(practice = listOf(resumed)))).started().lesson
            assertEquals(LessonAnswer.Activity(answer), lessonState?.answers?.get(id))
            val result =
                LessonStepCheckResult(
                    checked = true,
                    correctAnswer = "0,5 A",
                    corrections = emptyList(),
                    expected = null,
                    feedback = "Try 12 Ω",
                    isCorrect = false,
                    keyPoints = null,
                    savedMistake = false,
                    score = null,
                    spelling = null,
                )
            val feedback = practiceFeedback(isCorrect = false).copy(lessonResult = result)
            val submitted = MistakePracticePracticeInnerSubmitted(answer, feedback)
            val grade = MistakePracticeProgress(feedback.answerId, false, 0, Verdict.WRONG)
            val returned = read.copy(practice = listOf(read.practice.single().copy(submitted = submitted)), progress = listOf(grade))
            val finalApi = FakeMistakesApi(returned)
            val replay = practiceViewModel(cache(), finalApi)
            val checked = replay.started()
            assertTrue(checked.run.phase is RunPhase.Checked)
            assertEquals(
                "Try 12 Ω",
                checked.lesson
                    ?.results
                    ?.get(id)
                    ?.feedback,
            )
            assertEquals(listOf(feedback.answerId), checked.answerIds)
            assertTrue(finalApi.places.isEmpty())
            replay.next(checked.read.questions)
            shadowOf(Looper.getMainLooper()).idle()
            assertNull(finalApi.places.single().draft)
            assertEquals(read.roundId, finalApi.places.single().roundId)
            assertTrue(finalApi.rawAnswers.isEmpty())
        }

    @Test
    fun aPracticePlayedInTurnsSendsItsPressesAndGoesOn() =
        runTest {
            val entry = fixture("mistake-practice-lesson-entry")
            val lesson = entry.getValue("lesson").jsonObject
            val played =
                PracticeGuides.all
                    .getValue("plants")
                    .getValue("step")
                    .jsonObject
            val step = JsonObject(played + ("offersSolution" to JsonPrimitive(true)))
            val api = FakeMistakesApi(practice(JsonObject(entry + ("lesson" to JsonObject(lesson + ("step" to step))))))
            val viewModel =
                practiceViewModel(
                    AppCache(
                        FakeSession(AuthenticatedSession(ANA, "token", "local")),
                        CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
                    ),
                    api,
                )
            val opened = viewModel.started()
            val id = requireNotNull(opened.lesson?.currentStep).id
            var turns = 0
            while (turns++ < 6) {
                val shown =
                    requireNotNull(
                        viewModel.state.value
                            ?.lesson
                            ?.guided,
                    )
                (shown.turn.move as? GuideMove.GuidePickValue)?.value?.options?.first { it.isCorrect }?.let { option ->
                    viewModel.editPractice(id, GuideWork.KEY, requireNotNull(shown.press(option.id)).encode())
                }
                viewModel.nextTurn()
            }
            shadowOf(Looper.getMainLooper()).idle()

            val sent = (api.rawAnswers.single() as MistakePracticeAnswerInput.MistakePracticeAnswerInputStepValue).value.answer
            val answer = ((sent as LessonStepAnswerValue).value as LessonStepAnswer.LessonStepAnswerActivityValue).value.answer
            assertEquals(
                listOf("case:fern", "case:basil", "case:ivy", "case:lily").zip(listOf("wait", "water", "water", "wait")) { turn, press ->
                    PlayedTurn(turn, listOf(press), false)
                },
                (answer as LessonStepAnswerActivityAnswerTurnsValue).value.turns,
            )
            assertTrue(api.finishes.isNotEmpty())
        }
}
