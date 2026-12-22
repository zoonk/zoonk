package com.zoonk.android.feature.activities.play

import com.zoonk.android.feature.activities.listening.ListenTarget
import com.zoonk.android.feature.activities.listening.ListenerEvent
import com.zoonk.api.models.PlayMark
import kotlin.math.min
import kotlin.math.roundToInt

/** A step that waits to be played. A miss is never shown: enough of them bring help, then let it pass. */
internal class WaitingPhase(
    private val context: PlayContext,
    private val step: PlayStep.Sounded,
    /** Set when the last step asked for this same sound: one that began before this is still that one. */
    private val notBefore: Double,
    private val onDone: (PlayMark) -> Unit,
    private val onPause: () -> Unit,
) : PlayPhase {
    private val midis = step.midis(context.read.work.transpose ?: 0)
    private val missing = mutableListOf<List<Int>>()
    private var tries = 0
    private val since: Double
    private val quiet: QuietWait

    init {
        context.listenFor(step.target(context.read.work.transpose ?: 0))
        context.update { it.copy(step = context.marks.size) }

        // A singer has no key to press, so each note is sung after the app plays it.
        if (context.set.drawing == PlaySet.Drawing.Voice) context.show(midis)

        since = if (context.read.isSounding) context.soundsUntil else context.now
        quiet = QuietWait(context.limits, since)
    }

    override fun hear(
        at: Double,
        events: List<HeardEvent>,
        midi: Double?,
    ) {
        for (heard in events) {
            quiet.heard(heard.at)
            outcomeOf(heard)?.let { return onDone(it) }
        }

        if (tries >= context.limits.help.hintAfterTries) {
            val hint = step.hintFor(missing)
            if (hint != context.read.hint) context.update { it.copy(hint = hint) }
        }
    }

    private fun outcomeOf(heard: HeardEvent): PlayMark? {
        val isMatch = heard.event.isMatch(context.limits) ?: return null
        if (heard.at < notBefore) return null
        if (isMatch) return PlayMark.HEARD
        if (heard.at - since < SETTLE_MS) return null

        tries += 1
        missing += (heard.event as? ListenerEvent.Chord)?.check?.missing.orEmpty()
        return PlayMark.HELPED.takeIf { tries >= context.limits.help.passAfterTries }
    }

    override fun tick(at: Double) {
        when (quiet.next(at)) {
            QuietWait.Ask.Pause -> onPause()
            QuietWait.Ask.Show -> context.show(midis)
            null -> Unit
        }
    }

    private companion object {
        /** What still rings, or a hand on its way, isn't a try at the new step. */
        const val SETTLE_MS = 600
    }
}

/** A part that keeps time: the music goes on, and each step is heard in its own moment or not. */
internal class TimedPhase(
    private val context: PlayContext,
    part: PlayPart,
    private val onDone: () -> Unit,
) : PlayPhase {
    private val isAlong = context.read.work.isAlong
    private val transpose = context.read.work.transpose ?: 0
    private val steps = part.sequence
    private val before = context.marks
    private val from = before.size
    private val timeline = PlayTimeline.of(part, from, context.now, context.limits.earlyMs)
    private val heard = mutableSetOf<Int>()
    private val started = mutableSetOf<Int>()
    private var open = from

    init {
        val since = context.now
        listenTo(steps[from])
        context.update { it.copy(step = from, timeline = timeline) }
        timeline.clicks.forEach { context.sound.click(it - since) }

        if (isAlong) {
            playAll(since)
        } else {
            context.soundUntil(min((timeline.clicks.lastOrNull() ?: since) + PlayContext.RING_MS, timeline.firstAt - OPEN_MS))
        }
    }

    /** A rest asks for nothing, so the chord before it can still get its answer. */
    private fun listenTo(step: PlayStep) {
        val target = step.target(transpose) ?: return
        context.listenFor(if (target is ListenTarget.Chord) target.copy(inTime = true) else target)
    }

    private fun playAll(since: Double) {
        context.sound.play(
            (from until steps.size)
                .filter { steps[it] is PlayStep.Sounded }
                .map { PlayNote(timeline.starts[it] - since, steps[it].beats * timeline.beatMs, steps[it].midis(transpose)) },
        )
    }

    override fun hear(
        at: Double,
        events: List<HeardEvent>,
        midi: Double?,
    ) {
        val now = openAt(at)

        for (each in events) {
            when (each.event.isMatch(context.limits)) {
                null -> started += openAt(each.at)

                // A chord's answer can come once the next one is already due.
                true -> heard += if (each.event is ListenerEvent.Chord) openAt(each.at) else now

                false -> Unit
            }
        }

        // The listener won't name a note struck again while it still rings, so its start and pitch say it.
        if (midi != null && now in started && steps[now].hasPitch(midi, transpose)) heard += now
    }

    override fun tick(at: Double) {
        val isOver = at >= timeline.endsAt + if (isAlong) 0 else TAIL_MS
        context.setMarks(before + marksAt(at, isOver))

        if (isOver) {
            onDone()
            return
        }

        if (openAt(at) != open) {
            open = openAt(at)
            listenTo(steps[open])
        }

        val step = timeline.stepAt(at, timeline.shows)
        if (step != context.read.step) context.update { it.copy(step = step) }
    }

    private fun openAt(at: Double) = timeline.stepAt(at, timeline.opens)

    /** When a step can't be heard anymore. */
    private fun closesAt(index: Int): Double {
        val next = (if (isAlong) timeline.starts else timeline.opens).getOrElse(index + 1) { Double.POSITIVE_INFINITY }
        return if (!isAlong && steps[index] is PlayStep.Chord) next + CHORD_VERDICT_MS else next
    }

    /** Up to the first step that isn't heard and still could be. */
    private fun marksAt(
        at: Double,
        isOver: Boolean,
    ): List<PlayMark> = (from until steps.size).takeWhile { isOver || it in heard || at >= closesAt(it) }.map(::markOf)

    private fun markOf(index: Int): PlayMark =
        when {
            steps[index] is PlayStep.Rest -> PlayMark.REST
            isAlong -> PlayMark.ALONG
            index in heard -> PlayMark.HEARD
            else -> PlayMark.MISSED
        }

    private companion object {
        /** The microphone opens at least this long before the first note, however fast the count was. */
        const val OPEN_MS = 60

        /** The last note gets this long to be heard. */
        const val TAIL_MS = 400

        /** A chord is judged this long after it's strummed, so it's not marked as missed sooner. */
        const val CHORD_VERDICT_MS = 650
    }
}

internal class TuningPhase(
    private val context: PlayContext,
    private val strings: List<Int>,
    private val onPause: () -> Unit,
    private val onTuned: () -> Unit,
) : PlayPhase {
    private val tuning = Tuning(strings, context.limits.inTuneCents, context.now)
    private var quiet = QuietWait(context.limits, context.now)

    init {
        context.listenFor(null)
        context.update { it.copy(stage = PlayStage.Tuning, tuning = tuning.view) }
    }

    override fun hear(
        at: Double,
        events: List<HeardEvent>,
        midi: Double?,
    ) {
        val before = tuning.view
        val view = tuning.read(midi, at)
        if (midi != null) quiet.heard(at)
        if (view == before) return
        if (view.current != before.current) quiet = QuietWait(context.limits, at)
        context.update { it.copy(tuning = view) }
        if (view.isDone) onTuned()
    }

    override fun tick(at: Double) {
        when (quiet.next(at)) {
            QuietWait.Ask.Pause -> onPause()
            QuietWait.Ask.Show -> context.show(listOf(strings[tuning.view.current]))
            null -> Unit
        }
    }
}

/** Takes a set's key from the first note the learner holds, whichever is comfortable. */
internal class HummingPhase(
    private val context: PlayContext,
    private val onHummed: () -> Unit,
    private val onPause: () -> Unit,
) : PlayPhase {
    private val quiet = QuietWait(context.limits, context.now)
    private var since: Double? = null

    init {
        context.listenFor(null)
        context.update { it.copy(stage = PlayStage.Humming) }
    }

    override fun hear(
        at: Double,
        events: List<HeardEvent>,
        midi: Double?,
    ) {
        if (midi == null) {
            since = null
            if (context.read.hummed > 0) context.update { it.copy(hummed = 0f) }
            return
        }

        quiet.heard(at)
        val held = at - (since ?: at.also { since = it })

        if (held >= HOLD_MS) {
            context.update { it.copy(work = it.work.copy(transpose = midi.roundToInt() - context.part.tonicMidi)) }
            onHummed()
        } else {
            context.update { it.copy(hummed = (held / HOLD_MS).toFloat()) }
        }
    }

    override fun tick(at: Double) {
        if (quiet.next(at) == QuietWait.Ask.Pause) onPause()
    }

    private companion object {
        const val HOLD_MS = 700
    }
}
