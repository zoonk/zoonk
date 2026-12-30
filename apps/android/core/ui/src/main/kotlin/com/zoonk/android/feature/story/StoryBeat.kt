package com.zoonk.android.feature.story

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.missions.current
import com.zoonk.android.feature.missions.known
import com.zoonk.android.feature.plan.PathStageView
import com.zoonk.android.feature.plan.toView
import com.zoonk.android.feature.session.StopKind
import com.zoonk.android.feature.session.StopStatus
import com.zoonk.android.feature.session.stopStatus
import com.zoonk.android.feature.session.toDayMission
import com.zoonk.android.feature.session.toNextLevel
import com.zoonk.android.feature.session.toStopKind
import com.zoonk.android.feature.today.StudiedDay
import com.zoonk.android.feature.today.StudiedWeek
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.android.ui.components.AnswerMark
import com.zoonk.android.ui.components.Belt
import com.zoonk.api.models.CompletedLanguageConversation
import com.zoonk.api.models.CompletedLanguageConversationStageWonNext
import com.zoonk.api.models.FinishedChapter
import com.zoonk.api.models.LibraryLessonCompletion
import com.zoonk.api.models.MistakePracticeFeedbackReachedLevel
import com.zoonk.api.models.OnboardingMissions
import com.zoonk.api.models.OwnedCertificateFacts
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.StudyCompletionStory
import com.zoonk.api.models.StudyMission
import com.zoonk.api.models.StudyMissionMoment
import com.zoonk.api.models.StudyStoryBeat
import com.zoonk.api.models.StudyStoryBeatBlock
import com.zoonk.api.models.StudyStoryBeatDone
import com.zoonk.api.models.StudyStoryBeatDuelOutcome
import com.zoonk.api.models.StudyStoryBeatMilestone
import com.zoonk.api.models.StudyStoryBeatStageWon
import com.zoonk.api.models.StudyStoryStop
import com.zoonk.api.models.StudyStoryWonStage
import com.zoonk.api.models.StudyWeekBeat
import java.util.UUID
import kotlin.time.Instant
import com.zoonk.android.feature.session.NextLevel as GoalNextLevel
import com.zoonk.api.models.Milestone as ApiMilestone

enum class StoryTask { Learn, Review, Practice, Produce, Checkpoint }

@Immutable
sealed interface StoryBeat {
    val id: String

    data class Done(
        override val id: String,
        val task: StoryTask,
        val brainPower: Long,
        val correct: Int,
        val total: Int,
        val netScore: Long? = null,
        val marks: List<AnswerMark>? = null,
        val mistakesFixed: Int = 0,
        /** The stage the activity belongs to, as it stands after it; null outside a goal's path. */
        val stage: PathStageView? = null,
        /** The stage's lessons done before this activity. */
        val stageBefore: Int = 0,
        /** The review was one the learner asked for when lessons felt too hard. */
        val easier: Boolean = false,
    ) : StoryBeat {
        /** A lesson that moved its stage on shows the stage. */
        val movedStage: Boolean get() = stage != null && stage.lessonsDone > stageBefore
    }

    data class DuelOutcome(
        override val id: String,
        val won: Boolean,
        val correct: Int,
        val answered: Int,
        val passMark: Int,
        val brainPower: Long,
        val badge: Boolean,
        /** The challenges won once this win counted; null in a story told before they were counted. */
        val wins: Long? = null,
        /** The stage this win completed; null for a loss and for one already over. */
        val completes: WonPathStage? = null,
    ) : StoryBeat

    data class Level(
        override val id: String,
        val belt: Belt,
        val level: Int,
        val brainPower: Long,
    ) : StoryBeat

    data class Energy(
        override val id: String,
        val reached: Long,
        val before: Double? = null,
        val after: Double? = null,
    ) : StoryBeat

    data class Missions(
        override val id: String,
        val offered: List<StudyMission>,
        val completed: List<StudyMission.Kind>,
    ) : StoryBeat

    data class Milestone(
        override val id: String,
        val milestoneId: UUID,
        val kind: MilestoneKind,
        val key: String,
        val shownAt: Instant?,
        val beltStartBrainPower: Long? = null,
    ) : StoryBeat {
        val belt: Belt? get() = Belt.fromKey(key).takeIf { kind == MilestoneKind.Belt }
        val glasses: BuddyGlasses? get() = BuddyGlasses.entries.firstOrNull { it.key == key }.takeIf { kind == MilestoneKind.Glasses }
    }

    data class Certificate(
        override val id: String,
        val facts: OwnedCertificateFacts,
        val shownAt: Instant?,
    ) : StoryBeat {
        val code: String get() = facts.code
    }

    /** The chapter a result finished, where the result carries no story of its block. */
    data class Chapter(
        override val id: String,
        val title: String,
    ) : StoryBeat

    /** The day's first finished activity closes its ring. */
    data class Week(
        override val id: String,
        val week: StudiedWeek,
        val reminder: StoryReminder? = null,
    ) : StoryBeat

    data class Block(
        override val id: String,
        /** Null for a long task. */
        val title: String?,
        val stops: List<StoryBlockStop>,
        val lessonsDone: Int,
        val brainPower: Long,
        val nextKind: StopKind?,
    ) : StoryBeat

    /** A stage of the plan completed by a practice, a call or its last lesson; a fight's win has its own showdown. */
    data class StageWon(
        override val id: String,
        val stage: WonPathStage,
    ) : StoryBeat

    data class NextLevel(
        override val id: String,
        val offer: GoalNextLevel,
    ) : StoryBeat

    /** A whole onboarding mission finished by the press that ended its last step, and the mission that follows it. */
    data class MissionDone(
        override val id: String,
        val mission: String,
        val total: Int,
        val next: String?,
        val nextSteps: Int,
    ) : StoryBeat
}

@Immutable
data class WonPathStage(
    val number: Long,
    val lessonsDone: Int,
    val brainPower: Long,
    val next: NextPathStage?,
)

/** The stage after a completed one: its number, its first chapter still to study and how many lessons it holds. */
@Immutable
data class NextPathStage(
    val number: Long,
    val title: String,
    val lessons: Int,
)

private fun CompletedLanguageConversationStageWonNext.toNext() = NextPathStage(number, title, lessons.toInt())

private fun StudyStoryWonStage.toWon() = WonPathStage(number, lessonsDone.toInt(), brainPower, next?.toNext())

/** The one time a learner is asked for a daily reminder: when they just studied ([time], `HH:mm`) in [timeZone]. */
@Immutable
data class StoryReminder(
    val time: String,
    val timeZone: String,
)

@Immutable
data class StoryBlockStop(
    val kind: StopKind,
    val status: StopStatus,
)

enum class MilestoneKind { Belt, BuddyStage, Glasses }

val StoryBeat.screen: String
    get() =
        when (this) {
            is StoryBeat.Done -> "done"
            is StoryBeat.DuelOutcome -> "duelOutcome"
            is StoryBeat.Level -> "level"
            is StoryBeat.Energy -> "energy"
            is StoryBeat.Missions -> "missions"
            is StoryBeat.Milestone -> "milestone"
            is StoryBeat.Certificate -> "certificate"
            is StoryBeat.Chapter -> "chapter"
            is StoryBeat.Week -> "week"
            is StoryBeat.Block -> "block"
            is StoryBeat.StageWon -> "stageWon"
            is StoryBeat.NextLevel -> "nextLevel"
            is StoryBeat.MissionDone -> "missionDone"
        }

val StoryBeat.sound: SoundCue
    get() =
        when (this) {
            is StoryBeat.Done -> SoundCue.Done
            is StoryBeat.DuelOutcome -> if (won) SoundCue.Shatter else SoundCue.Encore
            is StoryBeat.Level, is StoryBeat.Chapter, is StoryBeat.Block, is StoryBeat.StageWon, is StoryBeat.NextLevel -> SoundCue.Level
            is StoryBeat.Energy, is StoryBeat.Missions, is StoryBeat.Week, is StoryBeat.MissionDone -> SoundCue.Mission
            is StoryBeat.Milestone, is StoryBeat.Certificate -> SoundCue.Fanfare
        }

internal val StoryBeat.unseen: Boolean
    get() =
        when (this) {
            is StoryBeat.Milestone -> shownAt == null
            is StoryBeat.Certificate -> shownAt == null
            else -> false
        }

/** A new belt's screen already shows its first level, so that level gets no screen of its own. */
fun shownBeats(beats: List<StoryBeat>): List<StoryBeat> =
    beats.filterNot { beat ->
        beat is StoryBeat.Level &&
            beats.any { it is StoryBeat.Milestone && it.kind == MilestoneKind.Belt && it.belt == beat.belt }
    }

/** Core's story as the app draws it; a beat this app doesn't know yet gets no screen. */
fun StudyCompletionStory.beats(): List<StoryBeat> = beats.mapNotNull { it.toBeat() }

private fun StudyStoryBeat.toBeat(): StoryBeat? =
    when (this) {
        is StudyStoryBeat.StudyStoryBeatDoneValue -> {
            value.toBeat()
        }

        is StudyStoryBeat.StudyStoryBeatDuelOutcomeValue -> {
            value.toBeat()
        }

        is StudyStoryBeat.StudyStoryBeatLevelValue -> {
            Belt.fromKey(value.color.value)?.let { StoryBeat.Level(value.id, it, value.level.toInt(), value.brainPower) }
        }

        is StudyStoryBeat.StudyStoryBeatEnergyValue -> {
            StoryBeat.Energy(value.id, value.reached, value.change?.before, value.change?.after)
        }

        is StudyStoryBeat.StudyStoryBeatMissionsValue -> {
            StoryBeat
                .Missions(value.id, value.offered.known(), value.completed.mapNotNull { kind -> missionKind(kind.value) })
                .takeIf { it.completed.isNotEmpty() }
        }

        is StudyStoryBeat.StudyStoryBeatMilestoneValue -> {
            value.toBeat()
        }

        is StudyStoryBeat.StudyStoryBeatCertificateValue -> {
            StoryBeat.Certificate(value.id, value.certificate, value.shownAt)
        }

        is StudyStoryBeat.StudyStoryBeatWeekValue -> {
            StoryBeat.Week(
                value.id,
                StudiedWeek(value.days.map { StudiedDay(it.date, it.studied) }, value.today),
                value.reminder?.let { StoryReminder(it.time, it.timeZone) },
            )
        }

        is StudyStoryBeat.StudyStoryBeatBlockValue -> {
            value.toBeat()
        }

        is StudyStoryBeat.StudyStoryBeatStageWonValue -> {
            value.toBeat()
        }

        is StudyStoryBeat.StudyStoryBeatNextLevelValue -> {
            value.offer.toNextLevel()?.let { StoryBeat.NextLevel(value.id, it) }
        }

        is StudyStoryBeat.StudyStoryBeatUnknownValue -> {
            null
        }
    }

private fun StudyStoryStop.toBlockStop(): StoryBlockStop? {
    return StoryBlockStop(kind.toStopKind() ?: return null, stopStatus(status.value) ?: return null)
}

private fun StudyStoryBeatBlock.toBeat(): StoryBeat.Block =
    StoryBeat.Block(
        id = id,
        title = title,
        stops = stops.mapNotNull { it.toBlockStop() },
        lessonsDone = lessonsDone.toInt(),
        brainPower = brainPower,
        nextKind = nextKind?.toStopKind(),
    )

private fun StudyStoryBeatStageWon.toBeat() = StoryBeat.StageWon(id, WonPathStage(number, lessonsDone.toInt(), brainPower, next?.toNext()))

fun CompletedLanguageConversation.ending(): StoryBeat? {
    stageWon?.let { return StoryBeat.StageWon(it.id, WonPathStage(it.number, it.lessonsDone.toInt(), it.brainPower, it.next?.toNext())) }
    return finishedBlock?.let { block ->
        StoryBeat.Block(
            id = block.id,
            title = block.title,
            stops = block.stops.mapNotNull { it.toBlockStop() },
            lessonsDone = block.lessonsDone.toInt(),
            brainPower = block.brainPower,
            nextKind = block.nextKind?.toStopKind(),
        )
    }
}

private fun StudyStoryBeatDone.toBeat(): StoryBeat.Done? {
    val task =
        when (taskKind) {
            StudyStoryBeatDone.TaskKind.LEARN -> StoryTask.Learn
            StudyStoryBeatDone.TaskKind.REVIEW -> StoryTask.Review
            StudyStoryBeatDone.TaskKind.PRACTICE -> StoryTask.Practice
            StudyStoryBeatDone.TaskKind.PRODUCE -> StoryTask.Produce
            StudyStoryBeatDone.TaskKind.CHECKPOINT -> StoryTask.Checkpoint
            else -> return null
        }
    return StoryBeat.Done(
        id = id,
        task = task,
        brainPower = brainPower,
        correct = correct.toInt(),
        total = total.toInt(),
        netScore = netScore,
        marks =
            marks?.mapNotNull { mark ->
                when (mark) {
                    StudyStoryBeatDone.Marks.RIGHT -> AnswerMark.Right
                    StudyStoryBeatDone.Marks.WRONG -> AnswerMark.Wrong
                    StudyStoryBeatDone.Marks.PARTIAL -> AnswerMark.Almost
                    StudyStoryBeatDone.Marks.SKIPPED -> AnswerMark.Done
                    else -> null
                }
            },
        mistakesFixed = mistakesFixed?.toInt() ?: 0,
        stage = stage?.toView(),
        stageBefore = stage?.before?.toInt() ?: 0,
        easier = easier == true,
    )
}

private fun StudyStoryBeatDuelOutcome.toBeat(): StoryBeat.DuelOutcome? {
    // An outcome this app doesn't know is neither a win nor a loss, so its screen is left out.
    if (outcome == StudyStoryBeatDuelOutcome.Outcome.UNKNOWN_DEFAULT_OPEN_API) return null
    return StoryBeat.DuelOutcome(
        id = id,
        won = outcome == StudyStoryBeatDuelOutcome.Outcome.WON,
        correct = correct.toInt(),
        answered = answered.toInt(),
        passMark = passMark.toInt(),
        brainPower = brainPower,
        badge = badgeId != null,
        wins = wins,
        completes = completes?.toWon(),
    )
}

private fun StudyStoryBeatMilestone.toBeat(): StoryBeat.Milestone? =
    milestoneKind(milestoneKind.value)?.let { StoryBeat.Milestone(id, milestoneId, it, key, shownAt, beltStartBrainPower) }

private fun milestoneKind(value: String): MilestoneKind? =
    when (value) {
        "belt" -> MilestoneKind.Belt
        "buddyStage" -> MilestoneKind.BuddyStage
        "glasses" -> MilestoneKind.Glasses
        else -> null
    }

private fun missionKind(value: String): StudyMission.Kind? =
    StudyMission.Kind.entries.firstOrNull { it.value == value && it != StudyMission.Kind.UNKNOWN_DEFAULT_OPEN_API }

/** A mission this app doesn't know has no name or mark to draw. */
private fun List<StudyMission>.known() = filter { it.toDayMission() != null }

@Immutable
class Earned(
    val id: String,
    val ceremony: ApiMilestone? = null,
    val certificates: List<OwnedCertificateFacts> = emptyList(),
    val finishedChapter: FinishedChapter? = null,
    val level: MistakePracticeFeedbackReachedLevel? = null,
    val energy: Long? = null,
    val missions: StoryBeat.Missions? = null,
    val week: StudyWeekBeat? = null,
    /** The block or the stage a call completed. */
    val ending: StoryBeat? = null,
)

fun earnedMissions(
    id: String,
    offered: List<StudyMission>,
    completed: List<String>,
): StoryBeat.Missions? =
    StoryBeat
        .Missions("missions:$id", offered.known(), completed.mapNotNull(::missionKind))
        .takeIf { it.completed.isNotEmpty() }

private fun StudyWeekBeat.toBeat() =
    StoryBeat.Week(
        id,
        StudiedWeek(days.map { StudiedDay(it.date, it.studied) }, today),
        reminder?.let { StoryReminder(it.time, it.timeZone) },
    )

private fun Earned.awardBeats(): List<StoryBeat> =
    buildList {
        week?.let { add(it.toBeat()) }
        level?.let { reached ->
            Belt.fromKey(reached.color.value)?.let { add(StoryBeat.Level("level:$id", it, reached.level.toInt(), reached.brainPower)) }
        }
        energy?.let { add(StoryBeat.Energy("energy:$id", it)) }
        missions?.let(::add)
        ceremony?.let { milestone ->
            milestoneKind(milestone.kind.value)?.let {
                add(
                    StoryBeat.Milestone(
                        "milestone:${milestone.id}",
                        milestone.id,
                        it,
                        milestone.key,
                        milestone.shownAt,
                        milestone.beltStartBrainPower,
                    ),
                )
            }
        }
        certificates.forEach { add(StoryBeat.Certificate("certificate:${it.code}", it, it.shownAt)) }
        finishedChapter?.let { add(StoryBeat.Chapter("chapter:$id:${it.chapterId}", it.title)) }
        ending?.let(::add)
    }

fun earnedBeats(earned: Earned): List<StoryBeat> = shownBeats(earned.awardBeats())

fun storyBeats(
    story: StudyCompletionStory?,
    done: StoryBeat.Done,
    earned: Earned,
): List<StoryBeat> = shownBeats(story?.beats() ?: (listOf(done) + earned.awardBeats()))

fun StudyBlockCompletion.storyBeats(
    task: StoryTask,
    correct: Int = this.correct.toInt(),
    total: Int = this.total.toInt(),
    finished: FinishedChapter? = finishedChapter,
    fallback: StudyCompletionStory? = null,
): List<StoryBeat> {
    val id = blockId.toString()
    val beats =
        storyBeats(
            story ?: fallback,
            StoryBeat.Done("done:$id", task, brainPower, correct, total, netScore),
            Earned(
                id = id,
                ceremony = ceremony,
                certificates = certificates,
                finishedChapter = finished,
                level = reached.level,
                energy = reached.energy,
                missions = earnedMissions(id, missions, completedMissions.map { it.value }),
            ),
        )
    return withMissionsDone(beats, onboardingMissions.doneBeats(id))
}

fun LibraryLessonCompletion.storyBeats(
    lessonId: String,
    correct: Int,
    total: Int,
): List<StoryBeat> {
    studyBlock?.let { block ->
        return block.storyBeats(
            StoryTask.Learn,
            correct = correct,
            total = total,
            finished = block.finishedChapter ?: finishedChapter,
            fallback = story,
        )
    }
    return withMissionsDone(
        storyBeats(
            story,
            StoryBeat.Done("done:$lessonId", StoryTask.Learn, brainPower, correct, total),
            Earned(
                id = lessonId,
                ceremony = ceremony,
                certificates = certificates,
                finishedChapter = finishedChapter,
                level = reached.level,
                energy = reached.energy,
            ),
        ),
        onboardingMissions.doneBeats(lessonId),
    )
}

/**
 * The onboarding missions a write finished ([OnboardingMissions.finished]), one screen each, with the mission Today's
 * row goes on to ([current]). Only a write's own answer names them, so a read never plays one.
 */
fun OnboardingMissions?.doneBeats(id: String): List<StoryBeat.MissionDone> {
    val missions = this?.known() ?: return emptyList()
    return missions.finished.mapNotNull { finished ->
        val done = missions.missions.find { it.key.value == finished.value } ?: return@mapNotNull null
        val next = missions.current
        StoryBeat.MissionDone(
            "missionDone:$id:${finished.value}",
            finished.value,
            done.total.toInt(),
            next?.key?.value,
            next?.total?.toInt() ?: 0,
        )
    }
}

/** [beats] with the missions a write finished where a day's missions go: after the result, the week, a level and Energy. */
fun withMissionsDone(
    beats: List<StoryBeat>,
    missions: List<StoryBeat.MissionDone>,
): List<StoryBeat> {
    if (missions.isEmpty()) return beats
    val at =
        beats.indexOfLast {
            it is StoryBeat.Done || it is StoryBeat.DuelOutcome || it is StoryBeat.Week || it is StoryBeat.Level ||
                it is StoryBeat.Energy ||
                it is StoryBeat.Missions
        } +
            1
    return beats.take(at) + missions + beats.drop(at)
}

fun StudyMissionMoment.storyMissions(id: String): StoryBeat.Missions? = earnedMissions(id, missions, completed.map { it.value })
