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
import com.zoonk.api.models.ExamMoment
import com.zoonk.api.models.Today
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.After
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** What a learner ticked in Today's notice stays ticked as unfolding draws it beside the page, and folding back in its sheet. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class TodayTicksWindowTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    private lateinit var scenario: ActivityScenario<TicksTestActivity>

    @After
    fun close() = scenario.close()

    @Test
    fun tickedExamOptionsStayTickedAsTheWindowUnfoldsAndFolds() {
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
        open(todayResponse("mid-block").copy(notice = Today.Notice.EXAM_CHOICE, examChoice = choice))
        rule.onNodeWithText(appString(R.string.today_exam_choice_choose)).performClick()
        staysTicked("Law", "Economics")
    }

    @Test
    fun theExamDayChecklistStaysTickedAsTheWindowUnfoldsAndFolds() {
        val moment =
            ExamMoment(
                checklist = listOf(ExamMoment.Checklist.DOCUMENTS, ExamMoment.Checklist.BLACK_PEN),
                day = null,
                examName = "ENEM",
                mocksTaken = 3,
                resultReported = false,
                sessionsDone = 20,
                stage = ExamMoment.Stage.EXAM_DAY,
                timeZone = "America/Sao_Paulo",
                tools = emptyList(),
            )
        open(todayResponse("mid-block").copy(notice = Today.Notice.EXAM, exam = moment))
        rule.onNodeWithText(appString(R.string.exam_see_exam)).performClick()
        staysTicked(appString(R.string.exam_checklist_documents), appString(R.string.exam_checklist_black_pen))
    }

    /** [first] is ticked in the sheet and [second] beside the page. */
    private fun staysTicked(
        first: String,
        second: String,
    ) {
        rule.onNodeWithText(first).performClick()

        setWindowQualifiers("w1280dp-h900dp")
        scenario.recreate()
        rule.onNodeWithText(first).assertIsOn()
        rule.onNodeWithText(second).performClick()

        setWindowQualifiers("w411dp-h891dp")
        scenario.recreate()
        rule.onNodeWithText(first).assertIsOn()
        rule.onNodeWithText(second).assertIsOn()
    }

    private fun open(today: Today) {
        val application = RuntimeEnvironment.getApplication()
        shadowOf(application.packageManager).addOrUpdateActivity(
            ActivityInfo().apply {
                name = TicksTestActivity::class.java.name
                packageName = application.packageName
            },
        )
        val main = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), main)
        val store = TodayStore(FakeTodayApi(listOf(today)), cache, main, timeZone = { "UTC" })
        TicksTest.app = AppContainer.preview(application)
        TicksTest.store = store
        TicksTest.read = today.toRead()
        TicksTest.viewModel = todayViewModel(cache, store)
        TicksTest.skips = StopSkipViewModel(GoalStopStore(FakeGoalStopApi(), cache, store) { "UTC" }, EventTracker {})
        scenario = ActivityScenario.launch(TicksTestActivity::class.java)
    }
}

/** What outlives [TicksTestActivity]'s recreations, as the app's container and a navigation entry's view model do. */
object TicksTest {
    lateinit var app: AppContainer
    lateinit var store: TodayStore
    lateinit var read: TodayRead.Day
    lateinit var viewModel: TodayViewModel
    lateinit var skips: StopSkipViewModel
}

class TicksTestActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ZoonkTheme {
                TodayGoalPage(
                    TicksTest.read,
                    TicksTest.store.today,
                    false,
                    TicksTest.viewModel,
                    TicksTest.skips,
                    rememberAppNavigator(),
                    PaddingValues(),
                    buddy = BuddyLook(),
                    buddyName = "Zu",
                    snackbars = TicksTest.app.snackbars,
                    refreshIfChanged = { false },
                    refreshIfLessonsMoved = {},
                    openStep = {},
                )
            }
        }
    }
}
