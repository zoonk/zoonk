package com.zoonk.android.feature.story

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.buddyName
import com.zoonk.android.ui.characters.look
import com.zoonk.api.models.LearnerSummaryBuddy
import com.zoonk.api.models.MistakePracticeFeedbackReachedLevel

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

data class ReachedFacts(
    val level: MistakePracticeFeedbackReachedLevel?,
    val energy: Long?,
)
