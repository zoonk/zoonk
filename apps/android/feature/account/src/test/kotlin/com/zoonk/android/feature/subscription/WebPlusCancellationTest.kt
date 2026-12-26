package com.zoonk.android.feature.subscription

import androidx.activity.ComponentActivity
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.collectShown
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.MeSubscription
import com.zoonk.api.models.StripeSubscriptionCancellation
import com.zoonk.api.models.StripeSubscriptionCancellation.State
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.util.UUID
import kotlin.time.Instant

@RunWith(AndroidJUnit4::class)
class WebPlusCancellationTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var response: suspend () -> StripeSubscriptionCancellation? = { web(State.RENEWING) }
    private var subscription by mutableStateOf<MeSubscription?>(plan())
    private val website =
        AppCache(FakeSession(AuthenticatedSession(ANA, "token-a", "local-a")), scope).resource(Audience.SignedIn) {
            response()
        }

    @After
    fun close() = scope.cancel()

    private fun show() {
        rule.setContent {
            ZoonkTheme {
                Surface {
                    val state by website.collectShown()
                    AccountPlans(
                        subscription,
                        state,
                        rememberAppNavigator(),
                        onRetryWebsite = { scope.launch { website.refresh() } },
                        offer = { Text("Free offer") },
                    )
                }
            }
        }
    }

    @Test
    fun failedWebsiteRenewalBesidePlayOpensWebsiteManagement() {
        subscription = plan("google")
        response = { web(State.UNPAID) }
        show()
        rule.onNodeWithText(appString(R.string.subscription_through_google)).assertExists()
        rule.onNodeWithText(RENEWAL_FAILED).performClick()
        val intent =
            org.robolectric.Shadows
                .shadowOf(rule.activity)
                .nextStartedActivity
        assertEquals("https://www.zoonk.com/en/subscription", intent.dataString)
    }

    private companion object {
        val ENDS: Instant = Instant.parse("2026-12-01T12:00:00Z")

        fun web(state: State) = StripeSubscriptionCancellation(if (state == State.UNPAID) null else ENDS, state)

        fun plan(provider: String = "stripe") =
            MeSubscription(
                cancelAt = null,
                cancelAtPeriodEnd = false,
                id = UUID.fromString("0b6f8f62-58a5-4e0e-8f0e-2f7d0ad0c0d4"),
                periodEnd = ENDS,
                periodStart = null,
                plan = "plus",
                provider = provider,
                status = "active",
            )
    }
}

internal val RENEWAL_FAILED get() = appString(R.string.subscription_renewal_failed)
