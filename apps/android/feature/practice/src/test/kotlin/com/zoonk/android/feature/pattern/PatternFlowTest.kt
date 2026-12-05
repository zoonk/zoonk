package com.zoonk.android.feature.pattern

import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.practice.FailingSessionContinuation
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.MistakePattern
import kotlinx.coroutines.CompletableDeferred
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class PatternFlowTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private fun show(
        pattern: MistakePattern,
        api: FakePatternApi,
    ): PatternViewModel = patternViewModel(api).also { it.begin(pattern) }.also(::show)

    private fun show(viewModel: PatternViewModel) {
        rule.setContent {
            ZoonkTheme {
                val drill by viewModel.state.collectAsStateWithLifecycle()
                drill?.let { PatternContent(it, viewModel, AppContainer.preview(rule.activity)) }
            }
        }
    }

    private fun answer(option: String) {
        rule.onNodeWithText(option).performClick()
        rule.onNodeWithText(appString(R.string.practice_check)).performClick()
    }

    @Test
    fun aFailedContinueStaysOnTheResultWithoutEarnedBeats() {
        val steps = FailingSessionContinuation()
        show(patternViewModel(steps = steps).also { it.begin(pattern()) })

        rule.onNodeWithText(appString(R.string.pattern_practice)).performClick()
        answer("partenza")
        rule.onNodeWithText(appString(R.string.practice_continue)).performClick()
        answer("salita")
        rule.onNodeWithText(appString(R.string.pattern_see_how_it_went)).performClick()
        rule.onNodeWithText(appString(R.string.practice_continue)).performClick()

        assertEquals(1, steps.calls)
        rule.onNodeWithText(appString(R.string.pattern_got_it)).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.player_next_step_failed)).assertIsDisplayed()
    }

    @Test
    fun aSaveThatDidNotGoThroughIsSentAgainAsTheSameDrill() {
        val api = FakePatternApi(failures = 1)
        show(pattern(), api)

        rule.onNodeWithText(appString(R.string.pattern_practice)).performClick()
        answer("partenza")
        rule.onNodeWithText(appString(R.string.practice_continue)).performClick()
        answer("salita")
        rule.onNodeWithText(appString(R.string.pattern_see_how_it_went)).performClick()

        rule.onNodeWithText(appString(R.string.practice_save_error)).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.practice_try_again)).performClick()

        rule.onNodeWithText(appString(R.string.pattern_got_it)).assertIsDisplayed()
        assertEquals(
            1,
            api.practices
                .map { it.requestId }
                .distinct()
                .size,
        )
        assertEquals(2, api.practices.size)
    }

    @Test
    fun leavingWhileTheDrillSavesWaitsForItSoTheDrillStillCounts() {
        val api = FakePatternApi(gate = CompletableDeferred())
        val viewModel = show(pattern(), api)

        rule.onNodeWithText(appString(R.string.pattern_practice)).performClick()
        answer("partenza")
        rule.onNodeWithText(appString(R.string.practice_continue)).performClick()
        answer("salita")
        rule.onNodeWithText(appString(R.string.pattern_see_how_it_went)).performClick()
        rule.onNodeWithContentDescription(appString(R.string.task_leave)).performClick()

        assertFalse(viewModel.closed.value)
        api.gate?.complete(Unit)
        rule.waitForIdle()
        assertTrue(viewModel.closed.value)
        assertEquals(1, api.saved)
    }

    @Test
    fun aRightAnswerWithSpacesAroundItIsMarkedRight() {
        show(pattern(firstAnswer = " partenza "), FakePatternApi())

        rule.onNodeWithText(appString(R.string.pattern_practice)).performClick()
        answer("partenza")

        rule.onNodeWithText(appString(R.string.questions_correct)).assertIsDisplayed()
    }

    @Test
    fun afterTheProcessEndsTheDrillComesBackAndItsSaveCountsOnce() {
        val api = FakePatternApi(failures = 1)
        val saved = SavedStateHandle()
        patternViewModel(api, saved).run {
            begin(pattern())
            start()
            pick(1)
            check()
            next()
            pick(0)
            check()
            next()
        }

        show(patternViewModel(api, SavedStateHandle(saved.keys().associateWith { saved.get<Any>(it) })).also { it.begin(pattern()) })
        rule.onNodeWithText(appString(R.string.questions_correct)).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.pattern_see_how_it_went)).performClick()

        rule.onNodeWithText(appString(R.string.pattern_got_it)).assertIsDisplayed()
        assertEquals(2, api.practices.size)
        assertEquals(
            1,
            api.practices
                .map { it.requestId }
                .distinct()
                .size,
        )
    }

    @Test
    fun aSecondTryAgainWhileTheFirstIsOnItsWaySendsNothingMore() {
        val api = FakePatternApi(failures = 1)
        val viewModel = patternViewModel(api)
        viewModel.begin(pattern())
        viewModel.start()
        viewModel.pick(1)
        viewModel.check()
        viewModel.next()
        viewModel.pick(0)
        viewModel.check()
        viewModel.next()

        api.gate = CompletableDeferred()
        viewModel.retry()
        viewModel.retry()

        assertEquals(2, api.practices.size)
    }
}
