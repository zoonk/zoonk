package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.onboarding.start.OnboardingHeading
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.glyphScale

/** The buddy the setup and the reveal draw beside their words. */
val LocalSetupBuddy = staticCompositionLocalOf<BuddyLook?> { null }

/**
 * A step's title, with [why] under it in the buddy's voice: why the question matters, or what the screen is for. A title
 * keeps 20dp over the buddy's sentence, a plain [description] its own 8dp.
 */
@Composable
fun StepHeading(
    title: String,
    description: String? = null,
    subject: String? = null,
    why: String? = null,
) {
    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            subject?.let { Eyebrow(it) }
            OnboardingHeading(title, description)
        }
        why?.let { BuddySays(it) }
    }
}

/**
 * One sentence from the buddy, its face beside it: the onboarding's own voice, never a speech bubble. Its face is as wide
 * as `GuideSteps`'s marks, so the steps under it line up with it.
 */
@Composable
fun BuddySays(
    text: String,
    modifier: Modifier = Modifier,
    buddy: BuddyLook = LocalSetupBuddy.current ?: BuddyLook(),
) {
    Row(
        modifier.semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(BUDDY_GAP),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Buddy(buddy, Modifier.size(BUDDY_FACE * glyphScale()), crop = BuddyCrop.Face)
        Text(text, Modifier.weight(1f), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
    }
}

internal val BUDDY_FACE: Dp = 44.dp
internal val BUDDY_GAP: Dp = 12.dp
