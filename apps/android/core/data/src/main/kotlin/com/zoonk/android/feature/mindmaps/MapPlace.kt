package com.zoonk.android.feature.mindmaps

import kotlinx.serialization.Serializable

/** A map by what it is, not where it sits in a deck: a chapter's, or one of its lessons'. */
@Serializable
data class MapPlace(
    val chapterId: String,
    val lessonId: String? = null,
) {
    /** The route's `start`: the chapter's id, then the lesson's after a slash. */
    val start: String get() = listOfNotNull(chapterId, lessonId).joinToString("/")

    companion object {
        fun of(start: String?): MapPlace? {
            val parts = start?.split("/")?.filter { it.isNotEmpty() } ?: return null
            return parts.firstOrNull()?.let { MapPlace(it, parts.getOrNull(1)) }
        }
    }
}
