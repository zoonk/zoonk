package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.onboarding.start.OnboardingHeading
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.Eyebrow

/** The buddy the setup and the reveal draw beside their words. */
val LocalSetupBuddy = staticCompositionLocalOf<BuddyLook?> { null }

@Composable
fun StepHeading(
    title: String,
    description: String? = null,
    subject: String? = null,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        subject?.let { Eyebrow(it) }
        OnboardingHeading(title, description)
    }
}
