package com.zoonk.android.feature.collection

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.value
import com.zoonk.api.ApiJson
import com.zoonk.api.models.Buddy
import com.zoonk.api.models.MilestoneList
import com.zoonk.api.models.MilestoneWinsPage
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class CollectionStoreTest {
    private val api = FakeCollectionApi()

    private fun TestScope.store(setGlasses: suspend (Buddy.Glasses) -> Boolean): CollectionStore {
        val main = CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        return CollectionStore(api, AppCache(session, main), session, setGlasses)
    }

    @Test
    fun aFailedPickWhileALaterOneIsOnItsWayKeepsTheLaterOneShown() =
        runTest {
            val first = CompletableDeferred<Boolean>()
            val second = CompletableDeferred<Boolean>()
            val answers = ArrayDeque(listOf(first, second))
            val store = store { answers.removeFirst().await() }
            store.collection.load()
            advanceUntilIdle()
            val reads = api.collectionReads

            val star = async { store.wear(Buddy.Glasses.STAR) }
            val aviator = async { store.wear(Buddy.Glasses.AVIATOR) }
            advanceUntilIdle()
            first.complete(false)
            advanceUntilIdle()

            assertEquals(
                MilestoneList.Worn.AVIATOR,
                store.collection.state.value.value
                    ?.worn,
            )
            assertEquals(reads, api.collectionReads)

            second.complete(true)
            assertFalse(star.await())
            assertTrue(aviator.await())
        }

    @Test
    fun theLastPickFailingReadsTheCollectionAgain() =
        runTest {
            val store = store { false }
            store.collection.load()
            advanceUntilIdle()
            val reads = api.collectionReads

            assertFalse(store.wear(Buddy.Glasses.STAR))
            advanceUntilIdle()

            assertEquals(reads + 1, api.collectionReads)
            assertEquals(
                MilestoneList.Worn.ROUND,
                store.collection.state.value.value
                    ?.worn,
            )
        }

    @Test
    fun earlierWinsJoinTheListUnlessItWasReadAgainMeanwhile() =
        runTest {
            val store = store { true }
            store.wins.load()
            advanceUntilIdle()

            assertTrue(store.showEarlierWins())
            assertEquals(
                listOf(NEWEST, OLDER),
                store.wins.state.value.value
                    ?.wins
                    ?.map { it.id.toString() },
            )
            assertEquals(
                null,
                store.wins.state.value.value
                    ?.nextCursor,
            )

            store.wins.refresh()
            advanceUntilIdle()
            val held = CompletableDeferred<Unit>()
            api.olderHeld = held
            val more = async { store.showEarlierWins() }
            advanceUntilIdle()
            store.wins.refresh()
            advanceUntilIdle()
            held.complete(Unit)

            assertTrue(more.await())
            assertEquals(
                listOf(NEWEST),
                store.wins.state.value.value
                    ?.wins
                    ?.map { it.id.toString() },
            )
        }

    @Test
    fun earlierWinsThatCantBeReadSaySo() =
        runTest {
            val store = store { true }
            store.wins.load()
            advanceUntilIdle()
            api.olderFailure = ApiException(ApiError.Network)

            assertFalse(store.showEarlierWins())
            assertEquals(
                listOf(NEWEST),
                store.wins.state.value.value
                    ?.wins
                    ?.map { it.id.toString() },
            )
        }

    private class FakeCollectionApi : CollectionApi {
        var collectionReads = 0
        var olderHeld: CompletableDeferred<Unit>? = null
        var olderFailure: ApiException? = null

        override suspend fun collection(session: AuthenticatedSession): MilestoneList {
            collectionReads++
            return ApiJson.decodeFromString(COLLECTION)
        }

        override suspend fun wins(
            session: AuthenticatedSession,
            cursor: String?,
        ): MilestoneWinsPage {
            if (cursor == null) return page(NEWEST, next = "older")
            olderHeld?.await()
            olderFailure?.let { throw it }
            return page(OLDER, next = null)
        }

        private fun page(
            id: String,
            next: String?,
        ): MilestoneWinsPage =
            ApiJson.decodeFromString(
                """{"nextCursor":${next?.let {
                    "\"$it\""
                } ?: "null"},"wins":[{"id":"$id","earnedAt":"2026-12-06T18:00:00Z","kind":"weeklyTrickster","title":null}]}""",
            )
    }

    private companion object {
        const val NEWEST = "01e3c2d3-4b5a-4c7d-8e9f-0a1b2c3d4e51"
        const val OLDER = "01e3c2d3-4b5a-4c7d-8e9f-0a1b2c3d4e52"
        const val COLLECTION =
            """{"ceremony":null,"next":null,"trophy":null,"worn":"round","glasses":[{"glasses":"round","owned":true},{"glasses":"star","owned":true},{"glasses":"aviator","owned":true}]}"""
    }
}
