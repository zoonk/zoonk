package com.zoonk.android.feature.onboarding

import com.zoonk.android.app.shell.heldGoals
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SignInResult
import com.zoonk.android.data.value
import com.zoonk.android.feature.plan.learnerSummary
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.api.ApiJson
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.CreateUploadRequest
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PathGoalCreateInput
import com.zoonk.api.models.PathGoalDraft
import com.zoonk.api.models.PlanLinkStartInput
import com.zoonk.api.models.SourceReadStatus
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID

class OnboardingStoreTest {
    private val ana = AuthenticatedSession("ana", "token-a", "local-a")

    private fun limit(
        period: String,
        resource: String,
        tier: String,
    ): JsonObject =
        buildJsonObject {
            put("period", period)
            put("resource", resource)
            put("tier", tier)
        }

    @Test
    fun aVisitorsGoalStartsAGuestThenIsSentAsThatGuest() =
        runTest {
            val session = FakeSession(null)
            val api = FakeOnboardingApi()
            val store =
                OnboardingStore(api, AppCache(session, CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))), session) {
                    session.session = ana
                    SignInResult.SignedIn
                }

            val outcome = store.sendGoal("pass the bar exam", "pt")

            assertTrue(outcome is WriteOutcome.Done)
            assertEquals(listOf(ana), api.sessions)
            assertEquals(listOf("pass the bar exam" to "pt"), api.understandCalls.map { it.goal to it.language })
            assertTrue(store.drafts[DRAFT_ID].state.value is LoadState.Loaded)
            assertTrue(store.wasSentHere(DRAFT_ID))
        }

    @Test
    fun aRunIsFollowedAsWhoeverIsSignedInWhenItReads() =
        runTest {
            val session = FakeSession(null)
            val api = FakeOnboardingApi()
            val store =
                OnboardingStore(api, AppCache(session, CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))), session) {
                    SignInResult.SignedIn
                }
            val generations = store.generations

            session.session = ana
            generations.events("run-1").toList()
            generations.status("run-1")

            assertEquals(listOf(ana, ana), api.generationSessions)
        }

    @Test
    fun aGuestThatCouldntStartSendsNothing() =
        runTest {
            val session = FakeSession(null)
            val api = FakeOnboardingApi()
            val store =
                OnboardingStore(
                    api,
                    AppCache(session, CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))),
                    session,
                ) { SignInResult.Failed(ApiError.Network) }

            assertEquals(WriteOutcome.Failed, store.sendGoal("pass the bar exam", "en"))
            assertTrue(api.understandCalls.isEmpty())
        }

    @Test
    fun aVisitorWhoDidntStartAsAGuestSendsNothingAndSeesNoError() =
        runTest {
            val session = FakeSession(null)
            val api = FakeOnboardingApi()
            val store =
                OnboardingStore(
                    api,
                    AppCache(session, CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))),
                    session,
                ) { SignInResult.Obsolete }

            assertEquals(WriteOutcome.Obsolete, store.sendGoal("pass the bar exam", "en"))
            assertEquals(
                WriteOutcome.Obsolete,
                store.startCourse("course-1", chapterId = null, level = null, language = "en"),
            )
            assertTrue(api.understandCalls.isEmpty())
            assertTrue(api.courseStarts.isEmpty())
        }

    @Test
    fun limitsSayWhatRanOutAndWhen() =
        runTest {
            val session = FakeSession(ana)
            val api = FakeOnboardingApi()
            val store =
                OnboardingStore(
                    api,
                    AppCache(session, CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))),
                    session,
                ) { SignInResult.SignedIn }

            api.refusal =
                ApiException(
                    ApiError.Unavailable,
                    "USAGE_LIMIT_REACHED",
                    details =
                        buildJsonObject {
                            putJsonObject("limit") {
                                put("period", "rolling30Days")
                                put("resource", "smallAi")
                                put("tier", "free")
                            }
                        },
                )
            val read = store.sendGoal("pass the bar exam", "en")
            assertEquals(GoalError.ReadLimit(UsageLimit("rolling30Days", "smallAi", "free")), read.startError())

            api.refusal =
                ApiException(
                    ApiError.Unavailable,
                    "USAGE_LIMIT_REACHED",
                    details = buildJsonObject { put("limit", limit("total", "goal", "guest")) },
                )
            assertEquals(GoalError.Limit(GoalLimitReason.Guest), store.sendGoal("x", "en").startError())

            api.refusal =
                ApiException(ApiError.Unavailable, "GOAL_LIMIT_REACHED", status = 429, details = limit("total", "activeGoals", "free"))
            val created =
                store.createGoals(
                    PathGoalCreateInput(goals = emptyList()),
                )
            assertEquals(GoalLimitReason.ActiveGoals, (created as WriteOutcome.Refused).refusal.goalLimitReason())

            api.refusal = ApiException(ApiError.Unavailable, "SLOW_DOWN", status = 429)
            assertEquals(GoalError.OneMoment, store.sendGoal("x", "en").startError())

            api.refusal = ApiException(ApiError.Unavailable, status = 429)
            assertEquals(GoalError.OneMoment, store.sendGoal("x", "en").startError())

            api.refusal = ApiException(ApiError.Unavailable, "INTERNAL_ERROR", status = 500)
            assertEquals(WriteOutcome.Failed, store.sendGoal("x", "en"))
        }

    @Test
    fun theFirstCapANewGoalWouldHitIsSaidBeforeTyping() {
        fun allowance(
            tier: String,
            goal: String,
            activeGoals: String = """{"limit":null,"used":0}""",
            availableAt: String = "null",
        ): AllowanceResponse =
            ApiJson.decodeFromString(
                """
                {"tier":"$tier","activeGoals":$activeGoals,"coveredBy":null,"examPrep":{"includesMockExams":false},"generatedLessons":null,"resets":{"day":"2026-10-29T00:00:00Z"},
                 "items":[{"kind":"goal",$goal,"fairUseDailyLimit":null,"remaining":null,"availableAt":$availableAt}]}
                """.trimIndent(),
            )
        val room = """"dailyLimit":null,"rollingLimit":3,"totalLimit":null,"usedToday":0,"usedLast30Days":1,"usedTotal":1"""

        assertNull(allowance("free", room).goalStartLimit())
        assertEquals(
            GoalLimitReason.Guest,
            allowance(
                "guest",
                """"dailyLimit":null,"rollingLimit":null,"totalLimit":1,"usedToday":1,"usedLast30Days":1,"usedTotal":1""",
            ).goalStartLimit(),
        )
        assertEquals(
            GoalLimitReason.MonthlyGoals(
                Limit.Reached(LimitTier.Free, LimitPeriod.Rolling30Days, java.time.Instant.parse("2026-11-20T09:00:00Z")),
            ),
            allowance(
                "free",
                """"dailyLimit":null,"rollingLimit":3,"totalLimit":null,"usedToday":1,"usedLast30Days":3,"usedTotal":3""",
                availableAt = "\"2026-11-20T09:00:00Z\"",
            ).goalStartLimit(),
        )
        val full = allowance("free", room, """{"limit":3,"used":3}""")
        assertEquals(GoalLimitReason.ActiveGoals, full.goalStartLimit())
        val goal = learnerSummary().goals.single()
        val active = List(4) { goal.copy(id = UUID(0, it.toLong())) }
        val explanation = goal.copy(kind = LearnerSummaryGoal.Kind.EXPLAIN)
        val paused = goal.copy(status = LearnerSummaryGoal.Status.PAUSED)
        val atLimit = requireNotNull(full.heldGoals(active.take(3) + explanation + paused))
        assertEquals(active.take(3), atLimit.active)
        assertEquals(1L, atLimit.pausesNeeded)
        val reduced = allowance("free", room, """{"limit":3,"used":4}""")
        val overLimit = requireNotNull(reduced.heldGoals(active))
        assertEquals(2L, overLimit.pausesNeeded)
        assertNull(allowance("free", room).heldGoals(active))
        assertNull(allowance("free", room, """{"limit":3,"used":2}""").heldGoals(active.take(2)))
        assertNull(allowance("free", room, """{"limit":3,"used":2}""").goalStartLimit())

        // Pausing a goal wouldn't help here, so the cap that only waiting or subscribing lifts is the one said.
        val noneThisMonth = """"dailyLimit":null,"rollingLimit":3,"totalLimit":null,"usedToday":0,"usedLast30Days":3,"usedTotal":3"""
        assertTrue(allowance("free", noneThisMonth, """{"limit":3,"used":3}""").goalStartLimit() is GoalLimitReason.MonthlyGoals)

        val noneToday = """"dailyLimit":3,"rollingLimit":10,"totalLimit":null,"usedToday":3,"usedLast30Days":3,"usedTotal":3"""
        assertEquals(GoalLimitReason.ActiveGoals, allowance("free", noneToday, """{"limit":3,"used":3}""").goalStartLimit())
        assertEquals(GoalLimitReason.DailyGoals, allowance("free", noneToday, """{"limit":3,"used":2}""").goalStartLimit())
        assertEquals(
            GoalLimitReason.Guest,
            allowance(
                "guest",
                """"dailyLimit":null,"rollingLimit":null,"totalLimit":1,"usedToday":1,"usedLast30Days":1,"usedTotal":1""",
                """{"limit":1,"used":1}""",
            ).goalStartLimit(),
        )
        assertFalse(GoalLimitReason.DailyGoals.isPlusLimit)
    }

    @Test
    fun aGoalFromASharedPlanFollowsThatPlan() =
        runTest {
            val session = FakeSession(ana)
            val api = FakeOnboardingApi()
            val store =
                OnboardingStore(
                    api,
                    AppCache(session, CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))),
                    session,
                ) { SignInResult.SignedIn }
            val input =
                PathGoalCreateInput(
                    goals =
                        listOf(
                            PathGoalDraft(
                                kind = PathGoalDraft.Kind.EXAM,
                                language = "en",
                                prompt = "pass the bar",
                                title = "Pass the bar exam",
                            ),
                        ),
                )

            assertEquals(WriteOutcome.Done(CreatedGoals(listOf(GOAL_ID))), store.createGoals(input, planId = "plan-1"))

            val (planId, start) = api.fromPlans.single()
            assertEquals("plan-1", planId)
            assertEquals(PlanLinkStartInput(title = "Pass the bar exam"), start)
            assertTrue(api.created.isEmpty())
        }

    @Test
    fun fileNamedInAnyLanguageUploadsToAnAsciiPathAndSendsItsName() =
        runTest {
            val session = FakeSession(ana)
            val api = FakeOnboardingApi()
            val store =
                OnboardingStore(
                    api,
                    AppCache(session, CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))),
                    session,
                ) { SignInResult.SignedIn }

            store.attachFile(PickedFile("한국사 프린트.PDF", "application/pdf", 3) { "abc".byteInputStream() }, "ko")

            val pathname = api.uploadedPathnames.single()
            assertTrue(pathname, Regex("^sources/${ana.accountId}/[0-9a-f-]{36}\\.pdf$").matches(pathname))
            val request = (api.attachRequests.single() as CreateUploadRequest.CreateUploadRequestFileValue).value
            assertEquals(pathname, request.pathname)
            assertEquals("한국사 프린트.PDF", request.fileName)
        }

    @Test
    fun materialAddedAgainAfterItsReadFailedShowsItBeingReadAgain() =
        runTest {
            val session = FakeSession(ana)
            val api = FakeOnboardingApi().apply { readStatuses = listOf("reading", "unreadable") }
            val store =
                OnboardingStore(
                    api,
                    AppCache(session, CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))),
                    session,
                ) { SignInResult.SignedIn }
            val notes = PickedFile("notes.pdf", "application/pdf", 3) { "abc".byteInputStream() }

            fun shownStatus() =
                store.sources[UPLOAD_ID]
                    .state.value.value
                    ?.readStatus

            store.attachFile(notes, "en")
            store.sources[UPLOAD_ID].refresh()
            assertEquals(SourceReadStatus.UNREADABLE, shownStatus())

            store.attachFile(notes, "en")

            assertEquals(SourceReadStatus.READING, shownStatus())
        }

    @Test
    fun anUploadWhoseAnswerWasLostReadsWhatIsLeftAgain() =
        runTest {
            val session = FakeSession(ana)
            val cache = AppCache(session, CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler)))
            val api = FakeOnboardingApi().apply { attachFailure = ApiException(ApiError.Unavailable) }
            val store = OnboardingStore(api, cache, session) { SignInResult.SignedIn }
            var left = 1
            val uploads = cache.resource(Audience.SignedIn, setOf(DataDomain.Allowance)) { left }
            uploads.load()
            assertEquals(1, uploads.state.value.value)

            left = 0
            assertEquals(WriteOutcome.Failed, store.attachLink("https://example.com/notes", "en"))
            uploads.load()
            assertEquals(0, uploads.state.value.value)
        }

    @Test
    fun aPageWithNothingToReadIsRefusedAsALinkWhileAFileStaysUnsupported() =
        runTest {
            val session = FakeSession(ana)
            val api =
                FakeOnboardingApi().apply {
                    attachFailure = ApiException(ApiError.Unavailable, code = "UNPROCESSABLE_ENTITY", status = 422)
                }
            val store =
                OnboardingStore(
                    api,
                    AppCache(session, CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))),
                    session,
                ) { SignInResult.SignedIn }

            assertEquals(WriteOutcome.Refused(Refusal.UnreadableLink), store.attachLink("https://example.com/empty", "en"))
            assertEquals(
                WriteOutcome.Refused(Refusal.Unsupported),
                store.attachFile(PickedFile("notes.xyz", "application/octet-stream", 3) { "abc".byteInputStream() }, "en"),
            )
        }

    @Test
    fun guestFileOverTheirSizeIsRefusedBeforeItUploads() =
        runTest {
            val session = FakeSession(ana)
            val api = FakeOnboardingApi()
            val store =
                OnboardingStore(
                    api,
                    AppCache(session, CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))),
                    session,
                ) { SignInResult.SignedIn }
            val big = PickedFile("lecture.pdf", "application/pdf", GUEST_MAX_UPLOAD_BYTES + 1) { "abc".byteInputStream() }

            val guest = store.attachFile(big, "en", guest = true)
            val account = store.attachFile(big, "en")

            assertEquals(WriteOutcome.Refused(Refusal.GuestBound("size")), guest)
            assertTrue(account is WriteOutcome.Done)
            assertEquals(1, api.uploadedPathnames.size)
        }

    @Test
    fun guestMaterialPastTheirBoundsSaysWhichBound() =
        runTest {
            val session = FakeSession(ana)
            val api =
                FakeOnboardingApi().apply {
                    attachFailure = ApiException(ApiError.Unavailable, "SIGN_UP_REQUIRED", 403, buildJsonObject { put("bound", "pages") })
                }
            val store =
                OnboardingStore(
                    api,
                    AppCache(session, CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))),
                    session,
                ) { SignInResult.SignedIn }

            val pages = store.attachText("Chapter 1…", "en")
            api.attachFailure = ApiException(ApiError.Unavailable, "SIGN_UP_REQUIRED", 403)
            val account = store.attachText("Chapter 1…", "en")

            assertEquals(WriteOutcome.Refused(Refusal.GuestBound("pages")), pages)
            assertEquals(WriteOutcome.Refused(Refusal.SignUpRequired), account)
        }
}
