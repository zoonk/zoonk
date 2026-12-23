package com.zoonk.android.feature.activities.play

import com.zoonk.api.models.PlayMark
import com.zoonk.api.models.PlayedPart
import com.zoonk.api.models.PlayedSet
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json

/** What an unfinished set keeps, to open again where it was, here or in the learner's web and iPhone lessons. */
@Serializable
data class PlayWork(
    val isAlong: Boolean = false,
    /** The set was listened to at some point, so Play along took over from it. */
    val listened: Boolean = false,
    /** One list per part, in the order its steps are played. */
    val marks: List<List<PlayMark>>,
    val part: Int = 0,
    /** Semitones from the written key to the one the learner hummed; null until they do. */
    val transpose: Int? = null,
) {
    val isStarted: Boolean get() = listened || isAlong

    fun encode(): String = format.encodeToString(serializer(), this)

    companion object {
        /** Where a practice's draft keeps the set. */
        const val KEY = "set"

        /** The web and the iPhone refuse work without every field. */
        private val format = Json { encodeDefaults = true }

        fun start(set: PlaySet) = PlayWork(marks = set.parts.map { emptyList() })

        /** Null when there's none, or it's of another set. */
        fun decode(
            saved: String?,
            set: PlaySet,
        ): PlayWork? =
            try {
                saved?.let { format.decodeFromString(serializer(), it) }?.takeIf { it.fits(set) }
            } catch (_: SerializationException) {
                null
            }
    }
}

/** A lesson corrected since may have fewer steps than the work kept from it. */
fun PlayWork.fits(set: PlaySet): Boolean =
    marks.size == set.parts.size && part in set.parts.indices && marks.indices.all { marks[it].size <= set.parts[it].sequence.size }

/** The set was played to its end, whether or not its answer was sent. */
internal fun PlayWork.isFinished(set: PlaySet): Boolean = marks.indices.all { marks[it].size == set.parts[it].sequence.size }

fun PlayWork.toPlayedSet(set: PlaySet): PlayedSet =
    PlayedSet(
        listened = listened,
        parts = set.parts.mapIndexed { index, part -> PlayedPart(key = part.key, marks = marks[index], tempo = part.tempo.toLong()) },
    )
