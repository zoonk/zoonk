package com.zoonk.android.feature.activities.play

import com.zoonk.android.feature.activities.music.MusicAudio
import com.zoonk.android.feature.activities.music.MusicClick
import com.zoonk.android.feature.activities.music.MusicClock
import com.zoonk.android.feature.activities.music.MusicInstrument
import com.zoonk.android.feature.activities.music.MusicSound
import com.zoonk.android.feature.activities.music.ScheduledClick
import com.zoonk.api.models.InstrumentId
import kotlin.math.max

/** The instrument's demo sound: struck, plucked, or held for whatever is bowed, blown or sung. */
internal class InstrumentSound(
    set: PlaySet,
    private val audio: MusicAudio,
) : PlaySound {
    private val voice =
        when {
            set.instrument == InstrumentId.ACCORDION -> MusicInstrument.Held
            set.drawing == PlaySet.Drawing.Keys -> MusicInstrument.Piano
            (set.drawing as? PlaySet.Drawing.Neck)?.hasFrets == true -> MusicInstrument.Guitar
            else -> MusicInstrument.Held
        }

    override fun click(inMs: Double) {
        audio.click(listOf(ScheduledClick(MusicClick.Beat, MusicClock.now() + inMs / MS)))
    }

    override fun play(notes: List<PlayNote>): Double {
        val soonest = audio.soonestHeardTime() ?: return 0.0
        val now = MusicClock.now()
        val earliest = soonest + SCHEDULE_AHEAD - now

        audio.play(
            notes.flatMap { note ->
                val at = max(earliest, note.inMs / MS)
                val lasts = note.lastsMs / MS * if (voice == MusicInstrument.Held) HELD_SHARE else 1.0
                note.midis.mapIndexed { index, midi -> MusicSound(at + index * STRUM_SECONDS, midi, lasts) }
            },
            voice,
            from = now,
        )

        return notes.firstOrNull()?.let { max(0.0, earliest * MS - it.inMs) } ?: 0.0
    }

    override fun stop() = audio.stop()

    private companion object {
        const val MS = 1000.0
        const val SCHEDULE_AHEAD = 0.03

        /** A chord sounds as one stroke across the strings, not as a block. */
        const val STRUM_SECONDS = 0.02

        /** A held note stops just before the next, so the same one twice is heard twice. */
        const val HELD_SHARE = 0.9
    }
}
