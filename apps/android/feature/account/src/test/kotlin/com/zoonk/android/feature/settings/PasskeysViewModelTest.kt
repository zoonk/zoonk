package com.zoonk.android.feature.settings

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakePasskeys
import com.zoonk.android.data.PasskeyAnswer
import com.zoonk.android.data.SessionStore
import com.zoonk.android.data.signedInSessions
import com.zoonk.android.feature.account.AccountFailure
import com.zoonk.android.feature.account.AccountStore
import com.zoonk.android.feature.account.FakeAccountApi
import com.zoonk.android.feature.account.FakePasskeyApi
import com.zoonk.android.feature.account.PasskeyChange
import com.zoonk.android.feature.account.PasskeyResult
import com.zoonk.android.feature.account.PasskeyStore
import com.zoonk.api.models.DeletedPasskey
import com.zoonk.api.models.Passkey
import com.zoonk.api.models.PasskeyConfirmation
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
@OptIn(ExperimentalCoroutinesApi::class)
class PasskeysViewModelTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val account = FakeAccountApi()
    private val api =
        FakePasskeyApi().apply {
            passkeys += Passkey(createdAt = null, id = LOST, name = "iPhone")
            confirmation = PasskeyConfirmation(emailCodeWorks = true, requestJson = "one of theirs")
        }
    private val device = FakePasskeys()
    private val ana = AuthenticatedSession(ANA, "token-a", "local-a")

    @After
    fun reset() = Dispatchers.resetMain()

    private suspend fun TestScope.signedIn(): Pair<SessionStore, PasskeysViewModel> {
        val (sessions, cache) = signedInSessions(ana, folder.root)
        return sessions to
            PasskeysViewModel(
                PasskeyStore(api, device, sessions, cache),
                AccountStore(account, sessions, cache),
                ana,
                "ana@zoonk.test",
                SavedStateHandle(),
            )
    }

    @Test
    fun someoneWhoLostTheirPasskeyDeletesItWithAnEmailedCode() =
        runTest {
            val (_, page) = signedIn()
            device.signAnswer.complete(PasskeyAnswer.Canceled)

            page.askToDelete(LOST)
            page.delete()
            advanceUntilIdle()
            assertEquals(PasskeyChange.Delete(LOST), page.open.unconfirmed)
            assertNull(page.open.deleting)
            assertTrue(account.confirmationCodesSent.isEmpty())

            page.emailCode()
            advanceUntilIdle()
            assertEquals(listOf("ana@zoonk.test"), account.confirmationCodesSent)
            assertEquals(PasskeyChange.Delete(LOST), page.open.coding)

            page.code.field.setTextAndPlaceCursorAtEnd("111111")
            page.code.submit()
            advanceUntilIdle()
            assertEquals(AccountFailure.WrongCode, page.code.failure)
            assertEquals(1, api.passkeys.size)

            page.code.field.setTextAndPlaceCursorAtEnd(api.code)
            page.code.submit()
            advanceUntilIdle()
            assertTrue(api.passkeys.isEmpty())
            assertEquals(listOf(DeletedPasskey("credential of $LOST", "zoonk.test")), device.forgotten)
            assertEquals(OpenPasskeys(), page.open)
        }

    @Test
    fun aCodeThatProvesItsThemGoesStraightOnToTheNewPasskey() =
        runTest {
            val (_, page) = signedIn()
            api.confirmation = PasskeyConfirmation(emailCodeWorks = true, requestJson = null)

            page.add()
            advanceUntilIdle()
            assertEquals(PasskeyChange.Add, page.open.coding)

            page.code.field.setTextAndPlaceCursorAtEnd(api.code)
            page.code.submit()
            advanceUntilIdle()
            assertEquals(listOf("new passkey options"), device.created)
            assertNull(page.open.coding)

            device.createAnswer.complete(PasskeyAnswer.Signed("made"))
            advanceUntilIdle()
            assertEquals(listOf("iPhone", "Android"), api.passkeys.map { it.name })
        }

    @Test
    fun aPasskeyMadeAfterItsSessionEndedIsntSaved() =
        runTest {
            val (sessions, page) = signedIn()
            api.confirmation = null
            page.add()
            advanceUntilIdle()

            sessions.signOut()
            device.createAnswer.complete(PasskeyAnswer.Signed("made"))
            advanceUntilIdle()

            assertEquals(1, api.passkeys.size)
            assertNull(page.failed.value)
        }

    @Test
    fun leavingThePageClosesItsPromptAndSaysNothingOnReturn() =
        runTest {
            val (_, page) = signedIn()
            api.confirmation = PasskeyConfirmation(emailCodeWorks = false, requestJson = "one of theirs")
            page.add()
            runCurrent()

            page.visit.end()
            advanceUntilIdle()
            assertEquals(1, device.closed)
            assertNull(page.running)
            assertNull(page.failed.value)

            device.signAnswer.complete(PasskeyAnswer.Canceled)
            page.add()
            advanceUntilIdle()
            assertEquals(PasskeyResult.NotConfirmed, page.failed.value)
        }

    private companion object {
        const val LOST = "lost"
    }
}
