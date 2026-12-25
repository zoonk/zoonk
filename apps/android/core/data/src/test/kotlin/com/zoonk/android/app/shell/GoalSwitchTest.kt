package com.zoonk.android.app.shell

import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.FakeSessionApi
import com.zoonk.android.data.LearningProfileApi
import com.zoonk.android.data.LearningProfileStore
import com.zoonk.android.data.MemoryCredentials
import com.zoonk.android.data.SessionCredentials
import com.zoonk.android.data.SessionStore
import com.zoonk.android.data.StoredSession
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LearningProfile
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.util.UUID

@OptIn(ExperimentalCoroutinesApi::class)
class GoalSwitchTest {
    @get:Rule
    val folder = TemporaryFolder()

    @Test
    fun aColdTapMustSwitchAfterStoredCredentialsFinishLoading() =
        runTest {
            val stored = MemoryCredentials(StoredSession(AuthenticatedSession(ANA, "token-a", "local-a")))
            val loaded = CompletableDeferred<Unit>()
            val credentials =
                object : SessionCredentials by stored {
                    override suspend fun read(): StoredSession? {
                        loaded.await()
                        return stored.read()
                    }
                }
            val main = CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))
            val sessions =
                SessionStore(
                    FakeSessionApi().apply { accounts["token-a"] = ANA },
                    credentials,
                    DraftStore(folder.root, main, io = StandardTestDispatcher(testScheduler)),
                    onChange = { _, _ -> },
                    clearCredentialState = {},
                )
            val changes = mutableListOf<JsonObject>()
            val profile: LearningProfile =
                ApiJson.decodeFromString(
                    """{"activeGoalId":null,"availableGlasses":["round"],"homeCountry":null,"homeCountryName":null,"leftHanded":false,"suggested":[],"buddy":{"glasses":"round","kind":"zu","name":null,"picked":false},"dailyLimitMinutes":45,"dailyTimes":[5,10,15],"shareUsageData":null,"soundsEnabled":true}""",
                )
            val api =
                object : LearningProfileApi {
                    override suspend fun profile(session: AuthenticatedSession) = profile

                    override suspend fun update(
                        session: AuthenticatedSession,
                        change: JsonObject,
                    ): LearningProfile {
                        changes += change
                        return profile
                    }
                }
            val learning = LearningProfileStore(api, AppCache(sessions, backgroundScope))
            val switching = GoalSwitch(ready = sessions::restore, makeActive = learning::setActiveGoal)
            val restoring = async { sessions.restore() }
            runCurrent()
            val tappedGoal = UUID.fromString("5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d11")

            // MainActivity.openReminder immediately dispatches this while AppContainer.restore is pending.
            val tap = async { switching.select(tappedGoal, emptyList()) { false } }
            runCurrent()
            loaded.complete(Unit)
            restoring.await()
            tap.await()
            advanceUntilIdle()

            assertEquals("Notification goal was dropped during credential restoration", 1, changes.size)
        }
}
