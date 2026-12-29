package com.zoonk.android.feature.skilltest

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.Written
import com.zoonk.android.feature.people.FakeOwnPageApi
import com.zoonk.android.feature.people.OwnPageStore
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.registerTestActivity
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.SkillTest
import com.zoonk.api.models.SkillTestAnswer
import com.zoonk.api.models.SkillTestOptions
import com.zoonk.api.models.SkillTestResult
import com.zoonk.api.models.SkillTestStart
import com.zoonk.api.models.SkillTestTarget
import com.zoonk.api.models.SkillTestTargetLanguageLevel
import com.zoonk.api.models.SkillTestText
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import java.util.UUID
import kotlin.time.Instant

/** "Show on my page" opens the page, or says it didn't save, though the window changed width both ways meanwhile; after leaving it does neither. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class SkillTestShowWindowTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    private val page = FakeOwnPageApi()
    private lateinit var scenario: ActivityScenario<SkillTestShowActivity>

    @After
    fun close() = scenario.close()

    @Test
    fun thePageOpensThoughTheWindowWidensAndNarrowsMeanwhile() {
        show()
        fold()
        page.answer()
        rule.waitForIdle()
        assertTrue(SkillTestShow.navigator.currentRoute is AppRoute.Person)
    }

    @Test
    fun aFailureIsSaidThoughTheWindowWidensAndNarrowsMeanwhile() {
        show()
        fold()
        page.refuse(ApiException(ApiError.Network))
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.skilltest_not_saved)).assertExists()
    }

    @Test
    fun oneThatSavesOnceTheyLeftOpensNothing() {
        show()
        SkillTestShow.visible = false
        rule.waitForIdle()
        page.answer()
        rule.waitForIdle()
        SkillTestShow.visible = true
        rule.waitForIdle()
        assertEquals(AppRoute.Today, SkillTestShow.navigator.currentRoute)
    }

    private fun fold() {
        setWindowQualifiers("w1280dp-h900dp")
        scenario.recreate()
        setWindowQualifiers("w411dp-h891dp")
        scenario.recreate()
    }

    private fun show() {
        registerTestActivity<SkillTestShowActivity>()
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        SkillTestShow.visible = true
        SkillTestShow.app = AppContainer.preview(RuntimeEnvironment.getApplication())
        SkillTestShow.cache = AppCache(FakeSession(AuthenticatedSession("ana", "token", "local")), scope)
        SkillTestShow.page = OwnPageStore(page, SkillTestShow.cache)
        scenario = ActivityScenario.launch(SkillTestShowActivity::class.java)
        rule.onNodeWithText(appString(R.string.skilltest_show)).performClick()
        rule.waitForIdle()
        assertEquals(1, page.changes.size)
    }
}

/** What outlives [SkillTestShowActivity]'s recreations, as the app's container does. */
object SkillTestShow {
    /** False while something is open over the result, its view model kept. */
    var visible by mutableStateOf(true)
    lateinit var app: AppContainer
    lateinit var cache: AppCache
    lateinit var page: OwnPageStore
    lateinit var navigator: AppNavigator
}

class SkillTestShowActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ZoonkTheme {
                val navigator = rememberAppNavigator()
                SkillTestShow.navigator = navigator
                val test =
                    viewModel {
                        SkillTestViewModel(
                            PASSED.id,
                            SkillTestStore(PassedApi, SkillTestShow.cache),
                            SkillTestShow.page,
                            draft = null,
                            SavedStateHandle(),
                        )
                    }
                val sitting = test.sitting
                val result = sitting?.result
                if (SkillTestShow.visible && result != null) SkillTestEnd(sitting, result, test, SkillTestShow.app, navigator)
            }
        }
    }
}

private val PASSED =
    Instant.parse("2026-12-28T12:00:00Z").let { now ->
        SkillTest(
            answered = 2,
            conversation = null,
            dueAt = now,
            id = UUID.randomUUID(),
            now = now,
            profileSkillId = null,
            result =
                SkillTestResult(
                    goalId = null,
                    passed = true,
                    retryAt = null,
                    score = null,
                    skillId = UUID.randomUUID(),
                    skills = emptyList(),
                    testedAt = now,
                    topics = emptyList(),
                ),
            secondsLeft = null,
            stage = SkillTest.Stage.FINISHED,
            target =
                SkillTestTarget.SkillTestTargetLanguageLevelValue(
                    SkillTestTargetLanguageLevel(
                        SkillTestTargetLanguageLevel.Kind.LANGUAGE_LEVEL,
                        SkillTestTargetLanguageLevel.Level.B1,
                        "es",
                    ),
                ),
            title = null,
            total = 2,
            writing = null,
            next = null,
        )
    }

private object PassedApi : SkillTestApi {
    override suspend fun options(
        session: AuthenticatedSession,
        query: SkillTestQuery,
    ): SkillTestOptions = error("Not asked for here")

    override suspend fun start(
        session: AuthenticatedSession,
        input: SkillTestStart,
    ): Written<SkillTest> = error("Not asked for here")

    override suspend fun sitting(
        session: AuthenticatedSession,
        id: UUID,
    ) = PASSED

    override suspend fun answer(
        session: AuthenticatedSession,
        id: UUID,
        input: SkillTestAnswer,
    ) = PASSED

    override suspend fun text(
        session: AuthenticatedSession,
        id: UUID,
        input: SkillTestText,
    ) = PASSED

    override suspend fun talk(
        session: AuthenticatedSession,
        id: UUID,
    ) = PASSED

    override suspend fun resume(
        session: AuthenticatedSession,
        id: UUID,
    ) = PASSED

    override suspend fun finish(
        session: AuthenticatedSession,
        id: UUID,
    ) = PASSED
}
