package com.zoonk.android.feature.story

import com.zoonk.android.data.knownValue
import com.zoonk.android.data.unknownValue
import com.zoonk.api.models.CompletedLanguageConversation
import com.zoonk.api.models.NextLevelOffer
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.StudyCompletionStory
import com.zoonk.api.models.StudyMission
import com.zoonk.api.models.StudyStoryBeat
import com.zoonk.api.models.StudyStoryBeatBlock
import com.zoonk.api.models.StudyStoryBeatDone
import com.zoonk.api.models.StudyStoryBeatDuelOutcome
import com.zoonk.api.models.StudyStoryBeatLevel
import com.zoonk.api.models.StudyStoryBeatMilestone
import com.zoonk.api.models.StudyStoryBeatMissions
import com.zoonk.api.models.StudyStoryBeatNextLevel
import com.zoonk.api.models.StudyStoryBeatStageWon
import com.zoonk.api.models.StudyStoryBeatWeek
import com.zoonk.api.models.StudyStoryStop
import com.zoonk.api.models.StudyWeekBeat
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.util.UUID

/** What a finished lesson or practice celebrates never names, grades or draws a value this build doesn't know. */
class StoryUnknownValuesTest {
    @Test
    fun aScreenThisBuildDoesNotKnowIsLeftOutOfTheStory() {
        assertNoScreen(unknownValue<StudyStoryBeat>("StudyStoryBeat"))
        assertNoScreen(StudyStoryBeat.StudyStoryBeatDoneValue(unknownValue<StudyStoryBeatDone>("StudyStoryBeatDone.taskKind")))
        assertNoScreen(StudyStoryBeat.StudyStoryBeatLevelValue(unknownValue<StudyStoryBeatLevel>("StudyStoryBeatLevel.color")))
        assertNoScreen(
            StudyStoryBeat.StudyStoryBeatMilestoneValue(unknownValue<StudyStoryBeatMilestone>("StudyStoryBeatMilestone.milestoneKind")),
        )
    }

    @Test
    fun aDuelWithAnOutcomeThisBuildDoesNotKnowIsNeitherWonNorLost() {
        assertNoScreen(
            StudyStoryBeat.StudyStoryBeatDuelOutcomeValue(unknownValue<StudyStoryBeatDuelOutcome>("StudyStoryBeatDuelOutcome.outcome")),
        )
    }

    @Test
    fun aMissionThisBuildDoesNotKnowIsNotCelebrated() {
        val missions = unknownValue<StudyStoryBeatMissions>("StudyStoryBeatMissions.completed")
        assertNoScreen(StudyStoryBeat.StudyStoryBeatMissionsValue(missions))

        val mixed =
            missions.copy(
                completed = missions.completed + StudyStoryBeatMissions.Completed.REVIEW,
                offered = listOf(unknownValue<StudyMission>("StudyMission.kind")),
            )
        val beat = beats(StudyStoryBeat.StudyStoryBeatMissionsValue(mixed)).single() as StoryBeat.Missions
        assertEquals(listOf(StudyMission.Kind.REVIEW), beat.completed)
        assertEquals(emptyList<StudyMission>(), beat.offered)
    }

    @Test
    fun anAnswerMarkThisBuildDoesNotKnowIsLeftOutOfTheRow() {
        val done =
            unknownValue<StudyStoryBeatDone>("StudyStoryBeatDone.marks").let {
                it.copy(taskKind = StudyStoryBeatDone.TaskKind.PRACTICE, marks = it.marks.orEmpty() + StudyStoryBeatDone.Marks.RIGHT)
            }
        val beat = beats(StudyStoryBeat.StudyStoryBeatDoneValue(done)).single() as StoryBeat.Done

        assertEquals(1, beat.marks?.size)
    }

    @Test
    fun aFinishedSetLeavesOutStopsAndANextStopThisBuildDoesNotKnow() {
        val block =
            unknownValue<StudyStoryBeatBlock>("StudyStoryBeatBlock.nextKind").copy(
                stops =
                    listOf(
                        unknownValue<StudyStoryStop>("StudyStoryStop.kind"),
                        unknownValue<StudyStoryStop>("StudyStoryStop.status"),
                    ),
            )
        val beat = beats(StudyStoryBeat.StudyStoryBeatBlockValue(block)).single() as StoryBeat.Block

        assertEquals(emptyList<StoryBlockStop>(), beat.stops)
        assertNull(beat.nextKind)
    }

    @Test
    fun aWayOnThisBuildDoesNotKnowIsNotOffered() {
        val next =
            StudyStoryBeatNextLevel(
                id = "next",
                kind = StudyStoryBeatNextLevel.Kind.NEXT_LEVEL,
                offer = unknownValue<NextLevelOffer>("NextLevelOffer"),
            )
        assertNoScreen(StudyStoryBeat.StudyStoryBeatNextLevelValue(next))
    }

    @Test
    fun whatCompletedAStageAndHowItsReminderComesChangeNothingShown() {
        assertEquals(
            beats(StudyStoryBeat.StudyStoryBeatStageWonValue(knownValue<StudyStoryBeatStageWon>("StudyStoryBeatStageWon.by"))),
            beats(StudyStoryBeat.StudyStoryBeatStageWonValue(unknownValue<StudyStoryBeatStageWon>("StudyStoryBeatStageWon.by"))),
        )
        assertEquals(
            beats(StudyStoryBeat.StudyStoryBeatWeekValue(knownValue<StudyStoryBeatWeek>("StudyStoryBeatWeek.reminder.channel"))),
            beats(StudyStoryBeat.StudyStoryBeatWeekValue(unknownValue<StudyStoryBeatWeek>("StudyStoryBeatWeek.reminder.channel"))),
        )
        assertEquals(
            earnedBeats(Earned("block", week = knownValue<StudyWeekBeat>("StudyWeekBeat.reminder.channel"))),
            earnedBeats(Earned("block", week = unknownValue<StudyWeekBeat>("StudyWeekBeat.reminder.channel"))),
        )
        assertEquals(
            knownValue<CompletedLanguageConversation>("CompletedLanguageConversation.stageWon.by").ending(),
            unknownValue<CompletedLanguageConversation>("CompletedLanguageConversation.stageWon.by").ending(),
        )
    }

    @Test
    fun aBlockThatCompletedAMissionThisBuildDoesNotKnowCelebratesNone() {
        fun missions(block: StudyBlockCompletion) = block.storyBeats(StoryTask.Practice).filterIsInstance<StoryBeat.Missions>()

        assertEquals(1, missions(knownValue("StudyBlockCompletion.completedMissions")).size)
        assertEquals(0, missions(unknownValue("StudyBlockCompletion.completedMissions")).size)
    }

    private fun assertNoScreen(beat: StudyStoryBeat) = assertEquals(emptyList<StoryBeat>(), beats(beat))

    private fun beats(beat: StudyStoryBeat): List<StoryBeat> =
        StudyCompletionStory(
            beats = listOf(beat),
            completionId = UUID(0, 1),
            version = StudyCompletionStory.Version.entries.first(),
        ).beats()
}
