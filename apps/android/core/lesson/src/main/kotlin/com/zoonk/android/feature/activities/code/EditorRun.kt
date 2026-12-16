package com.zoonk.android.feature.activities.code

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue

/**
 * One run at a time of code the learner keeps editing, as main's `useEditorRun`. Run it in the screen's
 * `rememberCoroutineScope()`, so leaving the screen drops the result; a run on our servers is held by [CodeRunModel]
 * instead, which tells it [showResult].
 */
@Stable
class EditorRun(
    stale: Boolean = false,
    shownCode: String? = null,
) {
    var shownCode = shownCode
        private set

    var isRunning by mutableStateOf(false)
        private set

    var isStale by mutableStateOf(stale)
        private set

    fun edit(code: String): Boolean {
        isStale = shownCode != code
        return !isStale
    }

    fun start(): Boolean {
        if (isRunning) return false
        isRunning = true
        return true
    }

    fun showResult(
        ran: String,
        current: String,
    ): Boolean {
        shownCode = ran
        return edit(current)
    }

    fun finish() {
        isRunning = false
    }

    fun clearResult() {
        shownCode = null
        isStale = false
    }

    companion object {
        val Saver =
            listSaver<EditorRun, Any?>(
                save = { listOf(it.isStale, it.shownCode) },
                restore = { EditorRun(stale = it[0] as Boolean, shownCode = it[1] as String?) },
            )
    }
}

@Composable
fun rememberEditorRun(): EditorRun = rememberSaveable(saver = EditorRun.Saver) { EditorRun() }
