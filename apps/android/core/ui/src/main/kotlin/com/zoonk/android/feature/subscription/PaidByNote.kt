package com.zoonk.android.feature.subscription

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.OnFirstLine
import com.zoonk.android.ui.components.glyphInk
import com.zoonk.android.ui.components.glyphScale

/** Main's `PaidByNote`: who pays for what somebody learns alone, and that it's still only theirs. */
@Composable
fun PaidByNote(
    company: String,
    modifier: Modifier = Modifier,
) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val style = MaterialTheme.typography.bodyMedium

    Row(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
        OnFirstLine(style) {
            Icon(
                painterResource(R.drawable.ic_lock),
                contentDescription = null,
                modifier = Modifier.glyphInk(R.drawable.ic_lock).size(16.dp * glyphScale()),
                tint = muted,
            )
        }
        Text(stringResource(R.string.subscription_paid_by, company), color = muted, style = style)
    }
}
