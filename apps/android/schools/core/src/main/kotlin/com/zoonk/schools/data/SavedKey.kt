package com.zoonk.schools.data

import androidx.lifecycle.SavedStateHandle
import java.util.UUID

/**
 * The key of what somebody sends from a page. The school may have had it all along, so sent again as it was it's the same thing and not
 * another, after a lost answer and after Android closed the app in the middle. Made from the words, so Android keeps none of them for it.
 */
class SavedKey(
    private val handle: SavedStateHandle,
) {
    /** [what] is all of it. */
    fun of(what: Any): UUID {
        val since = handle.get<String>(SINCE) ?: UUID.randomUUID().toString().also { handle[SINCE] = it }
        return UUID.nameUUIDFromBytes("$since $what".toByteArray())
    }

    /** The school has it, so the same words after this are said again. */
    fun forget() {
        handle.remove<String>(SINCE)
    }

    private companion object {
        const val SINCE = "sentSince"
    }
}
