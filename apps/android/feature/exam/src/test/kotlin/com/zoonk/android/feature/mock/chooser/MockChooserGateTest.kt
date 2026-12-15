package com.zoonk.android.feature.mock.chooser

import androidx.activity.ComponentActivity
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.input.InputMode
import androidx.compose.ui.input.InputModeManager
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.platform.LocalInputModeManager
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.isSelectable
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.test.requestFocus
import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavKey
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.WritingRuns
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.exam.GOAL
import com.zoonk.android.feature.exam.mockOptions
import com.zoonk.android.feature.mock.MockApi
import com.zoonk.android.feature.mock.MockStore
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.MockOptions
import com.zoonk.api.models.MockShape
import com.zoonk.api.models.MockWriting
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.util.UUID

/**
 * A free learner's Start turns into Subscribe; Enter does what the bar's button says. The gate reads the
 * options' access in [MockStore], which a server refusal writes and a successful read replaces.
 */
@RunWith(AndroidJUnit4::class)
@OptIn(ExperimentalTestApi::class)
class MockChooserGateTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private lateinit var inputMode: InputModeManager

    private val navigator =
        AppNavigator(
            stacks = AppTab.entries.associateWith { NavBackStack<NavKey>(it.root) },
            selected = mutableStateOf(AppTab.Today),
            tasks = NavBackStack(),
            openWebPage = {},
        )

    private val starts = FakeMockStartApi()
    private val session = FakeSession(AuthenticatedSession("ana", "token", "local"))
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val cache = AppCache(session, scope)

    /** What the server answers the next read of the options with; it throws when the read fails. */
    private var answer: () -> MockOptions = { LOCKED }
    private val store =
        MockStore(
            object : MockApi {
                override suspend fun options(
                    session: AuthenticatedSession,
                    goalId: UUID,
                ) = answer()

                override suspend fun writing(
                    session: AuthenticatedSession,
                    goalId: UUID,
                    planned: Boolean,
                ) = MockWriting(generationId = null, namespace = null, status = MockWriting.Status.NONE)

                override fun generations(
                    session: AuthenticatedSession?,
                    namespace: String?,
                ) = WritingRuns()
            },
            cache,
        )

    private fun show(pick: Int = 0) {
        val viewModel =
            MockChooserViewModel(GOAL, MockStarter(starts, cache, store), { store.paperWait(it, GOAL) }) { store.refused(GOAL) }
        rule.setContent {
            ZoonkTheme {
                inputMode = LocalInputModeManager.current
                val state by store.options[GOAL].collectShown()
                state.value?.let { PracticeChooser(it, viewModel, navigator, rememberLazyListState()) }
            }
        }
        rule.onNodeWithText(appString(R.string.mock_chooser_start)).assertIsNotEnabled()
        rule.onAllNodes(isSelectable())[pick].performClick()
    }

    private fun start() = rule.onNodeWithText(appString(R.string.mock_chooser_start)).performClick()

    private fun SemanticsNodeInteraction.pressEnter() {
        rule.runOnIdle { assertTrue(inputMode.requestInputMode(InputMode.Keyboard)) }
        requestFocus().assertIsFocused().performKeyInput { pressKey(Key.Enter) }
    }

    /** A read of the options after the server [answer]s, as a purchase or a pull to refresh starts one. */
    private fun readAgain(next: () -> MockOptions) {
        answer = next
        rule.runOnIdle { scope.launch { store.options[GOAL].refresh() } }
        rule.waitForIdle()
    }

    private fun assertGate() {
        rule.onNodeWithText(appString(R.string.subscription_subscribe)).assertExists()
        rule.onNodeWithText(appString(R.string.mock_chooser_start)).assertDoesNotExist()
    }

    private fun assertStart() {
        rule.onNodeWithText(appString(R.string.subscription_subscribe)).assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.mock_chooser_start)).assertIsEnabled()
    }

    @Test
    fun enterOnAnUnpickedRowChoosesItBeforeStarting() = chooseThenStart(Key.Enter)

    @Test
    fun numberPadEnterOnAnUnpickedRowChoosesItBeforeStarting() = chooseThenStart(Key.NumPadEnter)

    private fun chooseThenStart(key: Key) {
        answer = { TWO_DAYS }
        show(pick = 1)
        val rows = rule.onAllNodes(isSelectable())
        rule.runOnIdle { assertTrue(inputMode.requestInputMode(InputMode.Keyboard)) }
        rows[0].requestFocus().assertIsFocused()
        rows[1].assertIsSelected()
        rows[0].performKeyInput { keyDown(key) }
        rows[0].assertIsSelected()
        rows[0].performKeyInput {
            advanceEventTime(1000)
            keyUp(key)
        }
        assertStart()
        rule.runOnIdle { assertTrue(starts.started.isEmpty()) }
        rows[0].performKeyInput { pressKey(key) }
        rule.runOnIdle { assertEquals(listOf(OPEN.options.single().shape), starts.started) }
    }

    /** The bar's Start takes its own Enter, and the page doesn't start a second mock on top of it. */
    @Test
    fun enterOnTheFocusedStartStartsOnce() {
        answer = { TWO_DAYS }
        show(pick = 1)

        rule.onNodeWithText(appString(R.string.mock_chooser_start)).pressEnter()

        rule.runOnIdle {
            assertEquals(listOf(MockShape(area = null, day = 2, kind = MockShape.Kind.FULL)), starts.started)
        }
    }

    /** The options read open, then the subscription lapsed: the server's refusal is the gate. */
    @Test
    fun aStartTheServerRefusesShowsTheGate() {
        answer = { OPEN }
        starts.starts = listOf { throw refusal("PLUS_REQUIRED") }
        show()
        answer = { LOCKED }

        start()

        assertGate()
    }

    /** Offline after the refusal: the options can't be read again, and opening Subscribe and coming back changes nothing. */
    @Test
    fun aRefusalKeepsTheGateThroughAFailedReadAndALeftSubscription() {
        answer = { OPEN }
        starts.starts = listOf { throw refusal("PLUS_REQUIRED") }
        show()
        answer = { throw ApiException(ApiError.Network) }

        start()
        assertGate()
        rule.onNodeWithText(appString(R.string.subscription_subscribe)).performClick()
        rule.runOnIdle { navigator.back() }
        readAgain { throw ApiException(ApiError.Network) }

        assertGate()
        assertEquals(1, starts.started.size)
    }

    /** A purchase made elsewhere: the options read open again, the same answer as before the refusal, and Start is back. */
    @Test
    fun aSuccessfulOpenReadAfterARefusalLiftsTheGate() {
        answer = { OPEN }
        starts.starts = listOf { throw refusal("PLUS_REQUIRED") }
        show()
        answer = { throw ApiException(ApiError.Network) }
        start()
        assertGate()

        readAgain { OPEN }

        assertStart()
    }

    private companion object {
        val OPEN = mockOptions("")
        val TWO_DAYS = OPEN.copy(options = OPEN.options + OPEN.options.single().copy(day = 2, questions = 0, written = listOf("Law")))
        val LOCKED = mockOptions(""""access":"plusRequired"""")
    }
}
