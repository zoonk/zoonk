package com.zoonk.android.feature.stages

import android.content.pm.ActivityInfo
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
import androidx.compose.ui.test.performScrollTo
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.shell.GoalSwitch
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.account
import com.zoonk.android.feature.certificates.CertificateStore
import com.zoonk.android.feature.certificates.CertificatesApi
import com.zoonk.android.feature.certificates.ownedCertificate
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.registerTestActivity
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.GoalNumber
import com.zoonk.api.models.GoalStages
import com.zoonk.api.models.OwnedCertificate
import com.zoonk.api.models.PlanCertificates
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import java.io.IOException
import java.util.UUID
import kotlin.time.Instant

/**
 * "Get your certificate" opens the certificate though the window changes width, both ways, while the claim is out,
 * and opens nothing once the learner left the Plan before it landed.
 */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class PlanCertificateClaimWindowTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    private lateinit var scenario: ActivityScenario<PlanClaimTestActivity>
    private lateinit var claims: HeldClaims

    @After
    fun close() = scenario.close()

    @Test
    fun aClaimOutWhileTheWindowWidensAndNarrowsOpensItsCertificateOnce() {
        val held = launchWithAHeldClaim()

        rule.onNodeWithText(appString(R.string.certificates_get)).performScrollTo().performClick()
        setWindowQualifiers("w1280dp-h900dp")
        scenario.recreate()
        setWindowQualifiers("w411dp-h891dp")
        scenario.recreate()
        held.complete(Unit)
        rule.waitForIdle()

        assertEquals(AppRoute.Certificate(CODE), PlanClaimTest.navigator.currentRoute)
    }

    @Test
    fun aClaimThatLandsAfterTheLearnerLeftThePlanOpensNothingOnTheirReturn() {
        val held = launchWithAHeldClaim(shownAt = null)

        rule.onNodeWithText(appString(R.string.certificates_get)).performScrollTo().performClick()
        PlanClaimTest.visible = false
        rule.waitForIdle()
        held.complete(Unit)
        rule.waitForIdle()
        PlanClaimTest.visible = true
        rule.waitForIdle()

        assertEquals(AppRoute.Learn, PlanClaimTest.navigator.currentRoute)
        assertEquals(emptyList<String>(), claims.acknowledged)
    }

    @Test
    fun aCertificateNotYetShownOpensWithoutBeingAcknowledged() {
        val held = launchWithAHeldClaim(shownAt = null)

        rule.onNodeWithText(appString(R.string.certificates_get)).performScrollTo().performClick()
        held.complete(Unit)
        rule.waitForIdle()

        assertEquals(AppRoute.ClaimedCertificates(listOf(CODE)), PlanClaimTest.navigator.currentRoute)
        assertEquals(emptyList<String>(), claims.acknowledged)
    }

    @Test
    fun aClaimThatFailsWhileTheWindowWidensAndNarrowsSaysSoOnce() {
        val held = launchWithAHeldClaim()

        rule.onNodeWithText(appString(R.string.certificates_get)).performScrollTo().performClick()
        setWindowQualifiers("w1280dp-h900dp")
        scenario.recreate()
        setWindowQualifiers("w411dp-h891dp")
        scenario.recreate()
        held.completeExceptionally(IOException("offline"))
        rule.waitForIdle()

        assertEquals(true, claimModel().failed)
    }

    @Test
    fun aClaimThatFailsAfterTheLearnerLeftThePlanSaysNothingOnTheirReturn() {
        val held = launchWithAHeldClaim()

        rule.onNodeWithText(appString(R.string.certificates_get)).performScrollTo().performClick()
        PlanClaimTest.visible = false
        rule.waitForIdle()
        held.completeExceptionally(IOException("offline"))
        rule.waitForIdle()
        PlanClaimTest.visible = true
        rule.waitForIdle()

        assertEquals(false, claimModel().failed)
    }

    private fun claimModel(): CertificateClaimModel {
        lateinit var claim: CertificateClaimModel
        scenario.onActivity {
            claim = ViewModelProvider(it)["certificate-claim-${PlanClaimTest.page.goal.id}", CertificateClaimModel::class.java]
        }
        return claim
    }

    /** The Plan with a certificate to claim, its claim held until the returned call completes. */
    private fun launchWithAHeldClaim(shownAt: Instant? = Instant.parse("2026-11-03T12:00:00Z")): CompletableDeferred<Unit> {
        registerTestActivity<PlanClaimTestActivity> {
            flags = ActivityInfo.FLAG_HARDWARE_ACCELERATED
            theme = R.style.Theme_Zoonk
        }
        val application = RuntimeEnvironment.getApplication()
        val held = CompletableDeferred<Unit>()
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        val summary = learnerSummary(kind = "exam", title = "ENEM")
        val page = PlanPageState(summary.goals.first(), plan(), summary)
        PlanClaimTest.visible = true
        claims = HeldClaims(held, ownedCertificate(CODE, title = "ENEM", locked = true, shownAt = shownAt))
        PlanClaimTest.app = AppContainer.preview(application, account = account(ANA), certificatesApi = claims)
        PlanClaimTest.app.plans.stages[page.goal.id].replace(
            GoalStages(page.goal.id, GoalNumber(1, 1, 1.0, null), emptyList(), emptyList()),
        )
        PlanClaimTest.page = page
        PlanClaimTest.viewModel =
            PlanViewModel(
                PlanStore(FakePlanApi(), cache),
                page.goal.id,
                PlanNavigationModel(GoalSwitch { true }),
            )
        PlanClaimTest.farTopics = FarTopicViewModel(PlanStore(FakePlanApi(), cache), page.goal.id)
        PlanClaimTest.claims = CertificateStore(claims, cache)
        PlanClaimTest.app.plans.end[page.goal.id].replace(
            GoalEnd(
                certificates =
                    ApiJson.decodeFromString<PlanCertificates>(
                        """{"earned":[],"unclaimed":[{"audience":null,"courseLevel":null}]}""",
                    ),
            ),
        )
        scenario = ActivityScenario.launch(PlanClaimTestActivity::class.java)
        return held
    }

    private class HeldClaims(
        private val held: CompletableDeferred<Unit>,
        private val certificate: OwnedCertificate,
    ) : CertificatesApi {
        val acknowledged = mutableListOf<String>()

        override suspend fun list(session: AuthenticatedSession) = listOf(certificate)

        override suspend fun markShown(
            session: AuthenticatedSession,
            code: String,
        ) {
            acknowledged += code
        }

        override suspend fun claim(
            session: AuthenticatedSession,
            goalId: UUID,
        ): List<OwnedCertificate> {
            held.await()
            return listOf(certificate)
        }
    }
}

private const val CODE = "K7QF2M9XHD4P"

/** What outlives [PlanClaimTestActivity]'s recreations, as the app's container and a navigation entry's view models do. */
object PlanClaimTest {
    /** False while the learner is away from the Plan, its entry and view models kept, as another tab keeps them. */
    var visible by mutableStateOf(true)
    lateinit var app: AppContainer
    lateinit var page: PlanPageState
    lateinit var viewModel: PlanViewModel
    lateinit var farTopics: FarTopicViewModel
    lateinit var claims: CertificateStore
    lateinit var navigator: AppNavigator
}

class PlanClaimTestActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val page = PlanClaimTest.page
        // The claim's view model, as PlanPage keys it, over a store whose claim the test holds.
        ViewModelProvider(
            this,
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T =
                    CertificateClaimModel(PlanClaimTest.claims, page.goal.id) as T
            },
        )["certificate-claim-${page.goal.id}", CertificateClaimModel::class.java]
        setContent {
            ZoonkTheme {
                PlanClaimTest.navigator = rememberAppNavigator()
                if (PlanClaimTest.visible) {
                    PlanPage(
                        page,
                        PlanClaimTest.app,
                        PlanClaimTest.navigator,
                        PlanClaimTest.viewModel,
                        PlanClaimTest.farTopics,
                        focus = null,
                    )
                }
            }
        }
    }
}
