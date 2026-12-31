package com.zoonk.android.feature.speaking

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.conversation.inLanguage
import com.zoonk.android.feature.conversation.taskActivity
import com.zoonk.android.feature.conversation.taskMinutes
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LinkText
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.NOTICE_PADDING
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.SpeakingPaper
import com.zoonk.api.models.SpeakingPaperTask
import java.util.UUID

@Composable
fun SpeakingPaperSection(
    paper: SpeakingPaper,
    goalId: UUID,
    open: (AppRoute) -> Unit,
    openWeb: (String) -> Unit,
    modifier: Modifier = Modifier,
    title: String? = null,
) {
    Column(modifier) {
        Column(Modifier.padding(bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            SectionHeader(title ?: stringResource(R.string.speaking_exam), detail = if (title == null) paper.title else null)
            if (paper.access == SpeakingPaper.Access.CALLS_PAUSED) CallsPaused()
        }
        paper.tasks.forEachIndexed { index, task ->
            if (index > 0) HorizontalDivider()
            TaskRow(task, number = index + 1, language = paper.language) {
                open(AppRoute.Call("examSpeaking", goalId.toString(), task = task.key))
            }
        }
        val official = stringResource(R.string.speaking_official_format)
        LinkText(
            buildAnnotatedString {
                withLink(
                    LinkAnnotation.Clickable(
                        tag = "official-format",
                        styles = TextLinkStyles(SpanStyle(fontWeight = FontWeight.Medium)),
                    ) { openWeb(paper.source) },
                ) { append(official) }
            },
            Modifier.padding(top = 16.dp),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
        )
    }
}

/** Main's paused-calls notice, the same for everyone. */
@Composable
fun CallsPaused(modifier: Modifier = Modifier) {
    OutlinedCard(modifier.fillMaxWidth()) {
        Row(Modifier.padding(NOTICE_PADDING), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Icon(painterResource(R.drawable.ic_pause_circle), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(stringResource(R.string.conversation_paused_title), style = MaterialTheme.typography.titleSmall)
                Text(
                    stringResource(R.string.conversation_paused),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}

@Composable
private fun TaskRow(
    task: SpeakingPaperTask,
    number: Int,
    language: String,
    onClick: () -> Unit,
) {
    val asks = taskActivity(task.activity, task.name)
    ListRow(
        headline = { if (asks == task.name) Text(inLanguage(asks, language)) else Text(asks) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        onClick = onClick,
        leading = {
            Text(
                formatNumber(number.toDouble(), currentLocale()),
                style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
            )
        },
        leadingIsGlyph = false,
        meta = { Text(taskMinutes(task.minutes.min, task.minutes.max)) },
    )
}

@Composable
fun SpeakingPracticeRow(
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
) {
    ListRow(
        headline = { Text(stringResource(R.string.navigation_speaking)) },
        modifier = modifier,
        onClick = onOpen,
        leading = { MarkIcon(R.drawable.ic_mic) },
    )
}
