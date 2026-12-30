package com.zoonk.android.data

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.setMain
import java.io.File

/** Sessions with [session] signed in, and the cache over them, on this test's clock, which becomes the main thread's. */
@OptIn(ExperimentalCoroutinesApi::class)
suspend fun TestScope.signedInSessions(
    session: AuthenticatedSession,
    drafts: File,
): Pair<SessionStore, AppCache> {
    val dispatcher = StandardTestDispatcher(testScheduler)
    Dispatchers.setMain(dispatcher)
    val main = CoroutineScope(SupervisorJob() + dispatcher)
    val sessions =
        SessionStore(
            FakeSessionApi().apply { accounts += session.bearerToken to session.accountId },
            MemoryCredentials(StoredSession(session)),
            DraftStore(drafts, main, io = dispatcher),
            onChange = { _, _ -> },
            clearCredentialState = {},
        )
    sessions.restore()
    advanceUntilIdle()
    return sessions to AppCache(sessions, main)
}
