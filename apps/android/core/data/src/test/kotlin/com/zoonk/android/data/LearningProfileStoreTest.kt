package com.zoonk.android.data

import com.zoonk.api.ApiJson
import com.zoonk.api.models.Buddy
import com.zoonk.api.models.LearningProfile
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

private const val PROFILE =
    """{"activeGoalId":null,"availableGlasses":["round"],"homeCountry":null,"homeCountryName":null,"leftHanded":false,"suggested":[],"buddy":{"glasses":"round","kind":"zu","name":null,"picked":false},"shareUsageData":null,"soundsEnabled":true}"""

private class FakeLearningProfileApi : LearningProfileApi {
    val changes = mutableListOf<JsonObject>()
    var failure: ApiException? = null
    var current: LearningProfile = ApiJson.decodeFromString(PROFILE)
    var reads: CompletableDeferred<Unit>? = null
    val writes = ArrayDeque<CompletableDeferred<Unit>>()

    override suspend fun profile(session: AuthenticatedSession): LearningProfile {
        failure?.let { throw it }
        val read = current
        reads?.await()
        return read
    }

    override suspend fun update(
        session: AuthenticatedSession,
        change: JsonObject,
    ): LearningProfile {
        writes.removeFirstOrNull()?.await()
        failure?.let { throw it }
        changes += change
        return current
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class LearningProfileStoreTest {
    private val api = FakeLearningProfileApi()
    private val sessions = FakeSession(AuthenticatedSession(ANA, "token-a", "local-a"))

    private suspend fun TestScope.loaded(): LearningProfileStore {
        val store = LearningProfileStore(api, AppCache(sessions, this))
        store.profile.load()
        return store
    }

    @Test
    fun leavingDuringTwoSavesKeepsTheFirstConfirmationAndRollsBackTheSecondOffline() =
        runTest {
            val store = loaded()
            val sounds = CompletableDeferred<Unit>().also(api.writes::add)
            val sharing = CompletableDeferred<Unit>().also(api.writes::add)
            val first = launch { store.setSoundsEnabled(false) }
            val second = launch { store.setShareUsageData(true) }
            runCurrent()
            first.cancel()
            second.cancel()
            api.current = api.current.copy(soundsEnabled = false)
            sounds.complete(Unit)
            runCurrent()
            assertEquals(api.current.copy(shareUsageData = true), store.profile.state.value.value)

            api.failure = ApiException(ApiError.Network)
            sharing.complete(Unit)
            runCurrent()
            store.profile.load()
            assertEquals(api.current, store.profile.state.value.value)
            assertEquals("""{"soundsEnabled":false}""", api.changes.single().toString())
        }

    @Test
    fun aQueuedChangeCannotBeSentAsTheNextLearner() =
        runTest {
            val store = loaded()
            val sounds = CompletableDeferred<Unit>().also(api.writes::add)
            launch { store.setSoundsEnabled(false) }
            val sharing = async { store.setShareUsageData(true) }
            runCurrent()
            sessions.session = AuthenticatedSession("bia", "token-b", "local-b")
            store.profile.load()
            sounds.complete(Unit)
            assertFalse(sharing.await())
            assertEquals("""{"soundsEnabled":false}""", api.changes.single().toString())
            assertEquals(api.current, store.profile.state.value.value)
        }

    @Test
    fun aLaterSavedChangeSurvivesAnEarlierOneFailing() =
        runTest {
            val store = loaded()
            api.failure = ApiException(ApiError.Unavailable, "INTERNAL_ERROR", 500)
            val sounds = async { store.setSoundsEnabled(false) }
            runCurrent()
            api.failure = null
            api.current = api.current.copy(shareUsageData = false)
            val sharing = async { store.setShareUsageData(false) }
            assertFalse(sounds.await())
            assertTrue(sharing.await())
            store.profile.load()
            advanceUntilIdle()
            assertEquals(
                false,
                store.profile.state.value.value!!
                    .shareUsageData,
            )
            assertTrue(
                store.profile.state.value.value!!
                    .soundsEnabled,
            )
        }

    @Test
    fun earnedGlassesAreSentAloneAndKeepAConcurrentRename() =
        runTest {
            val store = loaded()
            val old = api.current.buddy
            api.current = api.current.copy(buddy = old.copy(name = "Fern", kind = Buddy.Kind.BEEP, glasses = Buddy.Glasses.STAR))

            assertTrue(store.setBuddyGlasses(Buddy.Glasses.STAR))

            assertEquals("""{"buddyGlasses":"star"}""", api.changes.single().toString())
            assertEquals(
                api.current.buddy,
                store.profile.state.value.value
                    ?.buddy,
            )
        }

    @Test
    fun anUnrecognizedBuddyCannotBeOverwrittenByRenamingIt() =
        runTest {
            api.current = ApiJson.decodeFromString(PROFILE.replace("\"zu\"", "\"futureBuddy\""))
            val store = loaded()
            val buddy = api.current.buddy

            assertFalse(store.setBuddy(buddy.kind, buddy.glasses, "Octo"))

            assertTrue(api.changes.isEmpty())
            assertEquals(
                buddy,
                store.profile.state.value.value
                    ?.buddy,
            )
        }

    @Test
    fun usageDataSharingShowsAtOnceAndIsSentAlone() =
        runTest {
            val store = loaded()
            api.current = api.current.copy(shareUsageData = false)

            val saved = async { store.setShareUsageData(false) }
            runCurrent()
            assertEquals(
                false,
                store.profile.state.value.value!!
                    .shareUsageData,
            )

            assertTrue(saved.await())
            assertEquals("""{"shareUsageData":false}""", api.changes.single().toString())
        }

    @Test
    fun anOlderReadCantUndoAChangeShownAtOnce() =
        runTest {
            val store = loaded()
            api.reads = CompletableDeferred()
            val write = CompletableDeferred<Unit>().also(api.writes::add)
            val read = async { store.profile.refresh() }
            runCurrent()

            api.current = api.current.copy(shareUsageData = false)
            val saved = async { store.setShareUsageData(false) }
            runCurrent()
            api.reads?.complete(Unit)
            read.await()

            assertEquals(
                false,
                store.profile.state.value.value!!
                    .shareUsageData,
            )
            write.complete(Unit)
            assertTrue(saved.await())
        }

    @Test
    fun anEarlierWriteSavedCantUndoALaterChangeStillOnItsWay() =
        runTest {
            val store = loaded()
            api.current = api.current.copy(shareUsageData = true)
            store.profile.refresh()
            backgroundScope.launch { store.profile.shown.collect {} }
            runCurrent()
            val sounds = CompletableDeferred<Unit>().also(api.writes::add)
            val sharing = CompletableDeferred<Unit>().also(api.writes::add)
            val soundsSaved = async { store.setSoundsEnabled(false) }
            runCurrent()
            val sharingSaved = async { store.setShareUsageData(false) }
            runCurrent()

            sounds.complete(Unit)
            soundsSaved.await()
            runCurrent()

            assertEquals(
                false,
                store.profile.state.value.value!!
                    .shareUsageData,
            )
            api.current = api.current.copy(shareUsageData = false, soundsEnabled = false)
            sharing.complete(Unit)
            assertTrue(sharingSaved.await())
        }

    @Test
    fun anEarlierWriteRefusedCantUndoALaterChangeStillOnItsWay() =
        runTest {
            val store = loaded()
            api.current = api.current.copy(shareUsageData = true)
            store.profile.refresh()
            backgroundScope.launch { store.profile.shown.collect {} }
            runCurrent()
            val sounds = CompletableDeferred<Unit>().also(api.writes::add)
            val sharing = CompletableDeferred<Unit>().also(api.writes::add)
            val soundsSaved = async { store.setSoundsEnabled(false) }
            runCurrent()
            val sharingSaved = async { store.setShareUsageData(false) }
            runCurrent()

            api.failure = ApiException(ApiError.Unavailable, "INTERNAL_ERROR", 500)
            sounds.complete(Unit)
            assertFalse(soundsSaved.await())
            runCurrent()

            assertEquals(
                false,
                store.profile.state.value.value!!
                    .shareUsageData,
            )
            assertTrue(
                store.profile.state.value.value!!
                    .soundsEnabled,
            )
            api.failure = null
            api.current = api.current.copy(shareUsageData = false)
            sharing.complete(Unit)
            assertTrue(sharingSaved.await())
        }

    @Test
    fun theLiveApiSendsTheChangeAsIs() =
        runTest {
            MockWebServer().use { server ->
                server.startOnLoopback()
                server.enqueue(
                    MockResponse
                        .Builder()
                        .code(200)
                        .addHeader("Content-Type", "application/json")
                        .body("""{"profile":$PROFILE}""")
                        .build(),
                )
                val api = LiveLearningProfileApi(ApiClients(server.url("/v1/"), apiHttpClient()))

                api.update(
                    AuthenticatedSession(ANA, "token-a", "local-a"),
                    kotlinx.serialization.json.buildJsonObject {
                        put("activeGoalId", kotlinx.serialization.json.JsonNull)
                    },
                )

                val sent = server.takeRequest()
                assertEquals("PATCH", sent.method)
                assertEquals("""{"activeGoalId":null}""", sent.body!!.utf8())
            }
        }
}
