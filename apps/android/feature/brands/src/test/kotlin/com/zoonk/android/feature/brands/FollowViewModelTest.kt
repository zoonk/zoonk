package com.zoonk.android.feature.brands

import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MainDispatcherRule
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import java.lang.reflect.Proxy
import java.util.UUID

@OptIn(ExperimentalCoroutinesApi::class)
class FollowViewModelTest {
    private val dispatcher = StandardTestDispatcher()

    @get:Rule
    val mainDispatcher = MainDispatcherRule(dispatcher)

    @Test
    fun anAgreementThisBuildCannotGiveSaysTheFollowDidNotSaveInsteadOfAskingAgain() =
        runTest(dispatcher) {
            val halden = FollowTarget(UUID.fromString("00000000-0000-4000-8000-0000000000b1"), FollowTarget.Kind.Brand)
            val cache = AppCache(FakeSession(AuthenticatedSession(ANA, "token", "local")), CoroutineScope(SupervisorJob() + dispatcher))
            val follows = FollowViewModel(halden, BrandsStore(alwaysAsks(), cache), SavedStateHandle())

            follows.press(Follow())
            advanceUntilIdle()
            assertEquals(true, follows.asksAgreement)
            assertEquals(null, follows.failed.value)

            follows.agree()
            advanceUntilIdle()
            assertEquals(false, follows.asksAgreement)
            assertEquals(Unit, follows.failed.value)
        }
}

/** Only follows, and never takes the agreement. */
private fun alwaysAsks() =
    Proxy.newProxyInstance(BrandsApi::class.java.classLoader, arrayOf(BrandsApi::class.java)) { _, method, _ ->
        if (method.name == "follow") FollowAnswer.AgreementNeeded else error("Not asked for here")
    } as BrandsApi
