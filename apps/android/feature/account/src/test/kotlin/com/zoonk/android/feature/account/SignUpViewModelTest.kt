package com.zoonk.android.feature.account

import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.BIA
import com.zoonk.android.data.FakePasskeys
import com.zoonk.android.data.signedInSessions
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
@OptIn(ExperimentalCoroutinesApi::class)
class SignUpViewModelTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val passkeyApi = FakePasskeyApi()
    private val device = FakePasskeys()
    private val bia = AuthenticatedSession(BIA, "token-b", "local-b")

    @After
    fun reset() = Dispatchers.resetMain()

    private suspend fun TestScope.signedUp(): PasskeyStore {
        val (sessions, cache) = signedInSessions(bia, folder.root)
        return PasskeyStore(passkeyApi, device, sessions, cache)
    }

    @Test
    fun onlyANewAccountIsOfferedAPasskeyAndTheOfferSurvivesAReclaimedProcess() =
        runTest {
            val passkeys = signedUp()

            val existing = SignUpViewModel(passkeys, SavedStateHandle())
            existing.finishNaming(bia)
            assertEquals(SignUpViewModel.Step.Over, existing.step)

            val handle = SavedStateHandle()
            val signUp = SignUpViewModel(passkeys, handle)
            val answer = CompletableDeferred<Unit>().also { passkeyApi.startGate = it }
            signUp.askForName(bia)
            signUp.finishNaming(bia)
            runCurrent()
            assertTrue(signUp.isNaming(bia))
            answer.complete(Unit)
            advanceUntilIdle()
            assertEquals(SignUpViewModel.Step.Offer, signUp.step)

            val restored = SignUpViewModel(passkeys, SavedStateHandle.createHandle(handle.savedStateProvider().saveState(), null))
            restored.finishNaming(bia)
            assertEquals(SignUpViewModel.Step.Offer, restored.step)
        }

    @Test
    fun anOfferThatCantBeMadeOrTakesTooLongNeverKeepsANewAccountWaiting() =
        runTest {
            val passkeys = signedUp()
            passkeyApi.startGate = CompletableDeferred()

            val slow = SignUpViewModel(passkeys, SavedStateHandle())
            slow.askForName(bia)
            slow.finishNaming(bia)
            advanceTimeBy(5_001)
            assertEquals(SignUpViewModel.Step.Over, slow.step)

            device.canCreate = false
            val unlocked = SignUpViewModel(passkeys, SavedStateHandle())
            unlocked.askForName(bia)
            unlocked.finishNaming(bia)
            runCurrent()
            assertEquals(SignUpViewModel.Step.Over, unlocked.step)
        }
}
