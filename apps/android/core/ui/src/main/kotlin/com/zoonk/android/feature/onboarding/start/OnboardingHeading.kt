package com.zoonk.android.feature.onboarding.start

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.scaffold.pageTitle

@Composable
fun OnboardingHeading(
    title: String,
    description: String? = null,
    announceDescription: Boolean = false,
    spokenTitle: String? = null,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        // Each step swaps the whole screen: naming it as a pane makes TalkBack say which one arrived.
        StepTitle(
            title,
            Modifier.pageTitle().semantics {
                paneTitle = spokenTitle ?: title
                spokenTitle?.let { contentDescription = it }
            },
        )
        if (description != null) {
            Text(
                text = description,
                modifier = if (announceDescription) Modifier.semantics { liveRegion = LiveRegionMode.Polite } else Modifier,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}
