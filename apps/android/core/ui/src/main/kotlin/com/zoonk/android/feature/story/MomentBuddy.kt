package com.zoonk.android.feature.story

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.buddyName
import com.zoonk.android.ui.characters.look
import com.zoonk.api.models.LearnerSummaryBuddy
import com.zoonk.api.models.MistakePracticeFeedbackReachedLevel

/** The learner's buddy as a story screen draws and names it. */
@Immutable
data class MomentBuddy(
    val look: BuddyLook,
    val name: String,
)

@Composable
@ReadOnlyComposable
fun LearnerSummaryBuddy?.momentBuddy(): MomentBuddy {
    val look = this?.look() ?: BuddyLook()
    return MomentBuddy(look, buddyName(look.kind, this?.name))
}

/** A new belt level and the tenth of Energy a run reached, each null when it reached none. */
data class ReachedFacts(
    val level: MistakePracticeFeedbackReachedLevel?,
    val energy: Long?,
)
