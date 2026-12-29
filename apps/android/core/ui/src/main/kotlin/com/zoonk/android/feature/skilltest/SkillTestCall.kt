package com.zoonk.android.feature.skilltest

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import com.zoonk.android.ui.scaffold.TaskExitConfirmation
import com.zoonk.api.models.LanguageConversation

class SkillTestCallScreen(
    val bar: @Composable () -> Unit,
    /** The call's own time, once it's answered; null keeps the sitting's. */
    val secondsLeft: Long? = null,
    /** The way out while the call goes on; null leaves the sitting as anywhere else in it. */
    val leaving: Leaving? = null,
    val note: (@Composable () -> Unit)? = null,
    /** Whoever is on the line, in the middle of what's left of the page. */
    val character: (@Composable () -> Unit)? = null,
    val content: @Composable ColumnScope.() -> Unit,
) {
    class Leaving(
        val onLeave: () -> Unit,
        /** Null leaves at once: nothing was said yet. */
        val asks: TaskExitConfirmation?,
    )
}

/**
 * The talk of a language's test, which the calls' feature runs inside the sitting's [frame]: who's calling and what about, then
 * the call alone, with no transcript, no phrases and nothing to type in.
 */
class SkillTestCall(
    val conversation: LanguageConversation,
    /** The last call ended with nothing said. */
    val isSilent: Boolean,
    /** The time running out no longer ends anything: a call that started is heard out. */
    val onStart: () -> Unit,
    /** It failed or dropped, which stops the sitting's clock when it was our doing. */
    val onStopped: () -> Unit,
    /** False when no call of theirs ever went live. */
    val onEnded: (wasLive: Boolean) -> Unit,
    val frame: @Composable (SkillTestCallScreen) -> Unit,
)
