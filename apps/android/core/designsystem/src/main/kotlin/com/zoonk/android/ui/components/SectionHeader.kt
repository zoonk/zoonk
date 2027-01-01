package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.theme.zoonkType

/** The page margin a row insets its content by; a header or line above rows takes it to share their edge. */
val LIST_ITEM_INSET = 16.dp

/** How far a section's title sits over what it names, on every screen: main's `PageSection` gap (`gap-3`). */
val SECTION_TITLE_GAP = 12.dp

/**
 * Main's `PageSection`: a block of a page under its [title], which a block that needs none leaves out (`null`). Rows that
 * reach past the title's edge pass its inset in [titleModifier]. A list that draws its rows lazily puts a [SectionHeader]
 * with [SECTION_TITLE_GAP] under it in an item of its own.
 */
@Composable
fun PageSection(
    title: String?,
    modifier: Modifier = Modifier,
    titleModifier: Modifier = Modifier,
    detail: String? = null,
    trailing: (@Composable () -> Unit)? = null,
    verticalArrangement: Arrangement.Vertical = Arrangement.Top,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(SECTION_TITLE_GAP)) {
        when {
            title == null -> Unit
            trailing != null -> SectionHeader(title, titleModifier, trailing)
            else -> SectionHeader(title, titleModifier, detail)
        }
        Column(verticalArrangement = verticalArrangement, content = content)
    }
}

@Composable
fun SectionHeader(
    title: String,
    modifier: Modifier = Modifier,
    detail: String? = null,
) {
    if (detail == null) {
        WholeWordsText(title, MaterialTheme.zoonkType.sectionTitle, modifier.semantics { heading() })
        return
    }

    FlowRow(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        WholeWordsText(title, MaterialTheme.zoonkType.sectionTitle, Modifier.padding(end = 12.dp).alignByBaseline().semantics { heading() })
        Text(
            detail,
            Modifier.alignByBaseline(),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.zoonkType.data,
        )
    }
}

/** Main's `PageSectionHeader` with something other than a short fact at its end, such as a legend or a button. */
@Composable
fun SectionHeader(
    title: String,
    modifier: Modifier = Modifier,
    trailing: @Composable () -> Unit,
) {
    HeadingRow(title, MaterialTheme.zoonkType.sectionTitle, modifier, Alignment.CenterVertically, trailing = { trailing() })
}

/** Main's `PageSectionLabel`: a quiet label naming a group inside a section, still a heading for TalkBack. */
@Composable
fun SectionLabel(
    text: String,
    modifier: Modifier = Modifier,
) {
    Text(
        text = text,
        modifier = modifier.semantics { heading() },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.labelMedium,
    )
}
