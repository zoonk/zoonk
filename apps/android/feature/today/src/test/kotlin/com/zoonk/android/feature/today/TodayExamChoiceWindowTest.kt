package com.zoonk.android.feature.today

import android.content.pm.ActivityInfo
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.session.FakeGoalStopApi
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.session.StopSkipViewModel
import com.zoonk.android.feature.session.todayResponse
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.ExamChoice
import com.zoonk.api.models.ExamChoiceLeftOut
import com.zoonk.api.models.ExamChoiceOptionsInner
import com.zoonk.api.models.Today
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** The options a learner ticked on Today stay ticked as unfolding draws them beside the page, and folding back in their sheet. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class TodayExamChoiceWindowTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    private lateinit var scenario: ActivityScenario<ExamChoiceTestActivity>

    @Before
    fun open() {
        val application = RuntimeEnvironment.getApplication()
        shadowOf(application.packageManager).addOrUpdateActivity(
            ActivityInfo().apply {
                name = ExamChoiceTestActivity::class.java.name
                packageName = application.packageName
            },
        )
        val choice =
            ExamChoice(
                group = "Optional papers",
                leftOut =
                    ExamChoiceLeftOut(examPoints = null, examQuestions = null, name = "Optional papers", points = null, questions = null),
                options =
                    listOf("Law", "Economics", "Geography").map {
                        ExamChoiceOptionsInner(fixedPick = null, name = it, shortName = null)
                    },
                required = true,
                subjects = emptyList(),
                take = 2,
            )
        val today = todayResponse("mid-block").copy(notice = Today.Notice.EXAM_CHOICE, examChoice = choice)
        val main = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), main)
        val store = TodayStore(FakeTodayApi(listOf(today)), cache, main, timeZone = { "UTC" })
        ExamChoiceTest.app = AppContainer.preview(application)
        ExamChoiceTest.store = store
        ExamChoiceTest.read = today.toRead()
        ExamChoiceTest.viewModel = todayViewModel(cache, store)
        ExamChoiceTest.skips = StopSkipViewModel(GoalStopStore(FakeGoalStopApi(), cache, store) { "UTC" }, EventTracker {})
        scenario = ActivityScenario.launch(ExamChoiceTestActivity::class.java)
    }

    @After
    fun close() = scenario.close()

    @Test
    fun aTickedOptionStaysTickedAsTheWindowUnfoldsAndFolds() {
        rule.onNodeWithText(appString(R.string.today_exam_choice_choose)).performClick()
        rule.onNodeWithText("Law").performClick()
        rule.onNodeWithText("Law").assertIsOn()

        setWindowQualifiers("w1280dp-h900dp")
        scenario.recreate()
        rule.onNodeWithText("Law").assertIsOn()
        rule.onNodeWithText("Economics").performClick()

        setWindowQualifiers("w411dp-h891dp")
        scenario.recreate()
        rule.onNodeWithText("Law").assertIsOn()
        rule.onNodeWithText("Economics").assertIsOn()
    }
}

/** What outlives [ExamChoiceTestActivity]'s recreations, as the app's container and a navigation entry's view model do. */
object ExamChoiceTest {
    lateinit var app: AppContainer
    lateinit var store: TodayStore
    lateinit var read: TodayRead.Day
    lateinit var viewModel: TodayViewModel
    lateinit var skips: StopSkipViewModel
}

class ExamChoiceTestActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ZoonkTheme {
                TodayGoalPage(
                    ExamChoiceTest.read,
                    ExamChoiceTest.store.today,
                    false,
                    ExamChoiceTest.viewModel,
                    ExamChoiceTest.skips,
                    rememberAppNavigator(),
                    PaddingValues(),
                    buddy = BuddyLook(),
                    buddyName = "Zu",
                    snackbars = ExamChoiceTest.app.snackbars,
                    refreshIfChanged = { false },
                    refreshIfLessonsMoved = {},
                    openStep = {},
                )
            }
        }
    }
}
