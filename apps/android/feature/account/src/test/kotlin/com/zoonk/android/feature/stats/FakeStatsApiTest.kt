package com.zoonk.android.feature.stats

import com.zoonk.android.data.AuthenticatedSession
import kotlinx.coroutines.test.runTest
import org.junit.Test

/** The Stats renders run only on demand, so their fake answers are decoded against the contract here on every check. */
class FakeStatsApiTest {
    private val session = AuthenticatedSession("account", "token", "local")

    @Test
    fun everyAnswerDecodes() =
        runTest {
            listOf(true, false).forEach { studied ->
                val api = FakeStatsApi(studied)
                api.progress(session)
                api.energy(session)
                api.activity(session)
                api.score(session)
                api.patterns(session)
            }
        }
}
