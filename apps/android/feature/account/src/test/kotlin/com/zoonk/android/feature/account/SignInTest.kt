package com.zoonk.android.feature.account

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.snapshots.Snapshot
import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.BIA
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.FakePasskeys
import com.zoonk.android.data.FakeSessionApi
import com.zoonk.android.data.GUEST
import com.zoonk.android.data.LoginMethod
import com.zoonk.android.data.MemoryCredentials
import com.zoonk.android.data.PasskeyAnswer
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.SessionStore
import com.zoonk.android.data.SignInResult
import com.zoonk.android.data.account
import com.zoonk.api.models.DeletedPasskey
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

@OptIn(ExperimentalCoroutinesApi::class)
class SignInTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val sessionApi = FakeSessionApi().apply { accounts += mapOf("token-a" to ANA, "token-b" to BIA, "token-guest" to GUEST) }
    private val api = FakeAccountApi()
    private val passkeyApi = FakePasskeyApi()
    private val device = FakePasskeys()

    @After
    fun reset() = Dispatchers.resetMain()

    private fun TestScope.stores(): Pair<SessionStore, AccountStore> {
        val dispatcher = StandardTestDispatcher(testScheduler)
        Dispatchers.setMain(dispatcher)
        val main = CoroutineScope(SupervisorJob() + dispatcher)
        val drafts = DraftStore(folder.root, main, io = dispatcher)
        val sessions = SessionStore(sessionApi, MemoryCredentials(), drafts, onChange = { _, _ -> }, clearCredentialState = {})
        return sessions to AccountStore(api, sessions, AppCache(sessions, main))
    }

    private fun TestScope.signInScreen(
        account: AccountStore,
        sessions: SessionStore,
    ) = SignInViewModel(account, passkeys(sessions), sessions, SavedStateHandle())

    private fun TestScope.passkeys(sessions: SessionStore) =
        PasskeyStore(
            passkeyApi,
            device,
            sessions,
            AppCache(sessions, CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))),
        )

    @Test
    fun anEmailCodeSignsInOnceItsSixDigitsAreTyped() =
        runTest {
            val (sessions, account) = stores()
            sessions.restore()
            val signIn = signInScreen(account, sessions)

            signIn.code.observe()
            signIn.emailField.setTextAndPlaceCursorAtEnd("  Ana@Zoonk.test ")
            signIn.sendCode()
            advanceUntilIdle()
            assertEquals(listOf("ana@zoonk.test"), api.codesSent)
            assertEquals("ana@zoonk.test", signIn.codeSentTo)

            signIn.code.field.setTextAndPlaceCursorAtEnd("12345")
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()
            assertTrue(sessions.state.value is SessionState.SignedOut)

            signIn.code.field.setTextAndPlaceCursorAtEnd("123456")
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()
            val state = sessions.state.value as SessionState.SignedIn
            assertEquals(BIA, state.session.accountId)
            assertEquals(listOf<String?>(null), api.signInBearers)
        }

    @Test
    fun aGuestSigningInSendsItsBearerSoItsPlanMoves() =
        runTest {
            val (sessions, account) = stores()
            sessions.restore()
            assertEquals(SignInResult.SignedIn, account.startAsGuest())
            assertTrue((sessions.state.value as SessionState.SignedIn).isGuest)

            val signIn = signInScreen(account, sessions)
            signIn.startGoogle()
            signIn.finishGoogle(GoogleIdToken.Received("google-id-token"))
            advanceUntilIdle()

            assertEquals(listOf<String?>("token-guest"), api.signInBearers)
            val state = sessions.state.value as SessionState.SignedIn
            assertEquals(BIA, state.session.accountId)
            assertFalse(state.isGuest)
        }

    @Test
    fun aRejectedCodeIsntSentAgainUntilItChanges() =
        runTest {
            val (sessions, account) = stores()
            sessions.restore()
            val signIn = signInScreen(account, sessions)
            signIn.code.observe()
            signIn.emailField.setTextAndPlaceCursorAtEnd("ana@zoonk.test")
            signIn.sendCode()
            advanceUntilIdle()

            api.codeFailure = ApiException(ApiError.Unavailable, "EMAIL_SIGN_IN_CODE_INVALID")
            signIn.code.field.setTextAndPlaceCursorAtEnd("111111")
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()
            assertEquals(AccountFailure.WrongCode, signIn.code.failure)

            api.codeFailure = null
            signIn.code.submit()
            advanceUntilIdle()
            assertTrue(api.signInBearers.isEmpty())

            signIn.code.field.setTextAndPlaceCursorAtEnd("111111")
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()
            assertTrue(api.signInBearers.isEmpty())
            assertTrue(signIn.code.isRejected)
            assertEquals(AccountFailure.WrongCode, signIn.code.failure)

            signIn.code.sendAgain()
            advanceUntilIdle()
            Snapshot.sendApplyNotifications()
            runCurrent()
            signIn.code.field.setTextAndPlaceCursorAtEnd("111111")
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()
            assertEquals(listOf<String?>(null), api.signInBearers)
        }

    @Test
    fun editingARejectedCodeChecksItAgainWhenComplete() =
        runTest {
            val (sessions, account) = stores()
            sessions.restore()
            val signIn = signInScreen(account, sessions)
            signIn.code.observe()
            signIn.emailField.setTextAndPlaceCursorAtEnd("ana@zoonk.test")
            signIn.sendCode()
            advanceUntilIdle()

            api.codeFailure = ApiException(ApiError.Unavailable, "EMAIL_SIGN_IN_CODE_INVALID")
            signIn.code.field.setTextAndPlaceCursorAtEnd("111111")
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()
            assertEquals(AccountFailure.WrongCode, signIn.code.failure)

            api.codeFailure = null
            signIn.code.field.setTextAndPlaceCursorAtEnd("11111")
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()
            assertFalse(signIn.code.isRejected)
            assertNull(signIn.code.failure)
            assertTrue(api.signInBearers.isEmpty())

            signIn.code.field.setTextAndPlaceCursorAtEnd("111112")
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()
            assertEquals(listOf<String?>(null), api.signInBearers)
            assertTrue(sessions.state.value is SessionState.SignedIn)
        }

    @Test
    fun aNewRejectionReplacesTheResendConfirmation() =
        runTest {
            val (sessions, account) = stores()
            sessions.restore()
            val signIn = signInScreen(account, sessions)
            signIn.emailField.setTextAndPlaceCursorAtEnd("ana@zoonk.test")
            signIn.sendCode()
            advanceUntilIdle()
            signIn.code.sendAgain()
            advanceUntilIdle()
            assertEquals(ResendStatus.Sent, signIn.code.resend)

            api.codeFailure = ApiException(ApiError.Unavailable, "EMAIL_SIGN_IN_CODE_EXPIRED")
            signIn.code.field.setTextAndPlaceCursorAtEnd("123456")
            signIn.code.submit()
            advanceUntilIdle()

            assertNull(signIn.code.resend)
            assertTrue(signIn.code.needsNewCode)
            assertEquals(AccountFailure.CodeExpired, signIn.code.failure)
        }

    @Test
    fun aCodeRejectedAfterLeavingIsNotAnErrorOnTheNextVisit() =
        runTest {
            val (sessions, account) = stores()
            sessions.restore()
            val signIn = signInScreen(account, sessions)
            signIn.emailField.setTextAndPlaceCursorAtEnd("ana@zoonk.test")
            signIn.sendCode()
            advanceUntilIdle()
            signIn.code.observe()
            val reply = CompletableDeferred<Unit>().also { api.codeGate = it }
            api.codeFailure = ApiException(ApiError.Unavailable, "EMAIL_SIGN_IN_CODE_INVALID")
            signIn.code.field.setTextAndPlaceCursorAtEnd("111111")
            Snapshot.sendApplyNotifications()
            runCurrent()
            assertTrue(signIn.code.isChecking)

            signIn.code.visit.end()
            signIn.code.observe()
            reply.complete(Unit)
            advanceUntilIdle()

            assertNull(signIn.code.failure)
            assertFalse(signIn.code.isRejected)
            assertEquals("", signIn.code.typed)
        }

    @Test
    fun aGoogleAnswerArrivingAfterAnotherSignInChangesNothing() =
        runTest {
            val (sessions, account) = stores()
            sessions.restore()
            val signIn = signInScreen(account, sessions)

            signIn.startGoogle()
            account.startAsGuest()
            signIn.finishGoogle(GoogleIdToken.Received("google-id-token"))
            advanceUntilIdle()

            assertTrue(api.signInBearers.isEmpty())
            assertTrue((sessions.state.value as SessionState.SignedIn).isGuest)
            assertNull(signIn.work)
        }

    @Test
    fun aPasskeyIsAskedForOnceAndAnotherWayInTakesItsPlace() =
        runTest {
            val (sessions, account) = stores()
            sessions.restore()
            val signIn = signInScreen(account, sessions)

            signIn.offerPasskey()
            runCurrent()
            assertEquals(1, device.signed.size)
            assertNull(signIn.work)

            signIn.startGoogle()
            runCurrent()
            assertEquals(1, device.closed)
            assertEquals(SignInWork.Google, signIn.work)

            signIn.finishGoogle(GoogleIdToken.Canceled)
            signIn.offerPasskey()
            runCurrent()
            assertEquals(1, device.signed.size)
        }

    @Test
    fun aGuestsPasskeyMovesItsPlanAndOneDeletedFromItsAccountIsForgotten() =
        runTest {
            val (sessions, account) = stores()
            sessions.restore()
            account.startAsGuest()
            val signIn = signInScreen(account, sessions)
            device.signAnswer.complete(PasskeyAnswer.Signed("""{"id":"theirs"}"""))

            passkeyApi.signInFailure = ApiException(ApiError.Unauthorized, "PASSKEY_NOT_FOUND", 401)
            signIn.startPasskey()
            advanceUntilIdle()
            assertEquals(AccountFailure.PasskeyDeleted, signIn.failure)
            assertEquals(listOf(DeletedPasskey("theirs", "zoonk.test")), device.forgotten)
            assertTrue((sessions.state.value as SessionState.SignedIn).isGuest)

            passkeyApi.signInFailure = null
            signIn.startPasskey()
            advanceUntilIdle()
            assertEquals(listOf<String?>("token-guest", "token-guest"), passkeyApi.signInBearers)
            assertEquals(BIA, (sessions.state.value as SessionState.SignedIn).session.accountId)
            assertEquals(LoginMethod.Passkey, sessions.lastLogin())
        }

    @Test
    fun aPasskeyAnsweredAfterAnotherSignInChangesNothing() =
        runTest {
            val (sessions, account) = stores()
            sessions.restore()
            val signIn = signInScreen(account, sessions)

            signIn.startPasskey()
            runCurrent()
            account.startAsGuest()
            device.signAnswer.complete(PasskeyAnswer.Signed("signed"))
            advanceUntilIdle()

            assertTrue(passkeyApi.signInBearers.isEmpty())
            assertTrue((sessions.state.value as SessionState.SignedIn).isGuest)
            assertNull(signIn.work)
        }

    @Test
    fun aProfileSavedAfterTheLearnerLeftThePageSaysNothingOnReturn() =
        runTest {
            val (sessions, account) = stores()
            sessions.restore()
            account.signInWithEmailCode("bia@zoonk.test", "123456")
            val form = ProfileFormViewModel(account, (sessions.state.value as SessionState.SignedIn).account.user, SavedStateHandle())
            runCurrent()
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()

            form.nameField.setTextAndPlaceCursorAtEnd("Bia")
            Snapshot.sendApplyNotifications()
            runCurrent()
            form.save()
            form.visit.end()
            advanceUntilIdle()

            assertEquals(null, form.saved.value)
            assertEquals(listOf("Bia" to "ana_learner"), api.saved)
        }

    @Test
    fun aProfileThatFailsAfterTheLearnerLeftSaysNothingOnReturn() =
        runTest {
            val (sessions, account) = stores()
            sessions.restore()
            account.signInWithEmailCode("bia@zoonk.test", "123456")
            val form = ProfileFormViewModel(account, (sessions.state.value as SessionState.SignedIn).account.user, SavedStateHandle())
            runCurrent()
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()
            val held = CompletableDeferred<Unit>().also { api.saveGate = it }
            api.saveFailure = ApiException(ApiError.Network)

            form.nameField.setTextAndPlaceCursorAtEnd("Bia")
            Snapshot.sendApplyNotifications()
            runCurrent()
            form.save()
            runCurrent()
            form.visit.end()
            held.complete(Unit)
            advanceUntilIdle()

            assertNull(form.failure)
        }

    @Test
    fun setupSuggestsAUsernameChecksItAndSavesTheProfile() =
        runTest {
            val (sessions, account) = stores()
            sessions.restore()
            account.signInWithEmailCode("bia@zoonk.test", "123456")
            val user = (sessions.state.value as SessionState.SignedIn).account.user
            assertTrue(user.needsProfileSetup)

            val form = ProfileFormViewModel(account, user, SavedStateHandle())
            runCurrent()
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()
            assertEquals("ana_learner", form.username)
            assertEquals(UsernameStatus.Available, form.usernameStatus)

            api.takenUsernames = setOf("bia")
            form.usernameField.setTextAndPlaceCursorAtEnd("bia")
            Snapshot.sendApplyNotifications()
            runCurrent()
            assertEquals(UsernameStatus.Checking, form.usernameStatus)
            assertFalse(form.canSave)
            advanceTimeBy(301)
            assertEquals(UsernameStatus.Taken, form.usernameStatus)

            form.usernameField.setTextAndPlaceCursorAtEnd("bia_2")
            Snapshot.sendApplyNotifications()
            runCurrent()
            form.nameField.setTextAndPlaceCursorAtEnd("Bia")
            Snapshot.sendApplyNotifications()
            runCurrent()
            advanceUntilIdle()
            form.save()
            advanceUntilIdle()

            assertEquals(listOf("Bia" to "bia_2"), api.saved)
            assertFalse((sessions.state.value as SessionState.SignedIn).account.user.needsProfileSetup)
        }

    @Test
    fun aUsernameTakenWhileSavingIsShownAsTaken() =
        runTest {
            val (sessions, account) = stores()
            sessions.restore()
            account.signInWithEmailCode("bia@zoonk.test", "123456")
            val user = (sessions.state.value as SessionState.SignedIn).account.user
            val form = ProfileFormViewModel(account, user, SavedStateHandle())
            runCurrent()
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()

            api.saveFailure = ApiException(ApiError.Unavailable, "CONFLICT")
            form.save()
            advanceUntilIdle()

            assertEquals(AccountFailure.UsernameTaken, form.failure)
            assertEquals(UsernameStatus.Taken, form.usernameStatus)
            assertTrue((sessions.state.value as SessionState.SignedIn).account.user.needsProfileSetup)
        }

    @Test
    fun aChangedNameFitsIn150CodePointsAsTheServerCountsThem() {
        assertFalse(isNameChangeTooLong(" ${"a".repeat(150)} ", savedName = "Learner"))
        assertFalse(isNameChangeTooLong("𠀀".repeat(150), savedName = "Learner"))
        assertTrue(isNameChangeTooLong("a".repeat(151), savedName = "Learner"))
        assertFalse(isNameChangeTooLong(" ${"a".repeat(200)} ", savedName = " ${"a".repeat(200)} "))
    }

    @Test
    fun aNameSavedBeforeTheLimitStaysOutOfASaveThatOnlyChangesTheUsername() =
        runTest {
            val (sessions, account) = stores()
            sessions.restore()
            account.signInWithEmailCode("bia@zoonk.test", "123456")
            val longName = " ${"a".repeat(151)} "
            val user = (sessions.state.value as SessionState.SignedIn).account.user.copy(name = longName)
            val form = ProfileFormViewModel(account, user, SavedStateHandle())
            runCurrent()
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()

            form.nameField.setTextAndPlaceCursorAtEnd("${longName}b")
            Snapshot.sendApplyNotifications()
            runCurrent()
            assertTrue(form.isNameTooLong)
            assertFalse(form.canSave)

            form.nameField.setTextAndPlaceCursorAtEnd(longName)
            Snapshot.sendApplyNotifications()
            runCurrent()
            form.usernameField.setTextAndPlaceCursorAtEnd("bia_2")
            Snapshot.sendApplyNotifications()
            runCurrent()
            advanceUntilIdle()
            assertFalse(form.isNameTooLong)
            form.save()
            advanceUntilIdle()

            assertEquals(listOf(null to "bia_2"), api.saved)
        }
}
