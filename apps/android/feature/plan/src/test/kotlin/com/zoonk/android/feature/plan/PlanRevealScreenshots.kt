package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.material3.Surface
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.learnGoalOf
import com.zoonk.android.feature.onboarding.learnPlanOf
import com.zoonk.android.feature.onboarding.setup.RevealDoors
import com.zoonk.android.feature.onboarding.setup.TabPlanReveal
import com.zoonk.android.feature.onboarding.setup.rememberReveal
import com.zoonk.android.feature.session.FakeGoalStopApi
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.today.FakeTodayApi
import com.zoonk.android.feature.today.TodayStore
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** A ready plan nobody started yet, on the Plan. Written only with `-Pzoonk.shots=<folder>`. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class PlanRevealScreenshots {
    @get:Rule
    val rule = createComposeRule()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = render("plan-reveal-phone")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tablet() = render("plan-reveal-tablet")

    private fun render(name: String) {
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val cache = AppCache(session, scope)
        val plans = PlanStore(FakePlanApi().apply { shownPlan = learnPlanOf() }, cache)
        val store = OnboardingStore(FakeOnboardingApi(), cache, session) { SignInResult.SignedIn }
        val today = TodayStore(FakeTodayApi(emptyList()), cache, scope, timeZone = { "UTC" })
        val stops = GoalStopStore(FakeGoalStopApi(), cache, today) { "UTC" }
        rule.setContent {
            ZoonkTheme {
                Surface {
                    val navigator = rememberAppNavigator()
                    TabPlanReveal(
                        plans,
                        stops,
                        rememberReveal(store, RevealDoors(stops = stops), navigator),
                        navigator,
                        learnGoalOf(),
                        BuddyLook(),
                        frame = planRevealFrame(PaddingValues()) { PlanTitle() },
                        fallback = {},
                        titled = true,
                    )
                }
            }
        }
        rule.waitForIdle()
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, rule.onRoot().captureRender().asAndroidBitmap())
    }
}
