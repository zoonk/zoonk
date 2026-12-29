package com.zoonk.android.feature.session

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.CountingApi
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.unknownAnswer
import com.zoonk.android.data.unknownValue
import com.zoonk.android.data.value
import com.zoonk.android.feature.country.choices
import com.zoonk.android.feature.exam.FakeMockApi
import com.zoonk.android.feature.exam.mockOptions
import com.zoonk.android.feature.home.toRead
import com.zoonk.android.feature.language.LanguageUnitApi
import com.zoonk.android.feature.language.LanguageUnitStore
import com.zoonk.android.feature.maps.UnreachableBaseMaps
import com.zoonk.android.feature.mindmaps.item
import com.zoonk.android.feature.missions.MissionMoments
import com.zoonk.android.feature.mock.MockStore
import com.zoonk.android.feature.onboarding.LiveOnboardingApi
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.toLessonLoad
import com.zoonk.android.feature.stages.LivePlanApi
import com.zoonk.android.feature.stages.known
import com.zoonk.android.feature.stages.toView
import com.zoonk.api.models.AllowanceItem
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.ExamMoment
import com.zoonk.api.models.FieldMap
import com.zoonk.api.models.LanguageUnit
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.MockOption
import com.zoonk.api.models.NextLevelOffer
import com.zoonk.api.models.NextLevelOfferLevel
import com.zoonk.api.models.PathChapter
import com.zoonk.api.models.PathCloser
import com.zoonk.api.models.PathNextLevelOffer
import com.zoonk.api.models.PathStage
import com.zoonk.api.models.PathStageEnd
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanPathStage
import com.zoonk.api.models.PlanSkippedRow
import com.zoonk.api.models.PlayableLibraryLessonResponse
import com.zoonk.api.models.PlayableLibraryLessonResponseReady
import com.zoonk.api.models.ResearchUploadRequest
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import java.util.UUID

/** What a screen gets for a value newer than the build: the row or the detail isn't there, never another one's. */
class StoresUnknownValuesTest {
    private fun TestScope.cache() =
        AppCache(
            FakeSession(AuthenticatedSession("ana", "token-a", "local-a")),
            CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler)),
        )

    @Test
    fun whatEndsAStageOrClosesABlockIsLeftOutInsteadOfCalledAPracticeToDo() {
        val ends =
            listOf(unknownValue<PathStageEnd>("PathStageEnd.kind"), unknownValue<PathStageEnd>("PathStageEnd.state"))
        val closers = listOf(unknownValue<PathCloser>("PathCloser.kind"), unknownValue<PathCloser>("PathCloser.state"))
        val closer = knownValue<PathCloser>("PathCloser.kind")

        for (end in ends) {
            val stage = knownValue<PlanPathStage>("PlanPathStage.state")
            val chapter = knownValue<PathChapter>("PathChapter.state").copy(closers = closers + closer)
            val plan = knownValue<Plan>("Plan.state").copy(stages = listOf(stage.copy(end = end, chapters = listOf(chapter)))).known()

            assertNull(plan.stages.single().end)
            assertEquals(
                listOf(closer),
                plan.stages
                    .single()
                    .chapters
                    .single()
                    .closers,
            )
            assertNull(PathStage(end = end, lessonsDone = 1, lessonsTotal = 10, number = 1).toView().end)
        }
    }

    @Test
    fun aSkippedRowOfANewKindIsNotListed() {
        val row = knownValue<PlanSkippedRow>("PlanSkippedRow.kind")
        val plan = knownValue<Plan>("Plan.state")
        val skipped = plan.skipped.copy(rows = listOf(unknownValue<PlanSkippedRow>("PlanSkippedRow.kind"), row))

        assertEquals(
            listOf(row),
            plan
                .copy(skipped = skipped)
                .known()
                .skipped.rows,
        )
    }

    @Test
    fun aPlansNewNoticeIsNotShown() {
        assertNotNull(knownValue<Plan>("Plan.notice").known().notice)
        assertNull(unknownValue<Plan>("Plan.notice").known().notice)
    }

    @Test
    fun theEndOfAPlanAndAnUploadsAnswerDoNotDependOnTheirNewValues() =
        runTest {
            val ana = AuthenticatedSession("ana", "token-a", "local-a")
            val paths =
                mapOf(
                    "/goals/$GOAL/map" to unknownAnswer("FieldMap.goal.kind").toString(),
                    "/research" to unknownAnswer("ResearchStart.status").toString(),
                )
            CountingApi(paths).use { api ->
                assertEquals(
                    knownValue<FieldMap>("FieldMap.goal.kind").certificates,
                    LivePlanApi(api.clients, MissionMoments()).end(ana, GOAL).certificates,
                )
                LiveOnboardingApi(api.clients, UnreachableBaseMaps, MissionMoments()).answerUploadRequest(ana, GOAL, listOf(GOAL))
                assertEquals(1, api.requests("/research"))
            }
        }

    @Test
    fun aMockThisBuildCouldNotRunIsNotOffered() =
        runTest {
            val option = knownValue<MockOption>("MockOption.kind")
            val offered =
                listOf(
                    unknownValue<MockOption>("MockOption.kind"),
                    unknownValue<MockOption>("MockOption.pacing"),
                    unknownValue<MockOption>("MockOption.sections.kind"),
                    option,
                )
            val options = MockStore(FakeMockApi(mockOptions("").copy(options = offered)), cache()).options[GOAL]
            options.load()

            assertEquals(
                listOf(option),
                options.state.value.value
                    ?.options,
            )
        }

    @Test
    fun aMistakeInANewSkillIsNotListedOnItsUnit() =
        runTest {
            val unit = unknownValue<LanguageUnit>("LanguageUnit.mistakes.skill")
            val mistake = knownValue<LanguageUnit>("LanguageUnit.mistakes.skill").mistakes.single()
            val api = LanguageUnitApi { _, _ -> unit.copy(mistakes = unit.mistakes + mistake) }
            val shown = LanguageUnitStore(api, cache()).unit(GOAL)
            shown.load()

            assertEquals(
                listOf(mistake),
                shown.state.value.value
                    ?.mistakes,
            )
        }

    @Test
    fun todaySaysNothingAboutAnExamsNewStageOrANewReasonToAskForAFile() {
        val today = learnResponse("mid-stage")

        val asked =
            today.copy(
                exam = unknownValue<ExamMoment>("ExamMoment.stage"),
                uploadRequest = unknownValue<ResearchUploadRequest>("ResearchUploadRequest.reason"),
            )
        val known =
            today.copy(
                exam = knownValue<ExamMoment>("ExamMoment.stage"),
                uploadRequest = knownValue<ResearchUploadRequest>("ResearchUploadRequest.reason"),
            )

        assertNull(asked.toRead().learn.uploadRequest)
        assertNull(asked.toRead().learn.exam)
        assertNotNull(known.toRead().learn.uploadRequest)
        assertNotNull(known.toRead().learn.exam)
    }

    @Test
    fun anOfferToGoOnThatThisBuildDoesNotKnowIsNotMadeAndALevelIsNamedByItsTitle() {
        assertNull(unknownValue<PathNextLevelOffer>("PathNextLevelOffer").toNextLevel())

        val (known, unknown) =
            listOf(knownValue<NextLevelOfferLevel>("NextLevelOfferLevel.level"), unknownValue("NextLevelOfferLevel.level"))
                .map { NextLevelOffer.NextLevelOfferLevelValue(it).toNextLevel() }
        assertEquals(known, unknown)
    }

    @Test
    fun aCountrySuggestedForANewReasonIsNotSaidToBeHome() {
        assertEquals(
            listOf(false),
            unknownValue<LearnerSummaryGoal>("LearnerSummaryGoal.suggested.tag").suggested.choices().map { it.home },
        )
        assertEquals(
            listOf(true),
            knownValue<LearnerSummaryGoal>("LearnerSummaryGoal.suggested.tag").suggested.choices().map { it.home },
        )
    }

    @Test
    fun aNewLimitNeverStandsInForAnother() {
        val item = unknownValue<AllowanceItem>("AllowanceItem.kind")
        val allowance = knownValue<AllowanceResponse>("AllowanceResponse.tier").copy(items = listOf(item))

        val known = AllowanceItem.Kind.entries.filterNot { it == AllowanceItem.Kind.UNKNOWN_DEFAULT_OPEN_API }
        assertEquals(emptyList<AllowanceItem>(), known.mapNotNull(allowance::item))
    }

    @Test
    fun aLessonPlaysWhateverItsLevel() {
        val field = "PlayableLibraryLessonResponseReady.lesson.level"
        val (known, unknown) =
            listOf(
                knownValue<PlayableLibraryLessonResponseReady>(field),
                unknownValue("PlayableLibraryLessonResponseReady.lesson.level"),
            ).map { PlayableLibraryLessonResponse.PlayableLibraryLessonResponseReadyValue(it).toLessonLoad() }

        assertEquals(known, unknown)
        assertNotNull(unknown as? LessonLoad.Ready)
    }

    private companion object {
        val GOAL: UUID = UUID.fromString("00000000-0000-4000-8000-000000000001")
    }
}
