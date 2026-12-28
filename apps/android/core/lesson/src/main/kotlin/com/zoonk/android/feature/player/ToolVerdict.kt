package com.zoonk.android.feature.player

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ToolResult
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictHeader
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.labelCased
import com.zoonk.android.ui.richtext.RichText

/** What came out, and why, with a way to see it again at the end of its line. */
@Composable
fun ToolVerdict(result: ToolResult) {
    VerdictBar(result.tone, Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
        VerdictHeader(result.word?.labelCased(currentLocale()) ?: stringResource(R.string.player_verdict_incorrect)) {
            result.replay?.let { SeeAgain(enabled = !result.isReplaying, it) }
        }
        result.line?.takeIf { it.isNotBlank() }?.let { line ->
            val style = MaterialTheme.typography.bodyLarge.copy(color = MaterialTheme.colorScheme.onSurface)
            val modifier = Modifier.padding(top = 8.dp)
            if (line.spanStyles.isEmpty()) {
                RichText(line.text, modifier, style = style, marksTerms = true)
            } else {
                Text(line, modifier, style = style)
            }
        }
    }
}

@Composable
fun SeeAgain(
    enabled: Boolean,
    onClick: () -> Unit,
) {
    Icon(
        painterResource(R.drawable.ic_replay),
        contentDescription = stringResource(R.string.player_see_again),
        modifier = Modifier.clickable(enabled = enabled, role = Role.Button, onClick = onClick).size(REPLAY_ICON),
        tint = MaterialTheme.colorScheme.onSurface.copy(alpha = if (enabled) 1f else WAITING),
    )
}

private val REPLAY_ICON = 20.dp
private const val WAITING = 0.5f
