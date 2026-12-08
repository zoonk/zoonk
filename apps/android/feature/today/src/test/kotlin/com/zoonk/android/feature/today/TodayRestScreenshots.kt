package com.zoonk.android.feature.today

import android.graphics.Bitmap
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.focustest.unusedFocusTests
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.GoalLimitReason
import com.zoonk.android.feature.onboarding.OnboardingLeft
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.learnGoalOf
import com.zoonk.android.feature.onboarding.learnPlanOf
import com.zoonk.android.feature.onboarding.revealTodayOf
import com.zoonk.android.feature.onboarding.setup.RevealDoors
import com.zoonk.android.feature.onboarding.setup.TodayPlanReveal
import com.zoonk.android.feature.onboarding.setup.rememberReveal
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.session.FakeStudyApi
import com.zoonk.android.feature.session.StudyOpener
import com.zoonk.android.feature.session.decodeFixture
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.SuggestedGoal
import com.zoonk.api.models.Today
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID

/** Review renders of Today's pages for a goal with no day, on demand: `-Pzoonk.shots=<folder>`. No goldens. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h900dp-xxhdpi")
class TodayRestScreenshots {
    @get:Rule
    val rule: ComposeContentTestRule = createComposeRule()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    fun paused() =
        render("today-paused-phone") {
            PausedPage(
                padding = PaddingValues(),
                buddy = BuddyLook(),
                failure = stringResource(R.string.plan_goal_limit_reached),
                other = { OutlinedButton(onClick = {}) { Text(stringResource(R.string.gate_start_goal)) } },
                practice = { TodayPracticeRows(null, null, null, completedLessons = true, navigate = {}) },
            ) { main -> Button(onClick = {}, modifier = main) { Text(stringResource(R.string.today_resume)) } }
        }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun pausedTablet() =
        render("today-paused-tablet") {
            PausedPage(
                padding = PaddingValues(),
                buddy = BuddyLook(),
                failure = null,
                other = { OutlinedButton(onClick = {}) { Text(stringResource(R.string.gate_start_goal)) } },
            ) { main -> Button(onClick = {}, modifier = main) { Text(stringResource(R.string.today_resume)) } }
        }

    @Test
    fun finished() =
        render("today-finished-phone") {
            TodayAtRest(
                padding = PaddingValues(),
                icon = R.drawable.ic_flag,
                sentence = stringResource(R.string.today_finished_goal, GOAL),
            ) { main -> Button(onClick = {}, modifier = main) { Text(stringResource(R.string.gate_start_goal)) } }
        }

    /** A plan ready but not seen yet: its reveal, in Today's frame. */
    @Test
    fun planReady() = planReadyReveal("today-plan-ready-phone")

    /** Today has no side pane for the reveal's readouts, so they stay under its title on a wide window too. */
    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun planReadyTablet() = planReadyReveal("today-plan-ready-tablet")

    private fun planReadyReveal(name: String) {
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        val plans = PlanStore(FakePlanApi().apply { shownPlan = learnPlanOf() }, cache)
        val store = OnboardingStore(FakeOnboardingApi().apply { revealDay = { revealTodayOf() } }, cache, session) { SignInResult.SignedIn }
        render(name) {
            val navigator = rememberAppNavigator()
            TodayPlanReveal(
                plans,
                store,
                rememberReveal(store, RevealDoors(), navigator),
                isGuest = false,
                navigator,
                learnGoalOf(),
                BuddyLook(),
                frame = todayRevealFrame(PaddingValues()),
            ) { SetupLeft(OnboardingLeft.Reveal, questions = 0, BuddyLook(), PaddingValues()) {} }
        }
    }

    @Test
    fun questionsLeft() =
        render("today-questions-left-phone") {
            SetupLeft(OnboardingLeft.Questions, questions = 1, BuddyLook(), PaddingValues()) {}
        }

    @Test
    fun building() =
        render("today-building-phone") {
            TodayPage(PaddingValues()) {
                TodayPageHeader(stringResource(R.string.today_title))
                TodayPlanWait(GOAL)
            }
        }

    @Test
    fun suggestedGoal() {
        val cache =
            AppCache(
                FakeSession(AuthenticatedSession("ana", "token-a", "local-a")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            )
        val store =
            TodayStore(
                FakeTodayApi(listOf(decodeFixture<Today>("today"))),
                cache,
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
                timeZone = { "UTC" },
            )
        val viewModel =
            TodayViewModel(
                StudyOpener(FakeStudyApi(), { _, _ -> error("Not used") }, cache, timeZone = { "UTC" }),
                store,
                PlanStore(FakePlanApi(), cache),
                unusedFocusTests(cache),
            )
        val suggestion = decodeFixture<SuggestedGoal>("suggested-goal", "title" to "Spanish for travel")
        render("today-suggested-goal-phone") { WelcomeBack(suggestion, viewModel, PaddingValues()) }
    }

    @Test
    fun practiceAnytime() =
        render("today-practice-anytime-phone") {
            Box(Modifier.padding(16.dp)) {
                TodayPracticeRows(null, null, null, completedLessons = true, savedLessons = true, navigate = {})
            }
        }

    @Test
    fun firstGoal() = render("today-first-goal-phone") { FirstGoal() }

    @Test
    fun firstGoalSending() = render("today-first-goal-sending-phone") { FirstGoal(words = "Learn to bake sourdough bread", sending = true) }

    @Test
    fun firstGoalAfterAnExplanation() =
        render("today-first-goal-explanation-error-phone") {
            FirstGoal(explanation = EXPLANATION, error = GoalError.CouldNotRead, words = "Learn to bake sourdough bread")
        }

    @Test
    fun firstGoalAsGuest() = render("today-first-goal-guest-phone") { FirstGoal(guest = true) }

    @Test
    fun firstGoalLimit() =
        render("today-first-goal-limit-phone") {
            FirstGoal(
                error = GoalError.Limit(GoalLimitReason.MonthlyGoals(Limit.Reached(LimitTier.Free, LimitPeriod.Rolling30Days))),
                words = "Learn chess",
            )
        }

    @Test
    fun firstGoalDark() = render("today-first-goal-dark-phone", dark = true) { FirstGoal(explanation = EXPLANATION) }

    @Test
    fun firstGoalLargeText() {
        RuntimeEnvironment.setFontScale(2f)
        render("today-first-goal-200-phone") { FirstGoal(explanation = EXPLANATION, guest = true) }
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun firstGoalTablet() = render("today-first-goal-tablet") { FirstGoal(explanation = EXPLANATION) }

    @Composable
    private fun FirstGoal(
        explanation: LearnerSummaryGoal? = null,
        guest: Boolean = false,
        sending: Boolean = false,
        error: GoalError? = null,
        words: String = "",
    ) = FirstGoalPage(
        padding = PaddingValues(),
        goal = rememberTextFieldState(words),
        explanation = explanation,
        titled = explanation != null,
        guest = guest,
        isSending = sending,
        error = error,
        onSend = {},
        navigate = {},
    )

    private fun render(
        name: String,
        dark: Boolean = false,
        content: @Composable () -> Unit,
    ) {
        rule.setContent { ZoonkTheme(darkTheme = dark) { Surface { content() } } }
        rule.waitForIdle()
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, rule.onRoot().captureRender().asAndroidBitmap())
    }

    private companion object {
        const val GOAL = "Biology"

        val EXPLANATION =
            LearnerSummaryGoal(
                audience = null,
                courseChapterId = null,
                courseId = null,
                courseLevel = null,
                dailyMinutes = 5,
                daysLeft = null,
                id = UUID.fromString("5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d01"),
                isActive = false,
                isSettingUp = false,
                kind = LearnerSummaryGoal.Kind.EXPLAIN,
                language = "en",
                languageFlag = null,
                readingScript = null,
                regionChoices = emptyList(),
                scriptChoices = emptyList(),
                contentCountry = null,
                countryDependent = false,
                examCountry = null,
                examplesCountry = null,
                languageCountry = null,
                suggested = emptyList(),
                status = LearnerSummaryGoal.Status.ACTIVE,
                targetDate = null,
                targetDateEstimated = false,
                targetLanguage = null,
                targetRegion = null,
                title = "How does inflation work?",
                displayName = "How does inflation work?",
            )
    }
}
