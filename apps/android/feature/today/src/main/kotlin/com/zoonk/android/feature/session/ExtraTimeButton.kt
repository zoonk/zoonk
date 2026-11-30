package com.zoonk.android.feature.session

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import com.zoonk.android.R
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.api.models.StudyExtraTime

@Composable
internal fun ExtraTimeButton(
    extra: StudyExtraTime,
    onClick: () -> Unit,
    busy: Boolean,
    enabled: Boolean,
    failed: Boolean,
    modifier: Modifier = Modifier,
    size: ButtonSize = ButtonSize.Small,
    label: String? = null,
) {
    if (!extra.available) return

    Column {
        OutlinedButton(
            onClick = onClick,
            modifier = modifier,
            busy = busy,
            enabled = enabled,
            size = size,
            leadingIcon = { ButtonIcon(if (extra.maps == null) R.drawable.ic_play_arrow else R.drawable.ic_lan) },
        ) {
            Text(
                extra.maps?.let { mapReviewOffer(it) }
                    ?: label
                    ?: stringResource(R.string.today_study_more_minutes, formatNumber(extra.minutes.toDouble(), currentLocale())),
            )
        }
        if (failed) {
            Text(
                stringResource(R.string.today_save_failed),
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}
