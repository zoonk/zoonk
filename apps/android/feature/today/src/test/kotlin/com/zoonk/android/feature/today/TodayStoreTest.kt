package com.zoonk.android.feature.today

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.session.GoalNextView
import com.zoonk.android.feature.session.MissionOpens
import com.zoonk.android.feature.session.StopRef
import com.zoonk.android.feature.session.TODAY_GOAL
import com.zoonk.android.feature.session.fixture
import com.zoonk.android.feature.session.onSet
import com.zoonk.android.feature.session.todayResponse
import com.zoonk.api.models.LessonReadiness
import com.zoonk.api.models.Today
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.currentTime
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Instant

@OptIn(ExperimentalCoroutinesApi::class)
class TodayStoreTest {
    private val ana = AuthenticatedSession("ana", "token-a", "local-a")
    private val goal = UUID.fromString("5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d11")

    private fun api(answer: suspend () -> Today) =
        object : TodayApi by FakeTodayApi(emptyList()) {
            override suspend fun today(
                session: AuthenticatedSession,
                timeZone: String,
            ) = answer()
        }

    @Test
    fun everyScenarioCoreSendsReadsWithItsMissionsAndWeek() =
        runTest {
            val read = read(api { todayResponse("mid-set") }, ana, "UTC") as TodayRead.Day
            assertEquals(onSet("mid-set-review-later").rows.map { it.key }, (read.next as GoalNextView.OnSet).rows.map { it.key })
            assertEquals(listOf(false, true, false), read.missions.map { it.done })
            val lesson = StopRef(TODAY_GOAL, (read.next as GoalNextView.OnSet).set.id, (read.next as GoalNextView.OnSet).nextKey!!)
            assertEquals(MissionOpens.Stop(lesson), read.missions.first().opens)
            assertEquals(3L, read.week.daysStudied)

            listOf("first-day", "mock-next", "preparing", "finished").forEach { name ->
                assertTrue(name, read(api { todayResponse(name) }, ana, "UTC") is TodayRead.Day)
            }
        }

    @Test
    fun aNewDayReadsTodayAgain() =
        runTest(UnconfinedTestDispatcher()) {
            val evening = Instant.parse("2026-12-10T22:00:00Z").toEpochMilliseconds()
            val api = FakeTodayApi(listOf(todayResponse("mid-set")))
            val store =
                TodayStore(api, AppCache(FakeSession(ana), backgroundScope), backgroundScope, { "UTC" }, now = {
                    evening +
                        currentTime
                })
            backgroundScope.launch { store.today.shown.collect {} }
            assertEquals(1, api.reads)

            advanceTimeBy(1.hours)
            assertEquals(1, api.reads)
            advanceTimeBy(2.hours)
            assertEquals(2, api.reads)
        }

    @Test
    fun noActiveGoalOffersTheSuggestedGoalFromTheErrorsDetails() =
        runTest {
            val suggestion = fixture("suggested-goal", "title" to "Spanish")
            val details = JsonObject(mapOf("suggestedGoal" to suggestion))

            val read = read(api { throw ApiException(ApiError.NotFound, "NO_ACTIVE_GOAL", details = details) }, ana, "UTC")

            assertEquals("Spanish", (read as TodayRead.NoGoal).suggestedGoal?.title)
        }

    @Test
    fun aPlanStillBeingBuiltNamesItsGoalAndAnInactiveGoalSaysSo() =
        runTest {
            val details =
                buildJsonObject {
                    put(
                        "goal",
                        buildJsonObject {
                            put("id", goal.toString())
                            put("title", "Learn biology")
                            put("displayName", "Biology")
                        },
                    )
                }

            assertEquals(
                TodayRead.Preparing(goal, "Biology"),
                read(
                    api {
                        throw ApiException(ApiError.Unavailable, "PLAN_NOT_READY", details = details)
                    },
                    ana,
                    "UTC",
                ),
            )
            assertEquals(TodayRead.GoalNotActive, read(api { throw ApiException(ApiError.Unavailable, "GOAL_NOT_ACTIVE") }, ana, "UTC"))
        }

    @Test
    fun aPollReadsTheDayAgainOnlyWhenItChangedSinceAMinuteBeforeTheLastRead() =
        runTest {
            val api = FakeTodayApi(listOf(todayResponse("mid-set")))
            val store = TodayStore(api, AppCache(FakeSession(ana), backgroundScope), backgroundScope, { "UTC" }, now = { READ_AT })
            store.today.refresh()
            store.refreshIfChanged()

            assertFalse(store.refreshIfChanged())
            assertEquals(1, api.reads)
            assertEquals(List(2) { Instant.fromEpochMilliseconds(READ_AT) - 1.minutes }, api.asked)

            api.changed = true
            assertTrue(store.refreshIfChanged())
            assertEquals(2, api.reads)
        }

    @Test
    fun aReadOutsideThePollStillCountsAsReadingTheDayAgain() =
        runTest {
            val api = FakeTodayApi(listOf(todayResponse("mid-set")))
            val store = TodayStore(api, AppCache(FakeSession(ana), backgroundScope), backgroundScope, { "UTC" }, now = { READ_AT })
            store.today.refresh()
            store.refreshIfChanged()

            store.today.refresh()

            assertTrue(store.refreshIfChanged())
            assertFalse(store.refreshIfChanged())
        }

    @Test
    fun aLessonShownAsBeingWrittenReadsTheDayAgainOnlyOnceItsReadinessSaysOtherwise() =
        runTest {
            val lesson = UUID.fromString("5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d21")
            val shown = setOf(lesson)
            val api = FakeTodayApi(listOf(todayResponse("mid-set")))
            val store = TodayStore(api, AppCache(FakeSession(ana), backgroundScope), backgroundScope, { "UTC" }, now = { READ_AT })
            store.today.refresh()

            // Its readiness can't be read yet, so the day isn't read again.
            store.refreshIfLessonsMoved(shown)
            assertEquals(1, api.reads)

            api.readiness[lesson] =
                mutableListOf({ readiness(LessonReadiness.Status.GENERATING) }, { readiness(LessonReadiness.Status.FAILED) })
            store.refreshIfLessonsMoved(shown)
            assertEquals(1, api.reads)

            store.refreshIfLessonsMoved(shown)
            assertEquals(2, api.reads)
            assertEquals(List(3) { lesson }, api.readinessAsked)
        }

    private fun readiness(status: LessonReadiness.Status) =
        LessonReadiness(
            alternative = null,
            generationId = "run-1".takeIf { status == LessonReadiness.Status.GENERATING },
            kind = LessonReadiness.Kind.LESSON,
            setAside = false,
            status = status,
            warmUpId = null,
        )

    private companion object {
        const val READ_AT = 1_800_000_000_000L
    }
}
