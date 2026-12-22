package com.zoonk.android.feature.activities.play

import com.zoonk.api.models.PlayMark
import kotlin.math.max

/**
 * One hands-free set, from Start to its last note: main's `play-session.ts`. It holds no clock, microphone or speaker: [tick]
 * tells it time passed and [hear] what the listener read, both on the clock [now] gives, in milliseconds.
 */
class PlaySession(
    val set: PlaySet,
    sound: PlaySound,
    work: PlayWork,
    now: () -> Double,
    /** The learner is done with the tuner, in tune or not. */
    private val onTuned: () -> Unit = {},
) {
    private val context = PlayContext(set, sound, now, work)
    private var phase: PlayPhase? = null
    private var passedInRow = 0

    /** The last sound heard, so one that's held isn't taken for the same one asked again. */
    private var last: Pair<PlayStep, Double>? = null

    /** Compose state: a screen that reads it follows the set. */
    val snapshot: PlaySnapshot get() = context.read

    /** From the tap that starts it or goes on. With no [ear], the app plays and the learner joins in. */
    fun start(
        ear: PlayEar?,
        tunes: Boolean = false,
    ) {
        context.ear = ear
        passedInRow = 0
        context.update {
            it.copy(work = it.work.copy(isAlong = ear == null, listened = it.work.listened || ear != null), listensNext = false)
        }
        context.rewind()

        when {
            ear != null && tunes && set.strings != null -> tune()
            ear != null && set.drawing == PlaySet.Drawing.Voice && context.read.work.transpose == null -> hum()
            else -> goOn()
        }
    }

    fun hear(
        events: List<HeardEvent>,
        midi: Double?,
    ) {
        if (context.ear != null && !context.read.isSounding && !context.read.work.isAlong) phase?.hear(context.now, events, midi)
    }

    fun tick() {
        val at = context.now

        if (context.read.isSounding) {
            if (at < context.soundsUntil) return
            context.hush()
        }

        phase?.tick(at)
    }

    fun pause() {
        stop()
        deafen()
        context.rewind()
        context.update { it.copy(stage = PlayStage.Paused) }
    }

    fun playAlong() {
        deafen()
        context.update { it.copy(work = it.work.copy(isAlong = true), listensNext = false) }
        goOn()
    }

    fun tune() {
        val strings = set.strings ?: return
        if (context.ear == null) return
        stop()
        phase = TuningPhase(context, strings.map { it.midi }, ::pause, ::finishTuning)
    }

    /** Leaves the tuner for the set, tuned or not. */
    fun skipTuning() = finishTuning()

    private fun finishTuning() {
        onTuned()
        goOn()
    }

    private fun hum() {
        stop()
        phase = HummingPhase(context, onHummed = ::goOn, onPause = ::pause)
    }

    private fun stop() {
        phase = null
        context.settle()
    }

    private fun deafen() {
        context.ear = null
    }

    /** Goes to whatever comes after the marks so far. */
    private fun goOn() {
        stop()
        val part = context.part

        when (val step = part.sequence.getOrNull(context.marks.size)) {
            null -> {
                finishPart()
            }

            else -> {
                context.update { it.copy(stage = PlayStage.Playing) }

                when {
                    context.read.work.isAlong || part.keepsTime -> {
                        phase = TimedPhase(context, part, ::goOn)
                    }

                    step is PlayStep.Sounded -> {
                        phase = WaitingPhase(context, step, notBefore(step), { finishStep(step, it) }, ::pause)
                    }

                    else -> {
                        context.setMarks(context.marks + PlayMark.REST)
                        goOn()
                    }
                }
            }
        }
    }

    private fun notBefore(step: PlayStep): Double = last?.takeIf { it.first.asksTheSameAs(step) }?.let { it.second + SWELL_MS } ?: 0.0

    private fun finishStep(
        step: PlayStep,
        mark: PlayMark,
    ) {
        last = (step to context.now).takeIf { mark == PlayMark.HEARD }
        passedInRow = if (mark == PlayMark.HELPED) passedInRow + 1 else 0
        context.setMarks(context.marks + mark)
        if (passedInRow >= set.limits.help.switchAfterPassed) {
            context.update { it.copy(work = it.work.copy(isAlong = true), listensNext = true) }
        }
        goOn()
    }

    private fun finishPart() {
        val next = context.read.work.part + 1
        val listensAgain = context.read.listensNext

        if (next < set.parts.size) {
            passedInRow = 0
            context.update {
                it.copy(work = it.work.copy(isAlong = it.isAlongToTheEnd, part = next), step = 0, listensNext = false)
            }
            goOn()
            if (listensAgain) context.soundUntil(max(context.soundsUntil, context.now + PlayContext.RING_MS))
        } else {
            deafen()
            context.update { it.copy(stage = PlayStage.Done) }
        }
    }

    private companion object {
        /** A bowed, blown or sung note swells as it's held, and each swell sounds like a new one. */
        const val SWELL_MS = 300
    }
}
