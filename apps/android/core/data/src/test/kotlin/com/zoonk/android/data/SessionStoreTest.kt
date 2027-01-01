package com.zoonk.android.data

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

@OptIn(ExperimentalCoroutinesApi::class)
class SessionStoreTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val api = FakeSessionApi().apply { accounts += mapOf("token-a" to ANA, "token-b" to BIA) }
    private val credentials = MemoryCredentials()
    private val changes = mutableListOf<Pair<String?, String?>>()
    private var credentialStateClears = 0

    private fun TestScope.store(): SessionStore {
        val main = CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))
        val drafts = DraftStore(folder.root, main, io = StandardTestDispatcher(testScheduler))
        return SessionStore(
            api,
            credentials,
            drafts,
            onChange = { previous, next -> changes += previous?.accountId to next?.accountId },
            clearCredentialState = { credentialStateClears++ },
        )
    }

    @Test
    fun restoreShowsTheAccountOnlyAfterTheApiAcceptsTheToken() =
        runTest {
            credentials.stored = StoredSession(AuthenticatedSession(ANA, "token-a", "local-a"))
            val sessions = store()
            assertEquals(SessionState.Restoring, sessions.state.value)
            sessions.restore()
            val signedIn = sessions.state.value as SessionState.SignedIn
            assertEquals(ANA, signedIn.session.accountId)
            assertEquals(listOf(null to ANA), changes)
        }

    @Test
    fun comingBackShowsAPhotoChangedElsewhereButNeverOverOneChangedHereMeanwhile() =
        runTest {
            val ana = AuthenticatedSession(ANA, "token-a", "local-a")
            credentials.stored = StoredSession(ana)
            val sessions = store().apply { restore() }

            fun photo() =
                (sessions.state.value as SessionState.SignedIn)
                    .account.user.image
            api.photo = "elsewhere"
            sessions.readAccountAgain()
            assertEquals("elsewhere", photo())

            api.gate = CompletableDeferred()
            val reading = async { sessions.readAccountAgain() }
            runCurrent()
            sessions.showPhoto(ana, "here")
            api.gate?.complete(Unit)
            reading.await()
            assertEquals("here", photo())
        }

    @Test
    fun aRefusedStoredTokenIsClearedAndAnUnreachableOneIsKept() =
        runTest {
            credentials.stored = StoredSession(AuthenticatedSession(ANA, "expired", "local-a"))
            store().apply { restore() }.also { assertEquals(SessionState.SignedOut(sessionEnded = true), it.state.value) }
            assertNull(credentials.stored)

            credentials.stored = StoredSession(AuthenticatedSession(ANA, "token-a", "local-a"))
            api.failure = ApiError.Network
            val offline = store().apply { restore() }
            assertEquals(SessionState.Unavailable, offline.state.value)
            assertEquals(StoredSession(AuthenticatedSession(ANA, "token-a", "local-a")), credentials.stored)

            api.failure = null
            assertEquals(SignInResult.Obsolete, offline.signIn(asGuest = true) { "token-b" })
            offline.retryRestore()
            assertEquals(ANA, (offline.state.value as SessionState.SignedIn).session.accountId)
            assertEquals("token-a", credentials.stored?.session?.bearerToken)
        }

    @Test
    fun aTokenIsStoredOnlyAfterTheApiAcceptsIt() =
        runTest {
            val sessions = store().apply { restore() }
            val refused = sessions.signIn { "not-a-session" }
            assertEquals(SignInResult.Failed(ApiError.Unauthorized), refused)
            assertNull(credentials.stored)

            assertEquals(SignInResult.SignedIn, sessions.signIn { "token-a" })
            assertEquals("token-a", credentials.stored?.session?.bearerToken)
            assertEquals(ANA, sessions.current?.accountId)
        }

    @Test
    fun aGuestRefusedWhileTheySignUpStillEndsUpSignedIn() =
        runTest {
            val sessions = store().apply { restore() }
            sessions.signIn(asGuest = true) { "token-a" }
            val guest = sessions.current!!
            val gate = CompletableDeferred<Unit>()
            api.gate = gate
            val signUp = async { sessions.signIn { "token-b" } }
            runCurrent()

            // The server has already moved the guest into the account, so a request still using the guest's token is refused.
            sessions.expire(guest)
            gate.complete(Unit)

            assertEquals(SignInResult.SignedIn, signUp.await())
            assertEquals(BIA, sessions.current?.accountId)
        }

    @Test
    fun aSignInOvertakenByAnotherIsRevokedAndChangesNothing() =
        runTest {
            val sessions = store().apply { restore() }
            val gate = CompletableDeferred<Unit>()
            api.gate = gate
            val slow = async { sessions.signIn { "token-a" } }
            runCurrent()
            api.gate = null
            assertEquals(SignInResult.SignedIn, sessions.signIn { "token-b" })
            gate.complete(Unit)
            assertEquals(SignInResult.Obsolete, slow.await())
            assertEquals(BIA, sessions.current?.accountId)
            assertEquals("token-b", credentials.stored?.session?.bearerToken)
            assertEquals(listOf("token-a"), api.revoked)
        }

    @Test
    fun expiringAnOlderSessionLeavesTheCurrentOneSignedIn() =
        runTest {
            val sessions = store().apply { restore() }
            sessions.signIn { "token-a" }
            val ana = sessions.current!!
            sessions.signIn { "token-b" }
            sessions.expire(ana)
            assertEquals(BIA, sessions.current?.accountId)

            sessions.expire(sessions.current!!)
            assertEquals(SessionState.SignedOut(sessionEnded = true), sessions.state.value)
            assertNull(credentials.stored)
        }

    @Test
    fun signOutKeepsTheSessionWhenTheServerCantBeReached() =
        runTest {
            val sessions = store().apply { restore() }
            sessions.signIn { "token-a" }
            api.failure = ApiError.Network
            assertEquals(SignOutResult.Failed(ApiError.Network), sessions.signOut())
            assertEquals(ANA, sessions.current?.accountId)
            assertEquals(0, credentialStateClears)

            api.failure = null
            assertEquals(SignOutResult.SignedOut, sessions.signOut())
            assertEquals(listOf("token-a"), api.revoked)
            assertNull(credentials.stored)
            assertEquals(1, credentialStateClears)
            assertEquals(ANA to null, changes.last())
        }

    @Test
    fun aRefusedTokenSignsOutEvenWhenTheServerCantEndIt() =
        runTest {
            val sessions = store().apply { restore() }
            sessions.signIn { "token-a" }
            api.failure = ApiError.Unauthorized
            assertEquals(SignOutResult.SignedOut, sessions.signOut())
            assertEquals(SessionState.SignedOut(), sessions.state.value)
            advanceUntilIdle()
        }
}
