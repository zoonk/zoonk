package com.zoonk.android.feature.completedlessons

import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.value
import com.zoonk.api.ApiJson
import com.zoonk.api.models.CompletedLessonList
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
import org.junit.Assert.assertNull
import org.junit.Test
import java.util.UUID

@OptIn(ExperimentalCoroutinesApi::class)
class CompletedLessonsStoreTest {
    private val dispatcher = StandardTestDispatcher()
    private val query = CompletedLessonsQuery(UUID.fromString("00000000-0000-4000-8000-0000000000a1"))
    private val pages = mutableMapOf<String?, suspend () -> CompletedLessonList>()
    private val limits = mutableListOf<Long>()

    private fun page(
        lessons: List<Pair<Int, String>>,
        nextCursor: String?,
    ): CompletedLessonList =
        ApiJson.decodeFromString(
            CompletedLessonList.serializer(),
            """{"data":[${lessons.joinToString(",") { (id, day) ->
                val suffix = id.toString().padStart(12, '0')
                """{"available":true,"chapterTitle":"Cells","finishedOn":"$day","group":null,"lessonId":"00000000-0000-4000-8000-$suffix","saved":false,"title":"Lesson $id"}"""
            }}],"filter":null,"pagination":{"hasMore":${nextCursor != null},"nextCursor":${nextCursor?.let { "\"$it\"" } ?: "null"}}}""",
        )

    private fun TestScope.store(): CompletedLessonsStore {
        val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))
        val api =
            CompletedLessonsApi { _, _, cursor, limit ->
                limits += limit
                pages.getValue(cursor)()
            }
        return CompletedLessonsStore(api, AppCache(session, CoroutineScope(SupervisorJob() + dispatcher)), session)
    }

    private fun CompletedLessonsStore.shown() =
        lessons[query]
            .state.value.value
            ?.`data`
            ?.map {
                it.lessonId
                    .toString()
                    .takeLast(1)
                    .toInt() to it.finishedOn.toString()
            }

    @Test
    fun aLessonTheNextPageRepeatsShowsOnce() =
        runTest(dispatcher) {
            // A lesson finished on another device after the first page loaded moved to the top, so the second page repeats lesson 1.
            pages[null] = { page(listOf(3 to "2026-11-02", 1 to "2026-11-01"), nextCursor = "c1") }
            pages["c1"] = { page(listOf(1 to "2026-11-01", 2 to "2026-10-30"), nextCursor = null) }
            val store = store()
            store.lessons[query].refresh()

            store.more(query)

            assertEquals(listOf(3 to "2026-11-02", 1 to "2026-11-01", 2 to "2026-10-30"), store.shown())
            assertNull(
                store.lessons[query]
                    .state.value.value
                    ?.pagination
                    ?.nextCursor,
            )
        }

    @Test
    fun aPageThatLandsAfterARefreshDoesntJoinTheNewList() =
        runTest(dispatcher) {
            pages[null] = { page(listOf(1 to "2026-11-01"), nextCursor = "c1") }
            val next = CompletableDeferred<CompletedLessonList>()
            pages["c1"] = { next.await() }
            val store = store()
            store.lessons[query].refresh()

            val more = async { store.more(query) }
            advanceUntilIdle()
            pages[null] = { page(listOf(4 to "2026-11-02"), nextCursor = null) }
            store.lessons[query].refresh()
            next.complete(page(listOf(2 to "2026-10-30"), nextCursor = null))
            more.await()

            assertEquals(listOf(4 to "2026-11-02"), store.shown())
        }

    @Test
    fun aPageAskedForWhileTheListIsReadAgainJoinsItFromWhereItEndsNow() =
        runTest(dispatcher) {
            pages[null] = { page(listOf(1 to "2026-11-01"), nextCursor = "c1") }
            val next = CompletableDeferred<CompletedLessonList>()
            pages["c1"] = { next.await() }
            val store = store()
            store.lessons[query].refresh()

            val more = async { store.more(query) }
            advanceUntilIdle()
            // A save the server took reads the list again while its next page is on its way.
            store.lessons[query].refresh()
            next.complete(page(listOf(2 to "2026-10-30"), nextCursor = null))
            more.await()

            assertEquals(listOf(1 to "2026-11-01", 2 to "2026-10-30"), store.shown())
        }

    @Test
    fun aListReadAgainKeepsEveryLessonItShows() =
        runTest(dispatcher) {
            val first = (10..59).map { it to "2026-11-01" }
            val all = first + (60 to "2026-10-30")
            pages[null] = { page(first, nextCursor = "c1") }
            pages["c1"] = { page(listOf(60 to "2026-10-30"), nextCursor = null) }
            val store = store()
            store.lessons[query].refresh()
            store.more(query)
            pages[null] = { page(all, nextCursor = null) }

            store.lessons[query].refresh()

            assertEquals(listOf(50L, 50L, 51L), limits)
            assertEquals(
                51,
                store.lessons[query]
                    .state.value.value
                    ?.`data`
                    ?.size,
            )
        }

    @Test
    fun aGroupRefreshKeepsTheWholeListUntilItsLastPageLands() =
        runTest(dispatcher) {
            val math = query.copy(group = "math")
            val biology = query.copy(group = "biology")
            val rows = (0..1000).map { it to "2026-11-01" }
            val old = page(rows, nextCursor = "older")
            val cells = page(listOf(1 to "2026-10-01"), nextCursor = null)
            val store = store()
            val list = store.lessons[math]
            list.replace(old)
            val updated = rows.map { it.first to "2026-11-02" }
            updated.chunked(100).dropLast(1).forEachIndexed { index, chunk ->
                pages[if (index == 0) null else index.toString()] = { page(chunk, nextCursor = (index + 1).toString()) }
            }
            pages["10"] = { throw ApiException(ApiError.Network) }

            list.refresh()
            assertEquals(old, list.state.value.value)

            val lastPage = CompletableDeferred<CompletedLessonList>()
            pages["10"] = { lastPage.await() }
            val refresh = async { list.refresh() }
            advanceUntilIdle()
            pages[null] = { cells }
            val other = store.lessons[biology]
            other.refresh()
            assertEquals(old, list.state.value.value)
            lastPage.complete(page(updated.takeLast(1), nextCursor = "older"))
            refresh.await()

            assertEquals(cells, other.state.value.value)
            assertEquals(page(updated, nextCursor = "older"), list.state.value.value)
            val refreshLimits = List(10) { 100L } + 1L
            assertEquals(refreshLimits + refreshLimits + 50L, limits)
        }

    @Test
    fun aPageThatDoesntLoadSaysSoAndKeepsTheList() =
        runTest(dispatcher) {
            pages[null] = { page(listOf(1 to "2026-11-01"), nextCursor = "c1") }
            pages["c1"] = { throw ApiException(ApiError.Network) }
            val store = store()
            store.lessons[query].refresh()

            assertFalse(store.more(query))
            assertEquals(listOf(1 to "2026-11-01"), store.shown())
        }
}
