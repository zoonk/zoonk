package com.zoonk.android.feature.home

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.window.core.layout.WindowSizeClass
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.TitleBuddy
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.spaceAfterSentence
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo

/** The page's title, under the buddy where [buddy] is given, wearing [expression]. */
@Composable
internal fun LearnPageHeader(
    title: String,
    buddy: BuddyLook? = null,
    expression: BuddyExpression? = null,
    allStages: (() -> Unit)? = null,
) {
    Column {
        buddy?.let { TitleBuddy(it, expression ?: it.everydayExpression) }
        PageTitleRow(title)
        allStages?.let { AllStagesLink(it) }
    }
}

/** What Learn is on, the stage or a new plan's lesson 1, with "All stages" across from it. */
@Composable
internal fun LearnHeading(
    title: String?,
    allStages: () -> Unit,
    subject: String? = null,
    underRoad: Boolean = false,
) {
    val wide = windowAdaptiveInfo().windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_EXPANDED_LOWER_BOUND)
    val type = MaterialTheme.typography
    val room = if (underRoad) PaddingValues(top = if (wide) 32.dp else 16.dp, bottom = 12.dp) else PaddingValues()
    HeadingRow(allStages, Modifier.padding(room)) { modifier ->
        FlowRow(
            modifier = modifier,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            title?.let {
                WholeWordsText(
                    it,
                    modifier = Modifier.semantics { heading() },
                    style = if (wide) type.titleLarge else type.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                )
                subject?.let { name -> Eyebrow(name, filled = true) }
            }
        }
    }
}

/** The way to every stage stays on the name's first line, however many lines the name takes. */
@Composable
private fun HeadingRow(
    allStages: () -> Unit,
    modifier: Modifier = Modifier,
    name: @Composable (Modifier) -> Unit,
) {
    if (LocalDensity.current.fontScale > 1.3f) {
        FlowRow(
            modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(8.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            name(Modifier.padding(end = 8.dp))
            AllStagesLink(allStages)
        }
    } else {
        Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            name(Modifier.weight(1f).alignByBaseline())
            AllStagesLink(allStages, Modifier.alignByBaseline())
        }
    }
}

/** A status, so one that changes while the learner is here is announced. */
@Composable
internal fun LearnStatusLine(
    @DrawableRes icon: Int?,
    sentence: String,
    clause: String?,
    modifier: Modifier = Modifier,
) {
    Column(modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite }) {
        HorizontalDivider()
        ListRow(
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            leading =
                icon?.let { symbol ->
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
                        },
                )
            },
        )
        HorizontalDivider()
    }
}
