package com.zoonk.android.feature.session

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.feature.player.LessonWriting
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Limit
import com.zoonk.api.ApiRequestJson
import com.zoonk.api.models.LessonGeneration
import com.zoonk.api.models.LibraryLessonStartInputOpening
import com.zoonk.api.models.OpenStudyDayRequest
import com.zoonk.api.models.OpenedStudyDay
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockMapsInner
import com.zoonk.api.models.StudyBlockOpeningTarget
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID

class StudyOpenerTest {
    private val ana = AuthenticatedSession("ana", "token-a", "local-a")

    private fun TestScope.opener(api: FakeStudyApi): StudyOpener {
        val scope = CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))
        return StudyOpener(api, api::writeLesson, AppCache(FakeSession(ana), scope), timeZone = { "America/Sao_Paulo" })
    }

    private fun sent(target: StudyBlockOpeningTarget): JsonObject =
        ApiRequestJson.encodeToJsonElement(StudyBlockOpeningTarget.serializer(), target).jsonObject

    private fun target(
        kind: String,
        vararg fields: Pair<String, Any?>,
    ): JsonObject = opening(kind, *fields)

    @Test
    fun continueOnASavedDayNamesTheShownStepAndOpensTheLessonTheServerStarted() =
        runTest {
            val api = FakeStudyApi()
            api.openings =
                listOf(opening("lesson", "blockId" to blockId(0).toString(), "lessonId" to LESSON, "sessionId" to SESSION.toString()))
            val lesson = step(0)

            val result = opener(api).open(day(listOf(lesson)), lesson, next = true, goalId = GOAL)

            assertEquals(MutationResult.Done(AppRoute.Lesson(LESSON, SESSION.toString(), blockId = blockId(0).toString())), result)
            assertEquals(
                listOf(target("next", "expectedBlockId" to blockId(0).toString(), "sessionId" to SESSION.toString())),
                api.targets.map(::sent),
            )
            assertEquals(emptyList<OpenStudyDayRequest>(), api.opened)
            assertEquals(emptyList<String>(), api.written)
        }

    @Test
    fun aShownWrittenLessonOpensItsOwnPlayerEvenIfTheDayWouldOpenAMock() =
        runTest {
            val api =
                FakeStudyApi().apply {
                    openings = listOf(opening("mock", "blockId" to blockId(1).toString(), "sessionId" to SESSION.toString()))
                }
            val lesson =
                decodeFixture<StudyBlock>(
                    "study-block",
                    "id" to blockId(0).toString(),
                    "kind" to "learn",
                    "screen" to "lesson",
                    "lessonId" to LESSON,
                    "opensInPlayer" to true,
                )
            val localDate = day(listOf(step(0))).localDate

            val route = (opener(api).startShownBlock(SESSION, localDate, lesson) as MutationResult.Done).value as AppRoute.Lesson

            assertEquals(LESSON, route.lessonId)
            assertEquals(SESSION.toString(), route.sessionId)
            assertEquals(lesson.id.toString(), route.blockId)
            val opening =
                ApiRequestJson.decodeFromString(LibraryLessonStartInputOpening.serializer(), requireNotNull(route.opening))
                    as LibraryLessonStartInputOpening.StudyBlockOpeningInputValue
            assertEquals(target("block", "blockId" to lesson.id.toString()), sent(opening.value.target))
            assertTrue(api.targets.isEmpty())
        }

    @Test
    fun aShownMistakesPracticeStartsTheBlockNamedOnUpNext() =
        runTest {
            val shown =
                decodeFixture<StudyBlock>(
                    "study-block",
                    "id" to blockId(1).toString(),
                    "kind" to "practice",
                    "screen" to "mistakesPractice",
                    "questions" to 3,
                )
            val api =
                FakeStudyApi().apply {
                    openings = listOf(opening("mistakesPractice", "blockId" to shown.id.toString(), "sessionId" to SESSION.toString()))
                }

            val result = opener(api).startShownBlock(SESSION, day(listOf(step(0))).localDate, shown)

            assertEquals(
                MutationResult.Done(AppRoute.MistakePractice(blockId = shown.id.toString(), sessionId = SESSION.toString())),
                result,
            )
            assertEquals(target("block", "blockId" to shown.id.toString()), sent(api.targets.single()))
        }

    @Test
    fun aShownBlockThatFinishedElsewhereDoesNotStartTheNewNextBlock() =
        runTest {
            val api = FakeStudyApi().apply { openings = listOf(opening("changed")) }
            val shown = decodeFixture<StudyBlock>("study-block")

            val result = opener(api).startShownBlock(SESSION, day(listOf(step(0))).localDate, shown)

            assertEquals(MutationResult.Done(AppRoute.Today), result)
            assertEquals(target("block", "blockId" to shown.id.toString()), sent(api.targets.single()))
        }

    @Test
    fun aTapOnASavedReviewOpensItsQuestionsInTheDaysSession() =
        runTest {
            val api = FakeStudyApi()
            api.openings = listOf(opening("session", "blockId" to blockId(0).toString(), "sessionId" to SESSION.toString()))
            val review = step(0, kind = StudyBlock.Kind.REVIEW, screen = StudyBlock.Screen.SESSION, lessonId = null)

            val result = opener(api).open(day(listOf(review)), review, next = false, goalId = GOAL)

            assertEquals(MutationResult.Done(AppRoute.QuestionBlock(SESSION.toString(), blockId(0).toString())), result)
            assertEquals(listOf(target("block", "blockId" to blockId(0).toString())), api.targets.map(::sent))
        }

    @Test
    fun aMapReviewOpensDirectlyAndNamesTheUnstartedDaysMapBlock() =
        runTest {
            val api = FakeStudyApi()
            val opened = decodeFixture<OpenedStudyDay>("opened-study-day").sessionId
            api.dayOpening = opening("session", "blockId" to blockId(0).toString(), "sessionId" to opened.toString())
            val review =
                step(0, kind = StudyBlock.Kind.REVIEW, screen = StudyBlock.Screen.SESSION, lessonId = null)
                    .copy(id = null, maps = listOf(StudyBlockMapsInner(GOAL, null)))
            val preview = day(listOf(review), saved = false)

            val result = opener(api).openRow(preview, review, GOAL, next = true)
            val request = ApiRequestJson.encodeToJsonElement(OpenStudyDayRequest.serializer(), api.opened.single()).jsonObject

            assertEquals(
                JsonPrimitive(true),
                request["target"]
                    ?.jsonObject
                    ?.get("shown")
                    ?.jsonObject
                    ?.get("flags")
                    ?.jsonObject
                    ?.get("mapReview"),
            )
            assertEquals(emptyList<StudyBlockOpeningTarget>(), api.targets)
            assertEquals(MutationResult.Done(AppRoute.QuestionBlock(opened.toString(), blockId(0).toString())), result)
        }

    @Test
    fun anUnwrittenLessonsTapAsksToWriteItOnceAndTheSessionWaitsOnItsBlock() =
        runTest {
            val api = FakeStudyApi()
            api.openings = listOf(unwritten())
            val lesson = step(0, screen = StudyBlock.Screen.SESSION)

            val result = opener(api).open(day(listOf(lesson)), lesson, next = false, goalId = GOAL)

            assertEquals(MutationResult.Done(AppRoute.Session(blockId = blockId(0).toString(), sessionId = SESSION.toString())), result)
            assertEquals(listOf(LESSON), api.written)
            assertEquals(1, api.targets.size)
        }

    @Test
    fun aLessonWrittenBeforeTheTapOpensItsBlockAgainWhichStartsIt() =
        runTest {
            val api = FakeStudyApi()
            api.generation = LessonGeneration(generationId = null, status = LessonGeneration.Status.READY)
            api.openings =
                listOf(
                    unwritten(),
                    opening(
                        "lesson",
                        "blockId" to blockId(0).toString(),
                        "lessonId" to LESSON,
                        "sessionId" to SESSION.toString(),
                    ),
                )
            val lesson = step(0, screen = StudyBlock.Screen.SESSION)

            val result = opener(api).open(day(listOf(lesson)), lesson, next = true, goalId = GOAL)

            assertEquals(MutationResult.Done(AppRoute.Lesson(LESSON, SESSION.toString(), blockId = blockId(0).toString())), result)
            assertEquals(target("block", "blockId" to blockId(0).toString()), sent(api.targets.last()))
        }

    @Test
    fun aRefusedWriteOpensTheSessionsStepWithWhyUntilAWriteGoesThrough() =
        runTest {
            val api = FakeStudyApi()
            api.openings = listOf(unwritten())
            val lesson = step(0, screen = StudyBlock.Screen.SESSION)
            val opener = opener(api)
            val step = MutationResult.Done(AppRoute.Session(blockId = blockId(0).toString(), sessionId = SESSION.toString()))

            api.writeError = ApiException(ApiError.Unavailable, "LESSON_SET_ASIDE", status = 409)
            assertEquals(step, opener.open(day(listOf(lesson)), lesson, next = false, goalId = GOAL))
            assertEquals(LessonWriting.SetAside, opener.notWritten(blockId(0)))

            api.writeError = ApiException(ApiError.Unavailable, "SLOW_DOWN", status = 429)
            assertEquals(step, opener.open(day(listOf(lesson)), lesson, next = false, goalId = GOAL))
            val slowed = (opener.notWritten(blockId(0)) as LessonWriting.Refused).refusal as LessonRefusal.Limited
            assertEquals(60, (slowed.limit as Limit.SlowDown).retryAfterSeconds)

            api.writeError = null
            opener.open(day(listOf(lesson)), lesson, next = false, goalId = GOAL)
            assertEquals(null, opener.notWritten(blockId(0)))
        }

    @Test
    fun aWriteThatFailsOrFindsNoLessonFailsTheTap() =
        runTest {
            val api = FakeStudyApi()
            api.openings = listOf(unwritten())
            val lesson = step(0, screen = StudyBlock.Screen.SESSION)

            api.writeError = ApiException(ApiError.NotFound, status = 404)
            assertTrue(opener(api).open(day(listOf(lesson)), lesson, next = false, goalId = GOAL) is MutationResult.Failed)

            api.writeError = ApiException(ApiError.Network)
            assertTrue(opener(api).open(day(listOf(lesson)), lesson, next = false, goalId = GOAL) is MutationResult.Failed)
        }

    @Test
    fun aDayNotOpenedYetIsSavedWithTheShownWorkAndItsNullsThenFollowsItsOpening() =
        runTest {
            val api = FakeStudyApi()
            val opened = decodeFixture<OpenedStudyDay>("opened-study-day").sessionId
            api.dayOpening = opening("session", "blockId" to blockId(0).toString(), "sessionId" to opened.toString())
            val review = step(0, kind = StudyBlock.Kind.REVIEW, screen = StudyBlock.Screen.SESSION, saved = false, lessonId = null)

            val result = opener(api).open(day(listOf(review), saved = false), review, next = true, goalId = GOAL)

            assertEquals(MutationResult.Done(AppRoute.QuestionBlock(opened.toString(), blockId(0).toString())), result)
            assertEquals(emptyList<StudyBlockOpeningTarget>(), api.targets)
            val target =
                ApiRequestJson
                    .encodeToJsonElement(OpenStudyDayRequest.serializer(), api.opened.single())
                    .jsonObject
                    .getValue("target")
                    .jsonObject
            assertEquals("next", target.getValue("kind").toString().trim('"'))
            val shown = target.getValue("shown").jsonObject
            assertEquals(JsonNull, shown.getValue("lessonId"))
            assertEquals(JsonNull, shown.getValue("checkpoint"))
            assertEquals(JsonNull, shown.getValue("areaId"))
            assertEquals(null, shown.getValue("flags").jsonObject["mockPreparationReview"])
        }

    @Test
    fun theReviewOfferedWhileTheMockIsPreparedSaysSoInItsRef() =
        runTest {
            val api = FakeStudyApi()
            val opened = decodeFixture<OpenedStudyDay>("opened-study-day").sessionId
            api.dayOpening = opening("session", "blockId" to blockId(0).toString(), "sessionId" to opened.toString())
            val review =
                step(0, kind = StudyBlock.Kind.REVIEW, screen = StudyBlock.Screen.SESSION, saved = false, lessonId = null)
                    .copy(mockPreparationReview = true)

            opener(api).open(day(listOf(review), saved = false), review, next = false, goalId = GOAL)

            val flags =
                ApiRequestJson
                    .encodeToJsonElement(OpenStudyDayRequest.serializer(), api.opened.single())
                    .jsonObject
                    .getValue("target")
                    .jsonObject
                    .getValue("ref")
                    .jsonObject
                    .getValue("flags")
                    .jsonObject
            assertEquals(JsonPrimitive(true), flags.getValue("mockPreparationReview"))
        }

    @Test
    fun aDayWhoseTargetCantStartOpensNothing() =
        runTest {
            val api = FakeStudyApi()
            api.targetStatus = "changed"
            val lesson = step(0, saved = false)

            assertEquals(
                MutationResult.Done(null),
                opener(api).open(day(listOf(lesson), saved = false), lesson, next = false, goalId = GOAL),
            )
        }

    @Test
    fun anOpenThatLostARaceWithAPlanChangeIsSentOnceMoreOnItsOwn() =
        runTest {
            val api = FakeStudyApi()
            val retryable = ApiException(ApiError.Unavailable, "STUDY_DAY_RETRYABLE", status = 409)
            val essay = step(0, kind = StudyBlock.Kind.PRODUCE, screen = StudyBlock.Screen.ESSAY, lessonId = null)
            api.openings = listOf(opening("essay", "blockId" to blockId(0).toString(), "sessionId" to SESSION.toString()))

            api.failures += retryable
            assertEquals(
                MutationResult.Done(AppRoute.Essay(blockId(0).toString())),
                opener(api).open(day(listOf(essay)), essay, next = false, goalId = GOAL),
            )
            assertEquals(2, api.targets.size)

            api.failures += listOf(retryable, retryable)
            assertTrue(opener(api).open(day(listOf(essay)), essay, next = false, goalId = GOAL) is MutationResult.Failed)
        }

    @Test
    fun openingAWrittenBlockStartsItSoItsEssayOpensPastTheStart() =
        runTest {
            val api = FakeStudyApi()
            val essay = step(0, kind = StudyBlock.Kind.PRODUCE, screen = StudyBlock.Screen.ESSAY, lessonId = null)
            api.openings = listOf(opening("essay", "blockId" to blockId(0).toString(), "sessionId" to SESSION.toString()))
            api.writingStart = "wrun_1"

            assertEquals(
                MutationResult.Done(AppRoute.Essay(blockId(0).toString(), writing = "wrun_1")),
                opener(api).open(day(listOf(essay)), essay, next = false, goalId = GOAL),
            )
            assertEquals(listOf(blockId(0)), api.writingStarts)
        }

    @Test
    fun aMissionOpensItsBlockOnlyWhileFree() =
        runTest {
            val api = FakeStudyApi()
            api.openings = listOf(opening("session", "blockId" to blockId(0).toString(), "sessionId" to SESSION.toString()))

            assertEquals(
                MutationResult.Done(AppRoute.QuestionBlock(SESSION.toString(), blockId(0).toString())),
                opener(api).openMission(blockId(0)),
            )
            assertEquals(target("mission", "blockId" to blockId(0).toString()), sent(api.targets.single()))

            api.openings = listOf(opening("changed"))
            assertEquals(MutationResult.Done(null), opener(api).openMission(blockId(0)))
        }

    @Test
    fun extraTimeKeepsADayNotOpenedYetThenOpensTheBlockItAdded() =
        runTest {
            val api = FakeStudyApi()
            val opened = decodeFixture<OpenedStudyDay>("opened-study-day").sessionId
            api.openings = listOf(opening("session", "blockId" to FakeStudyApi.EXTRA_BLOCK.toString(), "sessionId" to opened.toString()))

            val result = opener(api).addExtraTime(day(saved = false), GOAL)

            assertEquals(MutationResult.Done(AppRoute.QuestionBlock(opened.toString(), FakeStudyApi.EXTRA_BLOCK.toString())), result)
            assertEquals(true, api.opened.single().keepEmpty)
            assertEquals(listOf(opened), api.added)
            assertEquals(target("block", "blockId" to FakeStudyApi.EXTRA_BLOCK.toString()), sent(api.targets.single()))
        }

    @Test
    fun continuingAtABlocksEndOpensTheSessionsNextStepWhateverItIs() =
        runTest {
            val api = FakeStudyApi()
            api.openings = listOf(opening("session", "blockId" to blockId(1).toString(), "sessionId" to SESSION.toString()))

            val result = opener(api).continueSession(SESSION)

            assertEquals(MutationResult.Done(AppRoute.QuestionBlock(SESSION.toString(), blockId(1).toString())), result)
            assertEquals(target("next", "sessionId" to SESSION.toString()), sent(api.targets.single()))
            assertEquals(0, api.sessionReads)
        }

    @Test
    fun aMistakesRowOpensItsBlocksPracticeAndAPatternRowItsPattern() =
        runTest {
            val api = FakeStudyApi()
            val pattern = "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d09"
            api.openings =
                listOf(
                    opening("mistakesPractice", "blockId" to blockId(0).toString(), "sessionId" to SESSION.toString()),
                    opening("pattern", "blockId" to blockId(1).toString(), "patternId" to pattern, "sessionId" to SESSION.toString()),
                )
            val mistakes = step(0, kind = StudyBlock.Kind.PRACTICE, screen = StudyBlock.Screen.MISTAKES_PRACTICE, lessonId = null)
            val drill = step(1, kind = StudyBlock.Kind.PRACTICE, screen = StudyBlock.Screen.PATTERN, lessonId = null)
            val day = day(listOf(mistakes, drill))

            assertEquals(
                MutationResult.Done(AppRoute.MistakePractice(blockId = blockId(0).toString(), sessionId = SESSION.toString())),
                opener(api).open(day, mistakes, next = false, goalId = GOAL),
            )
            assertEquals(
                MutationResult.Done(AppRoute.Pattern(pattern, SESSION.toString(), blockId = blockId(1).toString())),
                opener(api).open(day, drill, next = false, goalId = GOAL),
            )
        }

    @Test
    fun aDayNotOpenedYetNamesItsMistakesPatternAndReturningRowsByTheirWork() =
        runTest {
            val api = FakeStudyApi()
            api.dayOpening = opening("today")
            val pattern = UUID.fromString("5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d09")
            val steps =
                listOf(
                    step(0, kind = StudyBlock.Kind.PRACTICE, screen = StudyBlock.Screen.MISTAKES_PRACTICE, saved = false, lessonId = null),
                    step(1, kind = StudyBlock.Kind.PRACTICE, screen = StudyBlock.Screen.PATTERN, saved = false, lessonId = null)
                        .copy(patternId = pattern),
                    step(2, screen = StudyBlock.Screen.SESSION, saved = false).copy(returning = StudyBlock.Returning.ANOTHER_WAY),
                )

            steps.forEach { opener(api).open(day(steps, saved = false), it, next = false, goalId = GOAL) }

            val refs =
                api.opened.map {
                    ApiRequestJson
                        .encodeToJsonElement(OpenStudyDayRequest.serializer(), it)
                        .jsonObject
                        .getValue("target")
                        .jsonObject
                        .getValue("ref")
                        .jsonObject
                }
            assertEquals(JsonPrimitive(true), refs[0].getValue("flags").jsonObject.getValue("mistakesPractice"))
            assertEquals(JsonPrimitive(pattern.toString()), refs[1].getValue("patternId"))
            assertEquals(JsonPrimitive("anotherWay"), refs[2].getValue("flags").jsonObject.getValue("returning"))
        }

    @Test
    fun aReturningReasonThisVersionDoesNotKnowOpensTheRowWithoutEchoingIt() =
        runTest {
            val api = FakeStudyApi()
            api.dayOpening = opening("today")
            val lesson =
                step(
                    0,
                    screen = StudyBlock.Screen.SESSION,
                    saved = false,
                ).copy(returning = StudyBlock.Returning.UNKNOWN_DEFAULT_OPEN_API)

            opener(api).open(day(listOf(lesson), saved = false), lesson, next = false, goalId = GOAL)

            val flags =
                ApiRequestJson
                    .encodeToJsonElement(OpenStudyDayRequest.serializer(), api.opened.single())
                    .jsonObject
                    .getValue("target")
                    .jsonObject
                    .getValue("ref")
                    .jsonObject
                    .getValue("flags")
                    .jsonObject
            assertFalse("returning" in flags)
        }

    private fun unwritten() =
        opening("unwrittenLesson", "blockId" to blockId(0).toString(), "lessonId" to LESSON, "sessionId" to SESSION.toString())

    private companion object {
        val LESSON = step(0).lessonId.toString()
    }
}
