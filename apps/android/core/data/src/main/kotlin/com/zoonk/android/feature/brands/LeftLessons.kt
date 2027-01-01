package com.zoonk.android.feature.brands

import android.content.SharedPreferences
import androidx.core.content.edit
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import java.util.UUID
import kotlin.time.Duration.Companion.days
import kotlin.time.Duration.Companion.milliseconds

/** The screen someone was on, with what they answered up to it. */
@Serializable
data class LeftPlace(
    val stepId: String,
    val picks: Map<String, String> = emptyMap(),
    val sorted: Map<String, Map<String, String>> = emptyMap(),
    val answered: List<String> = emptyList(),
)

@Serializable
private data class Left(
    val at: Long,
    val place: LeftPlace,
)

/** Where someone left each lesson of companies' pages (main's `left-lessons`). Only this device knows, whoever is signed in. */
class LeftLessons(
    private val preferences: SharedPreferences,
    private val now: () -> Long = System::currentTimeMillis,
) {
    fun read(lessonId: UUID): LeftPlace? = read(preferences.getString(lessonId.toString(), null))

    fun keep(
        lessonId: UUID,
        place: LeftPlace,
    ) = preferences.edit {
        preferences.all.forEach { (id, left) -> if (read(left as? String) == null) remove(id) }
        putString(lessonId.toString(), Json.encodeToString(Left(now(), place)))
    }

    fun forget(lessonId: UUID) = preferences.edit { remove(lessonId.toString()) }

    private fun read(kept: String?): LeftPlace? {
        val left =
            try {
                kept?.let { Json.decodeFromString<Left>(it) }
            } catch (_: SerializationException) {
                null
            }
        return left?.takeIf { (now() - it.at).milliseconds < KEPT }?.place
    }

    companion object {
        const val FILE = "left-page-lessons"

        /** Long enough to come back to a course, and not to what someone forgot they started. */
        private val KEPT = 30.days
    }
}
