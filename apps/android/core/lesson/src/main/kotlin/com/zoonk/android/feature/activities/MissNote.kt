package com.zoonk.android.feature.activities

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.questions.itemLine
import com.zoonk.android.ui.components.revealWhenShown
import com.zoonk.android.ui.richtext.FeedbackLine
import com.zoonk.android.ui.theme.ZoonkRadius

/** Main's `MissNote`: why a wrong try was wrong, brought into view above the bar for each new [miss]. */
@Composable
internal fun MissNote(
    explanation: String,
    miss: Any,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier
            .fillMaxWidth()
            .revealWhenShown(miss)
            .background(MaterialTheme.colorScheme.errorContainer, RoundedCornerShape(ZoonkRadius.xl))
            .semantics(mergeDescendants = true) {}
            .padding(horizontal = 14.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        LineMarker(MaterialTheme.typography.bodyMedium) {
            Icon(
                painterResource(R.drawable.ic_cancel),
                contentDescription = null,
                modifier = Modifier.size(16.dp),
                tint = MaterialTheme.colorScheme.error,
            )
        }
        NotQuite(explanation)
    }
}

@Composable
internal fun NotQuite(reason: String) =
    FeedbackLine(
        R.string.activities_solver_not_quite,
        itemLine(reason),
        label = SpanStyle(color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.SemiBold),
        style = MaterialTheme.typography.bodyMedium,
    )
