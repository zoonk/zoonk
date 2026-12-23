package com.zoonk.android.feature.activities.play

import android.content.res.Resources
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalResources
import com.zoonk.android.R
import com.zoonk.android.feature.activities.music.MusicLabels
import com.zoonk.android.feature.activities.music.rememberMusicLabels
import com.zoonk.api.models.PlayDrawingHolesHolesInner
import com.zoonk.api.models.PlayDrawingHolesHolesInner.Finger
import com.zoonk.api.models.PlayDrawingHolesHolesInner.Hand

/** What a set's steps are called, on the screen and out loud. */
@Stable
internal class PlayWords(
    private val drawing: PlaySet.Drawing,
    private val labels: MusicLabels,
    private val resources: Resources,
) {
    /** The note or chord as the learner reads it: "Em", "D", or the syllable they sing. */
    fun name(step: PlayStep): String =
        when (step) {
            is PlayStep.Rest -> ""
            is PlayStep.Chord -> labels.chordSymbol(step.root, step.quality)
            is PlayStep.Note -> if (step.position is Position.Height) labels.sung(step.written) else labels.display(step.written)
        }

    /** On the screen and out loud. */
    fun string(open: OpenString): String = labels.stringName(open.written)

    /** The same name in full words, for a screen reader. */
    fun spokenName(step: PlayStep): String =
        when {
            step is PlayStep.Chord -> labels.chord(step.root, step.quality)
            step is PlayStep.Note && step.position !is Position.Height -> labels.spoken(step.written)
            else -> name(step)
        }

    fun spoken(step: PlayStep.Sounded): String = listOf(spokenName(step), position(step)).filter { it.isNotEmpty() }.joinToString(". ")

    /**
     * Where the hands go, in words: what a learner who can't see the drawing hears. Empty when this build can't name a finger
     * of it, since the rest alone would be another position.
     */
    private fun position(step: PlayStep.Sounded): String =
        when (val position = step.position) {
            is Position.Neck -> {
                position.strings
                    .mapIndexedNotNull { string, press -> press?.let { onString(position.strings.size - string, it) } }
                    .joinToString(". ")
            }

            is Position.Keys -> {
                allNamed(position.keys.zip(step.names).map { (key, name) -> onKey(key, labels.spoken(name)) }, ". ")
            }

            is Position.Valves -> {
                if (position.pressed.isEmpty()) {
                    resources.getString(R.string.activities_play_no_valves)
                } else {
                    resources.getQuantityString(
                        R.plurals.activities_play_valves,
                        position.pressed.size,
                        position.pressed.joinToString(", "),
                    )
                }
            }

            is Position.Slide -> {
                resources.getString(R.string.activities_play_slide, position.place.toString())
            }

            is Position.Holes -> {
                val holes = (drawing as? PlaySet.Drawing.Holes)?.holes.orEmpty().filter { it.id in position.closed }
                if (holes.isEmpty()) resources.getString(R.string.activities_play_no_fingers) else allNamed(holes.map(::onHole), ", ")
            }

            is Position.Height -> {
                ""
            }
        }

    private fun allNamed(
        words: List<String?>,
        separator: String,
    ): String = if (null in words) "" else words.joinToString(separator)

    private fun onKey(
        key: Position.Key,
        name: String,
    ): String? {
        val isLeft = (key.hand ?: return null) == Position.Hand.Left
        val finger =
            key.finger
                ?: return resources.getString(if (isLeft) R.string.activities_play_left_hand else R.string.activities_play_right_hand)
        return resources.getString(if (isLeft) R.string.activities_play_key_left else R.string.activities_play_key_right, name, "$finger")
    }

    /** Players number the strings from the thinnest. */
    private fun onString(
        string: Int,
        press: Position.Press,
    ): String {
        val finger = press.finger?.toString().orEmpty()
        return when {
            press.fret == 0 -> {
                resources.getString(R.string.activities_play_string_open, "$string")
            }

            (drawing as? PlaySet.Drawing.Neck)?.hasFrets == true -> {
                resources.getString(R.string.activities_play_string_fret, "$string", "${press.fret}", finger)
            }

            else -> {
                resources.getString(R.string.activities_play_string_finger, "$string", finger)
            }
        }
    }

    private fun onHole(hole: PlayDrawingHolesHolesInner): String? {
        if (hole.shape == PlayDrawingHolesHolesInner.Shape.HALF) return resources.getString(R.string.activities_play_half_hole)
        if (hole.hand == Hand.UNKNOWN_DEFAULT_OPEN_API) return null
        val isLeft = hole.hand == Hand.LEFT
        val word =
            when (hole.finger) {
                Finger.THUMB -> if (isLeft) R.string.activities_play_left_thumb else R.string.activities_play_right_thumb
                Finger.INDEX -> if (isLeft) R.string.activities_play_left_index else R.string.activities_play_right_index
                Finger.MIDDLE -> if (isLeft) R.string.activities_play_left_middle else R.string.activities_play_right_middle
                Finger.RING -> if (isLeft) R.string.activities_play_left_ring else R.string.activities_play_right_ring
                Finger.LITTLE -> if (isLeft) R.string.activities_play_left_little else R.string.activities_play_right_little
                Finger.UNKNOWN_DEFAULT_OPEN_API -> return null
            }
        return resources.getString(word)
    }
}

@Composable
internal fun rememberPlayWords(set: PlaySet): PlayWords {
    val labels = rememberMusicLabels()
    val resources = LocalResources.current
    return remember(set, labels, resources) { PlayWords(set.drawing, labels, resources) }
}
