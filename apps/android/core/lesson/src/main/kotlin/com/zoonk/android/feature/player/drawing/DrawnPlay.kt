package com.zoonk.android.feature.player.drawing

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.player.engine.DrawnWork
import com.zoonk.android.ui.components.FeedbackTone
import kotlin.math.roundToLong

/** What came out of a watch or a try, in the bar. */
@Immutable
data class DrawnResult(
    val word: String,
    val line: String,
    val tone: FeedbackTone,
)

/**
 * A watch or a try as it's played: a press, a move or [elapsed] time each give the next one. It waits [waitMillis] before going on by
 * itself, which starts over with each new [turn].
 */
@Immutable
sealed interface DrawnPlay {
    val screen: DrawnScreen.Played
    val show: DrawingShow
    val result: DrawnResult?
    val turn: Int

    /** Nothing can be pressed while it plays. */
    val isBusy: Boolean
    val canReplay: Boolean

    /** Whether a finger can move it now. */
    val canMove: Boolean

    /** The ids of the drawing's words to highlight. */
    val marks: List<String>

    /** Null while it waits for the learner. [still] when they turned animations off, so there's nothing to watch. */
    fun waitMillis(still: Boolean): Long?

    /** What the lesson keeps of it, once there's something to keep. */
    val work: DrawnWork?

    fun press(): DrawnPlay

    fun replay(): DrawnPlay

    fun move(place: Int): DrawnPlay

    fun elapsed(): DrawnPlay

    companion object {
        /** [work] is what they did before leaving the screen, and one they've passed is done, whatever is left of it. */
        fun of(
            screen: DrawnScreen.Played,
            work: DrawnWork?,
            isPast: Boolean,
        ): DrawnPlay =
            when (screen) {
                is DrawnScreen.Watch -> WatchPlay.of(screen, isSeen = isPast || work != null)
                is DrawnScreen.Try -> TryPlay.of(screen, work, isPast)
            }
    }
}

internal enum class WatchStage { Start, Changed, Running, After }

@Immutable
internal data class WatchPlay(
    override val screen: DrawnScreen.Watch,
    private val stage: WatchStage,
    private val isSeen: Boolean,
    private val pace: Float,
    override val turn: Int,
) : DrawnPlay {
    private val filmMillis get() = screen.drawing.places[screen.place].filmMillis
    private val changes get() = screen.start != screen.place

    override val isBusy get() = stage != WatchStage.After && turn > 0

    override val show
        get() =
            DrawingShow(
                place = if (stage == WatchStage.Start) screen.start else screen.place,
                run =
                    when (stage) {
                        WatchStage.Start, WatchStage.Changed -> DrawingRun.Idle
                        WatchStage.Running -> DrawingRun.Running
                        WatchStage.After -> DrawingRun.Done
                    },
                pace = pace,
                plays = if (stage == WatchStage.Running) turn else 0,
            )

    override val result
        get() =
            if (isSeen) DrawnResult(screen.content.word.sentenceStart(), screen.content.after, FeedbackTone.Neutral) else null

    override val canReplay get() = isSeen
    override val canMove get() = false

    override val marks
        get() =
            when (stage) {
                WatchStage.Start -> screen.content.marks
                WatchStage.After -> screen.content.marks + screen.content.afterMarks
                else -> emptyList()
            }

    override fun waitMillis(still: Boolean): Long? =
        when {
            !isBusy -> null
            still -> AT_ONCE
            stage == WatchStage.Start -> BACK_AT_START
            stage == WatchStage.Running -> ((filmMillis + FILM_SETTLES) * pace).roundToLong()
            filmMillis == 0 -> (REST * pace).roundToLong()
            changes -> (CHANGE * pace).roundToLong()
            else -> AT_ONCE
        }

    override val work get() = if (isSeen) DrawnWork(screen.place) else null

    override fun press(): DrawnPlay =
        if (isBusy) {
            this
        } else if (isSeen) {
            replay()
        } else {
            copy(stage = WatchStage.Changed, turn = turn + 1)
        }

    /** Whoever asks to see it again missed something, so it goes slower, and first back to how it was. */
    override fun replay(): DrawnPlay = if (isBusy || !isSeen) this else copy(stage = WatchStage.Start, pace = SLOWER, turn = turn + 1)

    override fun move(place: Int): DrawnPlay = this

    override fun elapsed(): DrawnPlay =
        if (!isBusy) {
            this
        } else {
            when (stage) {
                WatchStage.Start -> copy(stage = WatchStage.Changed, turn = turn + 1)
                WatchStage.Changed if filmMillis > 0 -> copy(stage = WatchStage.Running, turn = turn + 1)
                else -> copy(stage = WatchStage.After, isSeen = true, turn = turn + 1)
            }
        }

    companion object {
        fun of(
            screen: DrawnScreen.Watch,
            isSeen: Boolean,
        ) = WatchPlay(screen, if (isSeen) WatchStage.After else WatchStage.Start, isSeen, pace = 1f, turn = 0)
    }
}

internal enum class TryStage { Setting, Running, HalfMade, Answered, Replaying }

@Immutable
internal data class TryPlay(
    override val screen: DrawnScreen.Try,
    private val place: Int,
    private val stage: TryStage,
    private val isDone: Boolean,
    override val turn: Int,
) : DrawnPlay {
    private val press get() = screen.press
    private val filmMillis get() = screen.drawing.places[place].filmMillis
    private val isAnswered get() = stage == TryStage.Answered || stage == TryStage.Replaying

    override val isBusy get() = stage == TryStage.Replaying || (stage == TryStage.Running && press != null)

    override val show
        get() =
            DrawingShow(
                place = place,
                run =
                    when (stage) {
                        TryStage.Setting, TryStage.HalfMade -> DrawingRun.Idle
                        TryStage.Running, TryStage.Replaying -> DrawingRun.Running
                        TryStage.Answered -> DrawingRun.Done
                    },
                pace = if (stage == TryStage.Replaying) SLOWER else 1f,
                plays = if (stage == TryStage.Running || stage == TryStage.Replaying) turn else 0,
            )

    override val result: DrawnResult?
        get() {
            if (!isAnswered) return null
            val answer = screen.answerAt(place) ?: return null
            val tone =
                when {
                    screen.content.surprise == true -> FeedbackTone.Neutral
                    screen.isDoneAt(place) -> FeedbackTone.Right
                    else -> FeedbackTone.Almost
                }
            return DrawnResult(answer.word.sentenceStart(), answer.line, tone)
        }

    override val canReplay get() = isAnswered && filmMillis > 0 && press != null
    override val canMove get() = !isDone && !screen.isShown && !isBusy
    override val marks get() = emptyList<String>()

    override fun waitMillis(still: Boolean): Long? =
        when (stage) {
            TryStage.Running -> if (still) AT_ONCE else holdMillis
            TryStage.Replaying -> if (still) AT_ONCE else (holdMillis * SLOWER).roundToLong()
            TryStage.HalfMade -> LOST
            TryStage.Setting, TryStage.Answered -> null
        }

    /** Time to see what came out before reading about it. */
    private val holdMillis: Long
        get() = (if (filmMillis > 0) filmMillis + FILM_SETTLES else SLIDE_SETTLES) + ANSWER_WAITS

    override val work get() = DrawnWork(place, isTried = isAnswered)

    override fun press(): DrawnPlay = if (isBusy || isDone || press == null) this else copy(stage = TryStage.Running, turn = turn + 1)

    override fun replay(): DrawnPlay = if (isBusy || !canReplay) this else copy(stage = TryStage.Replaying, turn = turn + 1)

    /** With a button, a new move hasn't been tried yet, so the last answer leaves with it. */
    override fun move(place: Int): DrawnPlay =
        if (!canMove || place == this.place) {
            this
        } else {
            copy(place = place, stage = if (press == null) TryStage.Running else TryStage.Setting, turn = turn + 1)
        }

    override fun elapsed(): DrawnPlay =
        when (stage) {
            TryStage.Running if isHalfMade -> copy(stage = TryStage.HalfMade, turn = turn + 1)
            TryStage.Running, TryStage.HalfMade -> copy(stage = TryStage.Answered, isDone = screen.isDoneAt(place), turn = turn + 1)
            TryStage.Replaying -> copy(stage = TryStage.Answered, turn = turn + 1)
            TryStage.Setting, TryStage.Answered -> this
        }

    /** A try of more than one touch says nothing until it's whole, unless they stop half way, when they may be lost. */
    private val isHalfMade get() = press == null && screen.drawing.places[place].half == true && !screen.isDoneAt(place)

    companion object {
        fun of(
            screen: DrawnScreen.Try,
            work: DrawnWork?,
            isPast: Boolean,
        ): TryPlay {
            val places = screen.drawing.places.indices
            val left = work?.takeIf { it.place in places }
            val place = left?.place ?: if (isPast) screen.answered else screen.start
            val isTried = isPast || left?.isTried == true
            return TryPlay(
                screen,
                place,
                if (isTried) TryStage.Answered else TryStage.Setting,
                isDone = isPast || (isTried && screen.isDoneAt(place)),
                turn = 0,
            )
        }

        /** Where a try they passed ended, when this device doesn't know what they did. */
        private val DrawnScreen.Try.answered: Int
            get() =
                if (isShown || start.toLong() in content.works.places) {
                    start
                } else {
                    content.works.places
                        .first()
                        .toInt()
                }
    }
}

private fun String.sentenceStart() = replaceFirstChar { it.titlecase() }

private const val SLOWER = 1.8f
private const val BACK_AT_START = 420L
private const val CHANGE = 480
private const val REST = 620
private const val AT_ONCE = 60L
private const val FILM_SETTLES = 60
private const val SLIDE_SETTLES = 360
private const val ANSWER_WAITS = 250L
private const val LOST = 7_000L
