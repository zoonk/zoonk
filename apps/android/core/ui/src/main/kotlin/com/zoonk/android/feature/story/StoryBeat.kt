package com.zoonk.android.feature.story

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.android.ui.components.AnswerMark
import com.zoonk.android.ui.components.Belt
import com.zoonk.api.models.FinishedChapter
import com.zoonk.api.models.LibraryLessonCompletion
import com.zoonk.api.models.MistakePracticeFeedbackReachedLevel
import com.zoonk.api.models.OwnedCertificateFacts
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.StudyCompletionStory
import com.zoonk.api.models.StudyMission
import com.zoonk.api.models.StudyMissionMoment
import com.zoonk.api.models.StudyStoryBeat
import com.zoonk.api.models.StudyStoryBeatDone
import com.zoonk.api.models.StudyStoryBeatDuelOutcome
import com.zoonk.api.models.StudyStoryBeatMilestone
import java.util.UUID
import kotlin.time.Instant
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
        val seconds: Long? = null,
        val marks: List<AnswerMark>? = null,
        val mistakesFixed: Int = 0,
    ) : StoryBeat

    data class DuelOutcome(
        override val id: String,
        val won: Boolean,
        val correct: Int,
        val answered: Int,
        val passMark: Int,
        val brainPower: Long,
        val badge: Boolean,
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
    ) : StoryBeat

    data class Missions(
        override val id: String,
        val offered: List<StudyMission>,
        val completed: List<StudyMission.Kind>,
        val bonus: Long,
        val paid: Boolean,
    ) : StoryBeat {
        val everyDone: Boolean get() = paid && offered.all { it.status == StudyMission.Status.DONE }
    }

    data class Milestone(
        override val id: String,
        val milestoneId: UUID,
        val kind: MilestoneKind,
        val key: String,
        val shownAt: Instant?,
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

    data class Chapter(
        override val id: String,
        val chapterId: UUID,
        val title: String,
        val lessons: Int?,
    ) : StoryBeat
}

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
        }

val StoryBeat.sound: SoundCue
    get() =
        when (this) {
            is StoryBeat.Done -> SoundCue.Done
            is StoryBeat.DuelOutcome -> if (won) SoundCue.Shatter else SoundCue.Encore
            is StoryBeat.Level, is StoryBeat.Chapter -> SoundCue.Level
            is StoryBeat.Energy -> SoundCue.Mission
            is StoryBeat.Missions -> if (everyDone) SoundCue.Level else SoundCue.Mission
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
            StoryBeat.Energy(value.id, value.reached)
        }

        is StudyStoryBeat.StudyStoryBeatMissionsValue -> {
            StoryBeat.Missions(
                value.id,
                value.offered,
                value.completed.mapNotNull { kind -> missionKind(kind.value) },
                value.bonus.amount,
                value.bonus.paid,
            )
        }

        is StudyStoryBeat.StudyStoryBeatMilestoneValue -> {
            value.toBeat()
        }

        is StudyStoryBeat.StudyStoryBeatCertificateValue -> {
            StoryBeat.Certificate(value.id, value.certificate, value.shownAt)
        }

        is StudyStoryBeat.StudyStoryBeatChapterValue -> {
            StoryBeat.Chapter(value.id, value.chapterId, value.title, value.lessons?.toInt())
        }

        is StudyStoryBeat.StudyStoryBeatUnknownValue -> {
            null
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
        seconds = seconds,
        marks =
            marks?.mapNotNull { mark ->
                when (mark) {
                    StudyStoryBeatDone.Marks.RIGHT -> AnswerMark.Right
                    StudyStoryBeatDone.Marks.WRONG -> AnswerMark.Wrong
                    StudyStoryBeatDone.Marks.PARTIAL -> AnswerMark.Almost
                    else -> null
                }
            },
        mistakesFixed = mistakesFixed?.toInt() ?: 0,
    )
}

private fun StudyStoryBeatDuelOutcome.toBeat(): StoryBeat.DuelOutcome =
    StoryBeat.DuelOutcome(
        id = id,
        won = outcome == StudyStoryBeatDuelOutcome.Outcome.WON,
        correct = correct.toInt(),
        answered = answered.toInt(),
        passMark = passMark.toInt(),
        brainPower = brainPower,
        badge = badgeId != null,
    )

private fun StudyStoryBeatMilestone.toBeat(): StoryBeat.Milestone? =
    milestoneKind(milestoneKind.value)?.let { StoryBeat.Milestone(id, milestoneId, it, key, shownAt) }

private fun milestoneKind(value: String): MilestoneKind? =
    when (value) {
        "belt" -> MilestoneKind.Belt
        "buddyStage" -> MilestoneKind.BuddyStage
        "glasses" -> MilestoneKind.Glasses
        else -> null
    }

private fun missionKind(value: String): StudyMission.Kind? = StudyMission.Kind.entries.firstOrNull { it.value == value }

@Immutable
class Earned(
    val id: String,
    val ceremony: ApiMilestone? = null,
    val certificates: List<OwnedCertificateFacts> = emptyList(),
    val finishedChapter: FinishedChapter? = null,
    val level: MistakePracticeFeedbackReachedLevel? = null,
    val energy: Long? = null,
    val missions: StoryBeat.Missions? = null,
)

fun earnedMissions(
    id: String,
    offered: List<StudyMission>,
    completed: List<String>,
    bonus: Long,
    paid: Boolean,
): StoryBeat.Missions? =
    StoryBeat
        .Missions("missions:$id", offered, completed.mapNotNull(::missionKind), bonus, paid)
        .takeIf { it.completed.isNotEmpty() || paid }

private fun Earned.awardBeats(): List<StoryBeat> =
    buildList {
        level?.let { reached ->
            Belt.fromKey(reached.color.value)?.let { add(StoryBeat.Level("level:$id", it, reached.level.toInt(), 0)) }
        }
        energy?.let { add(StoryBeat.Energy("energy:$id", it)) }
        missions?.let(::add)
        ceremony?.let { milestone ->
            milestoneKind(milestone.kind.value)?.let {
                add(StoryBeat.Milestone("milestone:${milestone.id}", milestone.id, it, milestone.key, milestone.shownAt))
            }
        }
        certificates.forEach { add(StoryBeat.Certificate("certificate:${it.code}", it, it.shownAt)) }
        finishedChapter?.let { add(StoryBeat.Chapter("chapter:$id:${it.chapterId}", it.chapterId, it.title, null)) }
    }

/** The screens that follow a result with a page of its own (a mock's report, a call's stars, a test's score), which says what Done would. */
fun earnedBeats(earned: Earned): List<StoryBeat> = shownBeats(earned.awardBeats())

fun storyBeats(
    story: StudyCompletionStory?,
    done: StoryBeat.Done,
    earned: Earned,
): List<StoryBeat> = shownBeats(story?.beats() ?: (listOf(done) + earned.awardBeats()))

/** A session block's story; [seconds] is a lesson's own time. */
fun StudyBlockCompletion.storyBeats(
    task: StoryTask,
    seconds: Long? = null,
    correct: Int = this.correct.toInt(),
    total: Int = this.total.toInt(),
    finished: FinishedChapter? = finishedChapter,
    fallback: StudyCompletionStory? = null,
): List<StoryBeat> {
    val id = blockId.toString()
    return storyBeats(
        story ?: fallback,
        StoryBeat.Done("done:$id", task, brainPower, correct, total, netScore, seconds),
        Earned(
            id = id,
            ceremony = ceremony,
            certificates = certificates,
            finishedChapter = finished,
            level = reached.level,
            energy = reached.energy,
            missions = earnedMissions(id, missions, completedMissions.map { it.value }, fullMeal.bonus, fullMeal.paid),
        ),
    )
}

fun LibraryLessonCompletion.storyBeats(
    lessonId: String,
    correct: Int,
    total: Int,
): List<StoryBeat> {
    studyBlock?.let { block ->
        return block.storyBeats(
            StoryTask.Learn,
            seconds = seconds,
            correct = correct,
            total = total,
            finished = block.finishedChapter ?: finishedChapter,
            fallback = story,
        )
    }
    return storyBeats(
        story,
        StoryBeat.Done("done:$lessonId", StoryTask.Learn, brainPower, correct, total, seconds = seconds),
        Earned(
            id = lessonId,
            ceremony = ceremony,
            certificates = certificates,
            finishedChapter = finishedChapter,
            level = reached.level,
            energy = reached.energy,
        ),
    )
}

fun StudyMissionMoment.storyMissions(id: String): StoryBeat.Missions? =
    earnedMissions(
        id,
        missions,
        completed.map {
            it.value
        },
        fullMeal.bonus,
        fullMeal.paid,
    )
