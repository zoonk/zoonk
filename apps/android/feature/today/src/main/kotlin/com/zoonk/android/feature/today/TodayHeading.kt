package com.zoonk.android.feature.today

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.TitleBuddy
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.spaceAfterSentence

/** The page's title, under the buddy where [buddy] is given, wearing [expression]. */
@Composable
internal fun TodayPageHeader(
    title: String,
    modifier: Modifier = Modifier,
    buddy: BuddyLook? = null,
    expression: BuddyExpression? = null,
) {
    Column(modifier) {
        buddy?.let { TitleBuddy(it, expression ?: it.everydayExpression) }
        PageTitleRow(title)
    }
}

/** The title alone, and in an exam's last 30 days or once it's over the one line it ever has under it. */
@Composable
internal fun TodayHeading(
    model: TodayModel,
    modifier: Modifier = Modifier,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        PageTitleRow(stringResource(R.string.today_title))
        examLine(model)?.let { line ->
            Text(
                line,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

@Composable
private fun examLine(model: TodayModel): String? {
    if (model.today.examOver) return stringResource(R.string.today_exam_over)
    val exam = model.read.next.exam ?: return null
    if (exam.daysLeft < FIRST_COUNTED_DAY) return null
    val words = if (exam.estimated) R.plurals.today_exam_in_days_estimate else R.plurals.today_exam_in_days
    return pluralStringResource(words, exam.daysLeft, exam.name, exam.daysLeft)
}

/** The exam's eve and its day have a notice of their own, which says the day. */
private const val FIRST_COUNTED_DAY = 2

/** A status, so one that changes while the learner is here is announced. */
@Composable
internal fun TodayStatusLine(
    @DrawableRes icon: Int?,
    sentence: String,
    clause: String?,
    modifier: Modifier = Modifier,
    leading: (@Composable () -> Unit)? = null,
    link: AnnotatedString? = null,
) {
    Column(modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite }) {
        HorizontalDivider()
        ListRow(
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            leading =
                leading ?: icon?.let { symbol ->
                    {
                        Icon(
                            painterResource(symbol),
                            contentDescription = null,
                            modifier = Modifier.size(20.dp),
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                },
            headline = {
                val muted = MaterialTheme.colorScheme.onSurfaceVariant
                Text(
                    text =
                        buildAnnotatedString {
                            append(sentence)
                            if (clause != null) {
                                append(spaceAfterSentence(sentence))
                                withStyle(SpanStyle(color = muted, fontWeight = FontWeight.Normal)) { append(clause) }
                            }
                            if (link != null) {
                                append(spaceAfterSentence(clause ?: sentence))
                                append(link)
                            }
                        },
                )
            },
        )
        HorizontalDivider()
    }
}
