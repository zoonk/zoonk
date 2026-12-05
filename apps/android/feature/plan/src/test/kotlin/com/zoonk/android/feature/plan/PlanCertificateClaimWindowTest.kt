package com.zoonk.android.feature.plan

import android.content.pm.ActivityInfo
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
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
import com.zoonk.android.feature.certificates.ClaimedCertificatesScreen
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.CertificateImageUrls
import com.zoonk.api.models.Goal
import com.zoonk.api.models.OwnedCertificate
import com.zoonk.api.models.PlanCertificates
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.datetime.LocalDate
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.io.IOException
import java.net.URI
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

        assertEquals(AppRoute.Today, PlanClaimTest.navigator.currentRoute)
        assertEquals(emptyList<String>(), claims.acknowledged)
    }

    @Test
    @Config(qualifiers = "w390dp-h850dp-xxhdpi")
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    fun aClaimIsAcknowledgedOnlyAfterTheDestinationShowsIt() {
        val held = launchWithAHeldClaim(shownAt = null)
        rule.onNodeWithText(appString(R.string.certificates_get)).performScrollTo().performClick()
        held.complete(Unit)
        rule.waitForIdle()

        assertEquals(AppRoute.ClaimedCertificates(listOf(CODE)), PlanClaimTest.navigator.currentRoute)
        assertEquals(emptyList<String>(), claims.acknowledged)
        PlanClaimTest.app.scope.launch { PlanClaimTest.app.sessions.restore() }
        rule.waitUntil { PlanClaimTest.app.sessions.current != null }
        rule.runOnIdle { PlanClaimTest.showDestination = true }
        rule.waitForIdle()
        assertEquals(emptyList<String>(), claims.acknowledged)

        rule.runOnIdle {
            PlanClaimTest.app.certificates.certificates
                .replace(listOf(claims.certificate))
        }
        rule.onNodeWithText(appString(R.string.certificates_gate_title)).assertIsDisplayed()
        assertEquals(listOf(CODE), claims.acknowledged)
        System.getProperty("zoonk.shots").orEmpty().takeIf { it.isNotEmpty() }?.let { folder ->
            val bitmap = rule.onRoot().captureRender().asAndroidBitmap()
            writeRender(File(folder, "claimed-certificate-phone.png").apply { parentFile?.mkdirs() }, bitmap)
        }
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
    private fun launchWithAHeldClaim(shownAt: Instant? = shown().shownAt): CompletableDeferred<Unit> {
        val application = RuntimeEnvironment.getApplication()
        shadowOf(application.packageManager).addOrUpdateActivity(
            ActivityInfo().apply {
                name = PlanClaimTestActivity::class.java.name
                packageName = application.packageName
                flags = ActivityInfo.FLAG_HARDWARE_ACCELERATED
                theme = R.style.Theme_Zoonk
            },
        )
        val held = CompletableDeferred<Unit>()
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        val summary = learnerSummary(kind = "exam", title = "ENEM")
        val page = PlanPageState(summary.goals.first(), plan(), summary)
        PlanClaimTest.visible = true
        PlanClaimTest.showDestination = false
        claims = HeldClaims(held, shown().copy(shownAt = shownAt, locked = true))
        PlanClaimTest.app = AppContainer.preview(application, account = account(ANA), certificatesApi = claims)
        PlanClaimTest.page = page
        PlanClaimTest.viewModel =
            PlanViewModel(
                PlanStore(FakePlanApi(), cache),
                page.goal.id,
                PlanClaimTest.app.writingWaits,
                PlanNavigationModel(GoalSwitch { true }),
            )
        PlanClaimTest.farTopics = FarTopicViewModel(PlanStore(FakePlanApi(), cache), page.goal.id)
        PlanClaimTest.claims = CertificateStore(claims, cache)
        PlanClaimTest.app.plans.end[page.goal.id].replace(
            GoalEnd(
                next = null,
                certificates = ApiJson.decodeFromString<PlanCertificates>("""{"earned":[],"unclaimed":[{"courseLevel":null}]}"""),
            ),
        )
        scenario = ActivityScenario.launch(PlanClaimTestActivity::class.java)
        return held
    }

    private class HeldClaims(
        private val held: CompletableDeferred<Unit>,
        val certificate: OwnedCertificate,
    ) : CertificatesApi {
        val acknowledged = mutableListOf<String>()
        private val destinationRead = CompletableDeferred<Unit>()

        override suspend fun list(session: AuthenticatedSession): List<OwnedCertificate> {
            destinationRead.await()
            return listOf(certificate)
        }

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

        override suspend fun goals(session: AuthenticatedSession) = emptyList<Goal>()
    }
}

/** A certificate already shown, so the claim opens it rather than celebrating it. */
private fun shown(): OwnedCertificate {
    val picture = "https://www.zoonk.com/en/c/$CODE/image"
    return OwnedCertificate(
        canDo = emptyList(),
        category = null,
        code = CODE,
        completedOn = LocalDate(2026, 11, 3),
        courseId = null,
        courseLevel = null,
        kind = OwnedCertificate.Kind.COURSE,
        language = "en",
        lessonsStudied = 12,
        lessonsTestedOut = 0,
        level = null,
        minutes = 240,
        recipientName = "Ana Souza",
        targetLanguage = null,
        title = "ENEM",
        topics = emptyList(),
        locked = false,
        shownAt = Instant.parse("2026-11-03T12:00:00Z"),
        imageUrls =
            CertificateImageUrls(
                link = URI("$picture/link.png"),
                post = URI("$picture/post.png"),
                print = URI("$picture/print.png"),
                screen = URI("$picture/screen.png"),
            ),
        linkedInUrl = URI("https://www.linkedin.com/profile/add"),
        url = URI("https://www.zoonk.com/c/$CODE"),
    )
}

private const val CODE = "K7QF2M9XHD4P"

/** What outlives [PlanClaimTestActivity]'s recreations, as the app's container and a navigation entry's view models do. */
object PlanClaimTest {
    /** False while the learner is away from the Plan, its entry and view models kept, as another tab keeps them. */
    var visible by mutableStateOf(true)
    var showDestination by mutableStateOf(false)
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
                val route = PlanClaimTest.navigator.currentRoute
                if (PlanClaimTest.showDestination && route is AppRoute.ClaimedCertificates) {
                    ClaimedCertificatesScreen(route, PlanClaimTest.app, PlanClaimTest.navigator)
                } else if (PlanClaimTest.visible) {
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
