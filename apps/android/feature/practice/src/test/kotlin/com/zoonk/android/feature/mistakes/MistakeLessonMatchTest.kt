package com.zoonk.android.feature.mistakes

import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performFirstLinkClick
import androidx.compose.ui.test.performScrollTo
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.activities.PracticeFixtures
import com.zoonk.android.feature.session.fixture
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.MistakePracticeAnswerInput
import com.zoonk.api.models.MistakePracticeFeedback
import com.zoonk.api.models.PracticeDraft
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** A lesson's match board replayed from mistakes checks itself once the last pair is made, as in the lesson. */
@RunWith(AndroidJUnit4::class)
class MistakeLessonMatchTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val cache =
        AppCache(
            FakeSession(AuthenticatedSession(ANA, "token", "local")),
            CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
        )

    private val matchColumns =
        ApiJson.parseToJsonElement(
            """
            {"id":"4b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b","kind":"matchColumns","position":2,
             "skillId":"5b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b","wordHints":null,
             "exercise":{"content":{"pairs":[{"left":"hola","right":"hello"},{"left":"gato","right":"cat"}]},"fillBlankOptions":[],
               "id":"00000000-0000-4000-8000-000000000001","kind":"matchColumns","matchColumnsRightItems":["cat","hello"],"position":0,
               "readingPromptWords":[],"sentence":null,"sentenceWordOptions":[],"translationOptions":[],"vocabularyOptions":[],"word":null,
               "wordBankOptions":[]}}
            """.trimIndent(),
        )

    private fun activity(name: String): JsonElement {
        val fixtures = ApiJson.parseToJsonElement(checkNotNull(javaClass.getResource("/activity-fixtures.json")).readText()).jsonObject
        val content = fixtures.getValue(name).jsonObject.getValue("content")
        return ApiJson.parseToJsonElement(
            """
            {"id":"4b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b","kind":"activity","position":2,"skillId":"5b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b",
             "citation":null,"image":null,"imagePending":false,"picture":null,"baseMap":null,"minTolerance":null,"roundedAnswer":null,"offersSolution":true,
             "content":$content}
            """.trimIndent(),
        )
    }

    private fun replay(
        step: JsonElement,
        draft: PracticeDraft? = null,
        answer: suspend (MistakePracticeAnswerInput) -> MistakePracticeFeedback = { practiceFeedback() },
    ): FakeMistakesApi {
        val entry = fixture("mistake-practice-lesson-entry")
        val lesson = JsonObject(entry.getValue("lesson").jsonObject + ("step" to step))
        val read = practice(JsonObject(entry + ("lesson" to lesson)))
        val api = FakeMistakesApi(read.copy(practice = listOf(read.practice.single().copy(draft = draft))), answer = answer)
        val viewModel = practiceViewModel(cache, api)
        viewModel.started()
        rule.setContent {
            ZoonkTheme {
                val state by viewModel.state.collectAsStateWithLifecycle()
                state?.let { PracticeRun(it, viewModel, AppContainer.preview(rule.activity), rememberAppNavigator()) }
            }
        }
        rule.waitForIdle()
        return api
    }

    private fun tap(text: String) {
        rule.onNode(hasClickAction() and hasText(text)).performScrollTo().performClick()
        rule.waitForIdle()
    }

    @Test
    fun theFirstSortedCardCanBeUndoneAfterOpeningAnotherDevicesDraft() {
        val step = activity("categorize").jsonObject
        val practice = PracticeFixtures.juneBudget.jsonObject.getValue("practice")
        val canvas = JsonObject(step.getValue("content").jsonObject + ("practice" to practice))
        val placed = """{"placements":{"i1":"chemical"},"history":["i1"]}"""
        val draft = PracticeDraft(null, 7, 0, mapOf("state" to placed))
        val api = replay(JsonObject(step + ("content" to canvas)), draft)
        assertEquals(0, api.places.size)
        tap(appString(R.string.activities_sorting_undo))
        val edited = requireNotNull(api.places.single().draft)
        assertEquals(8L, edited.revision)
        val saved = ApiJson.parseToJsonElement(edited.work.getValue("state")).jsonObject
        assertEquals("{}", saved.getValue("placements").toString())
        assertEquals("[]", saved.getValue("history").toString())
        assertEquals(null, edited.answer)
    }

    @Test
    fun skippingAPartialMatchRevealsTheRemainingPairOnce() {
        val sample =
            LessonStepCheckResult(
                checked = false,
                correctAnswer = null,
                corrections = emptyList(),
                expected = null,
                feedback = null,
                isCorrect = false,
                keyPoints = null,
                savedMistake = false,
                score = null,
                spelling = null,
            )
        val api = replay(matchColumns) { practiceFeedback(isCorrect = false).copy(lessonResult = sample) }

        tap("hola")
        tap("hello")
        rule.onNodeWithText(appString(R.string.questions_dont_know_yet)).performClick()
        rule.waitForIdle()

        rule.onNodeWithText(appString(R.string.player_verdict_sample_answer)).assertExists()
        rule.onNodeWithContentDescription(rule.activity.getString(R.string.questions_matched_with, "gato", "cat")).assertExists()
        assertEquals(1, api.rawAnswers.size)
    }

    @Test
    fun theLastPairOfALanguageMatchChecksItOnce() {
        val api = replay(matchColumns)

        tap("hola")
        tap("hello")
        assertEquals(0, api.rawAnswers.size)
        tap("gato")
        tap("cat")

        assertEquals(1, api.rawAnswers.size)
    }

    @Test
    fun theLastPairOfAMatchPairsActivityChecksItOnce() {
        val api = replay(activity("matchPairs"))

        tap("embarazada")
        tap("pregnant")
        tap("éxito")
        tap("success")
        assertEquals(0, api.rawAnswers.size)
        tap("librería")
        tap("bookstore")

        assertEquals(1, api.rawAnswers.size)
    }

    @Test
    fun aBoardThatFailsToSendWaitsForTryAgain() {
        val api = replay(matchColumns, answer = { throw ApiException(ApiError.Network) })

        tap("hola")
        tap("hello")
        tap("gato")
        tap("cat")
        assertEquals(1, api.rawAnswers.size)

        rule.onNodeWithText(appString(R.string.practice_try_again), substring = true).performFirstLinkClick()
        rule.waitForIdle()
        assertEquals(2, api.rawAnswers.size)
    }
}
