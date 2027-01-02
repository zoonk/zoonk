package com.zoonk.android.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.theme.zoonkType

/**
 * Main's `SheetRow`: a row that opens a sheet titled [title], as Learn's limit, missions and week rows do. [row] draws
 * the row with the tap it's given; [footer] is the sheet's one action, pinned under what scrolls. A row that unfolding
 * moves to another pane takes its [opened] from above the panes, so its sheet stays open.
 */
@Composable
fun SheetRow(
    title: String,
    row: @Composable (open: () -> Unit) -> Unit,
    opened: MutableState<Boolean> = rememberSaveable { mutableStateOf(false) },
    footer: (@Composable (close: () -> Unit) -> Unit)? = null,
    content: @Composable ColumnScope.(close: () -> Unit) -> Unit,
) {
    var open by opened
    row { open = true }

    if (open) {
        val close = { open = false }
        TitledSheet(title, onDismiss = close, footer = footer?.let { { it(close) } }) { content(close) }
    }
}

@Composable
fun SheetRow(
    @DrawableRes icon: Int,
    title: String,
    modifier: Modifier = Modifier,
    opened: MutableState<Boolean> = rememberSaveable { mutableStateOf(false) },
    trailing: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    SheetRow(
        title = title,
        row = { open ->
            ListRow(
                headline = { Text(title) },
                modifier = modifier,
                onClick = open,
                leading = { MarkIcon(icon) },
                meta = trailing,
            )
        },
        opened = opened,
    ) { content() }
}

/**
 * Main's `DetailsDrawer`: a sheet under its [title], over the page; [footer] stays under what scrolls. [mark] stands over
 * the title and [line] under it, as a company's and its website do when it asks something.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TitledSheet(
    title: String,
    onDismiss: () -> Unit,
    footer: (@Composable () -> Unit)? = null,
    mark: (@Composable () -> Unit)? = null,
    line: String? = null,
    /** Right after the title: what marks it. */
    beside: (@Composable () -> Unit)? = null,
    /** What else there is to do with what's open, at the sheet's end. */
    menu: (@Composable () -> Unit)? = null,
    scroll: ScrollState = rememberScrollState(),
    content: @Composable ColumnScope.() -> Unit,
) {
    ModalBottomSheet(onDismissRequest = onDismiss) {
        val bottomInset = if (footer == null) 0.dp else 4.dp
        // The margin sits inside the scroll, so a row reaching past it (a highlight, a bleed) isn't cut at the margin.
        Column(
            Modifier.padding(bottom = 24.dp).navigationBarsPadding().imePadding(),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            mark?.let { Box(Modifier.padding(horizontal = SHEET_MARGIN)) { it() } }
            Column(Modifier.padding(horizontal = SHEET_MARGIN), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Row(
                        Modifier.weight(1f),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        WholeWordsText(title, MaterialTheme.zoonkType.sheetTitle, Modifier.weight(1f, fill = false).semantics { heading() })
                        beside?.invoke()
                    }
                    menu?.invoke()
                }
                line?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
            }
            Column(
                Modifier
                    .weight(1f, fill = false)
                    .fadingVerticalScroll(scroll)
                    .padding(start = SHEET_MARGIN, end = SHEET_MARGIN, top = 12.dp, bottom = bottomInset),
                verticalArrangement = Arrangement.spacedBy(24.dp),
                content = content,
            )
            footer?.let {
                Column(Modifier.fillMaxWidth().padding(horizontal = SHEET_MARGIN), Arrangement.spacedBy(12.dp)) { it() }
            }
        }
    }
}

private val SHEET_MARGIN = 24.dp
