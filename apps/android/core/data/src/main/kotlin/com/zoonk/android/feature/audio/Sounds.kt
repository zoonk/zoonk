package com.zoonk.android.feature.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.SoundPool
import android.os.Build
import android.os.SystemClock
import android.view.HapticFeedbackConstants
import android.view.View
import java.util.concurrent.ConcurrentHashMap
import kotlin.random.Random

enum class SoundHaptic { Heavy, Light, Rigid, Selection, Soft, Success }

data class SoundHapticStep(
    val atMillis: Int,
    val kind: SoundHaptic,
)

/**
 * Main's `playSound`: the same files, each once with its haptic, through the platform's short-sound
 * player. They play as sonification, which the ringer and Do Not Disturb mute, without taking audio
 * focus, so other apps' audio keeps playing under them. While the app speaks or records, the sound
 * is dropped. A sound never overlaps itself. Call it on the main thread.
 */
class Sounds(
    context: Context,
    private val speech: SpeechPlayer,
) {
    private val context = context.applicationContext
    private val audio = context.getSystemService(AudioManager::class.java)
    private val pool =
        SoundPool
            .Builder()
            .setMaxStreams(MAX_STREAMS)
            .setAudioAttributes(
                AudioAttributes
                    .Builder()
                    .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build(),
            ).build()
    private val ids = mutableMapOf<SoundCue, Int>()
    private val loaded = ConcurrentHashMap.newKeySet<Int>()
    private val playingUntil = mutableMapOf<SoundCue, Long>()

    init {
        pool.setOnLoadCompleteListener { _, id, status -> if (status == 0) loaded += id }
    }

    /** Reads the files a screen can play before its moments come; a sound still loading is dropped, never played late. */
    fun preload(cues: Collection<SoundCue>) {
        cues.forEach(::id)
    }

    /** [silent] is the learner's Sounds setting turned off: the haptic, which follows the device's own setting, still plays. */
    fun play(
        cue: SoundCue,
        view: View,
        silent: Boolean = false,
    ) {
        feel(cue.haptics, view)

        val now = SystemClock.uptimeMillis()
        val id = id(cue)

        if (silent || appAudioPlaying() || (playingUntil[cue] ?: 0) > now || id !in loaded) return

        pool.play(id, 1f, 1f, 1, 0, 1f + Random.nextFloat() * 2 * cue.variation - cue.variation)
        playingUntil[cue] = now + cue.lengthMillis
    }

    private fun id(cue: SoundCue): Int = ids.getOrPut(cue) { pool.load(context, cue.resource, 1) }

    private fun appAudioPlaying(): Boolean {
        val state = speech.playback.value?.state
        return state == SpeechState.Playing || state == SpeechState.Loading || audio?.activeRecordingConfigurations?.isNotEmpty() == true
    }

    private fun feel(
        steps: List<SoundHapticStep>,
        view: View,
    ) {
        steps.forEach { step ->
            val constant = step.kind.constant()

            if (step.atMillis == 0) {
                view.performHapticFeedback(constant)
            } else {
                view.postDelayed({ view.performHapticFeedback(constant) }, step.atMillis.toLong())
            }
        }
    }

    private fun SoundHaptic.constant(): Int =
        when (this) {
            SoundHaptic.Heavy -> {
                HapticFeedbackConstants.LONG_PRESS
            }

            SoundHaptic.Light -> {
                HapticFeedbackConstants.CLOCK_TICK
            }

            SoundHaptic.Rigid -> {
                HapticFeedbackConstants.CONTEXT_CLICK
            }

            SoundHaptic.Selection -> {
                if (Build.VERSION.SDK_INT >=
                    Build.VERSION_CODES.UPSIDE_DOWN_CAKE
                ) {
                    HapticFeedbackConstants.SEGMENT_TICK
                } else {
                    HapticFeedbackConstants.CLOCK_TICK
                }
            }

            SoundHaptic.Soft -> {
                HapticFeedbackConstants.KEYBOARD_TAP
            }

            SoundHaptic.Success -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY
            }
        }

    private companion object {
        const val MAX_STREAMS = 4
    }
}
