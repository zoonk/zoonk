package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.GenerationFirstLesson
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.android.feature.howitworks.StoryFacts
import com.zoonk.android.feature.howitworks.rememberStory
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.draftGuide
import com.zoonk.android.feature.wait.SetupWait
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.OnboardingGuide
import com.zoonk.api.models.PathGoal
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowSystemClock
import java.util.concurrent.TimeUnit

/** The story over the wait for lesson 1: a learner never loses the lesson, or their way out, to it. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class PlanWaitStoryTest {
    @get:Rule
    val rule: ComposeContentTestRule = createComposeRule()

    private var wait by mutableStateOf<SetupWait>(SetupWait.Lesson(SetupWait.LessonPhase.Writing))
    private val started = mutableListOf<String>()
    private val closed = mutableListOf<Pair<Any?, Any?>>()

    private fun show() =
        rule.setContent {
            val tracker =
                EventTracker { event ->
                    if (event is AnalyticsEvent.OnboardingProgressed) closed += event.step to event.status
                }
            val context =
                SetupWaitContext(goalId = GOAL_ID, onStartLesson = { started += it }, guide = GUIDE, story = FACTS)
            CompositionLocalProvider(LocalEventTracker provides tracker, LocalSetupWait provides context) {
                ZoonkTheme {
                    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
                        PlanWait(
                            wait,
                            GenerationRun(status = GenerationRun.Status.Following),
                            notice = null,
                            subject = SUBJECT,
                            story = rememberStory(GOAL_ID, PathGoal.Kind.LEARN),
                            onSeePlan = {},
                            navigate = {},
                        )
                    }
                }
            }
        }

    private fun press(label: Int) = rule.onNode(hasText(appString(label)) and hasClickAction()).performScrollTo().performClick()

    private fun says(text: Int) = rule.onNodeWithText(appString(text)).performScrollTo().assertIsDisplayed()

    @Test
    fun eachPressTurnsADrawingOrOpensTheNextUntilTheWaitItself() {
        show()

        STORY.forEachIndexed { index, (usual, action, here) ->
            says(usual)
            rule.onNodeWithText(appString(here)).assertDoesNotExist()
            press(action)
            says(here)
            press(if (index == STORY.lastIndex) R.string.onboarding_done else R.string.how_it_works_next)
        }

        rule.onNodeWithText(SUBJECT).assertIsDisplayed()
        assertEquals(listOf<Pair<Any?, Any?>>("place" to "told"), closed)
    }

    @Test
    fun skipLeadsToTheWaitAndHowItWorksTellsItFromTheStart() {
        show()
        press(R.string.how_it_works_start_action)
        press(R.string.how_it_works_next)

        press(R.string.onboarding_skip)
        rule.onNodeWithText(SUBJECT).assertIsDisplayed()
        assertEquals(listOf<Pair<Any?, Any?>>("do" to "skipped"), closed)

        press(R.string.how_it_works_open)
        says(R.string.how_it_works_start_usual)
    }

    @Test
    fun aLessonReadyMidStoryKeepsTheLearnersPlaceAndItsStartOpensIt() {
        show()
        press(R.string.how_it_works_start_action)

        wait = SetupWait.LessonReady(GenerationFirstLesson(LESSON_ID, title = "Waves", ready = true))
        rule.waitForIdle()
        says(R.string.how_it_works_start_here)
        // The moment that holds back a press meant for what was there.
        ShadowSystemClock.advanceBy(1, TimeUnit.SECONDS)

        press(R.string.how_it_works_next)
        says(R.string.how_it_works_do_usual)
        press(R.string.onboarding_start_lesson_one)
        assertEquals(listOf(LESSON_ID), started)
    }

    private companion object {
        const val SUBJECT = "Quantum physics"
        const val LESSON_ID = "lesson-1"
        val FACTS = StoryFacts(firstLesson = null, subjects = emptyList(), worth = emptyList())
        val GUIDE: OnboardingGuide = ApiJson.decodeFromString(draftGuide(steps = listOf("done", "done", "current", "todo")))
        val STORY =
            listOf(
                Triple(R.string.how_it_works_start_usual, R.string.how_it_works_start_action, R.string.how_it_works_start_here),
                Triple(R.string.how_it_works_do_usual, R.string.how_it_works_do_action, R.string.how_it_works_do_here),
                Triple(R.string.how_it_works_returns_usual, R.string.how_it_works_returns_action, R.string.how_it_works_returns_here),
                Triple(R.string.how_it_works_place_usual, R.string.how_it_works_place_action, R.string.how_it_works_place_here),
            )
    }
}
