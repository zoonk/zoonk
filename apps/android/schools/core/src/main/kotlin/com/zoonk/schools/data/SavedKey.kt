package com.zoonk.schools.data

import androidx.lifecycle.SavedStateHandle
import java.util.UUID

/**
 * The key of what somebody last sent from a page, kept beside its words. The school may have had it all along, so sent again as it was
 * it's the same thing and not another, after a lost answer and after Android closed the app in the middle.
 */
class SavedKey(
    private val handle: SavedStateHandle,
) {
    /** [what] is all of it. */
    fun of(what: Any): UUID {
        val said = what.toString()
        val known = handle.get<String>(KEY)?.takeIf { handle.get<String>(SAID) == said }
        return known?.let(UUID::fromString) ?: UUID.randomUUID().also {
            handle[SAID] = said
            handle[KEY] = it.toString()
        }
    }

    /** The school has it, so the same words after this are said again. */
    fun forget() {
        handle.remove<String>(SAID)
        handle.remove<String>(KEY)
    }

    private companion object {
        const val KEY = "sentKey"
        const val SAID = "sentWhat"
    }
}
