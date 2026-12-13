package com.zoonk.android.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProgressIndicatorDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.layout
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.theme.zoonkType

/**
 * Main's `StatusMessage`: when it [fillsPage], centered in the space under the bar and scrolling when it doesn't fit;
 * otherwise in place, as a failure inside part of a page.
 */
@Composable
fun StatusMessage(
    @DrawableRes icon: Int,
    title: String,
    description: String?,
    modifier: Modifier = Modifier,
    fillsPage: Boolean = true,
    actions: @Composable ColumnScope.() -> Unit,
) {
    val scroll = rememberScrollState()

    BeforeFold(modifier) { beforeFold ->
        BoxWithConstraints(beforeFold) {
            // A list measures it without a height limit, which verticalScroll rejects; the list scrolls it there.
            val fill =
                when {
                    !constraints.hasBoundedHeight -> Modifier
                    fillsPage -> Modifier.verticalScroll(scroll).heightIn(min = maxHeight)
                    else -> Modifier.verticalScroll(scroll)
                }
            Column(
                modifier = Modifier.fillMaxWidth().then(fill).padding(horizontal = 20.dp, vertical = 64.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                Icon(
                    painter = painterResource(icon),
                    contentDescription = null,
                    modifier = Modifier.size(24.dp),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.size(20.dp))
                WholeWordsText(
                    text = title,
                    modifier = Modifier.widthIn(max = READABLE_WIDTH).semantics { heading() },
                    textAlign = TextAlign.Center,
                    style = MaterialTheme.typography.headlineMedium,
                )
                if (description != null) {
                    Spacer(Modifier.size(12.dp))
                    Text(
                        text = description,
                        modifier = Modifier.widthIn(max = READABLE_WIDTH),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center,
                        style = MaterialTheme.zoonkType.lead,
                    )
                }
                Column(
                    modifier = Modifier.spaceAboveWhenShown(32.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    content = actions,
                )
            }
        }
    }
}

/** Main shows the actions' gap only with actions: one a page's bar takes leaves nothing here, so the message stays centered. */
private fun Modifier.spaceAboveWhenShown(space: Dp) =
    layout { measurable, constraints ->
        val placeable = measurable.measure(constraints)
        if (placeable.height == 0) return@layout layout(0, 0) {}
        val top = space.roundToPx()
        layout(placeable.width, placeable.height + top) { placeable.place(0, top) }
    }

/** What a page or a screen shows while it loads: a spinner in its middle, on the page before an unfolded book's fold. */
@Composable
fun PageLoading(
    modifier: Modifier = Modifier,
    color: Color = ProgressIndicatorDefaults.circularColor,
) {
    BeforeFold(modifier.fillMaxSize()) { beforeFold ->
        Box(beforeFold.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = color) }
    }
}

/** It can't tell a dropped connection from a failure on Zoonk's side, so it blames neither. */
@Composable
fun LoadFailedMessage(
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
    inBar: Boolean = true,
    description: String? = stringResource(R.string.load_failed_description),
    actions: @Composable ColumnScope.() -> Unit = {},
) {
    StatusMessage(
        icon = R.drawable.ic_warning,
        title = stringResource(R.string.load_failed_title),
        description = description,
        modifier = modifier.loadFailed(),
        fillsPage = inBar,
    ) {
        LoadFailureRetry(onRetry, inBar)
        actions()
    }
}

@Composable
fun NotFoundMessage(
    onGoHome: () -> Unit,
    modifier: Modifier = Modifier,
) {
    StatusMessage(
        icon = R.drawable.ic_search_off,
        title = stringResource(R.string.not_found_title),
        description = stringResource(R.string.not_found_description),
        modifier = modifier,
    ) {
        NotFoundGoHome(onGoHome)
    }
}

@Composable
fun EmptyState(
    title: String,
    description: String,
    modifier: Modifier = Modifier,
    @DrawableRes icon: Int? = null,
    action: (@Composable () -> Unit)? = null,
) {
    Column(modifier = modifier.widthIn(max = READABLE_WIDTH)) {
        if (icon != null) {
            Icon(
                painter = painterResource(icon),
                contentDescription = null,
                modifier = Modifier.glyphInk(icon),
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.size(12.dp))
        }
        Text(text = title, modifier = Modifier.semantics { heading() }, style = MaterialTheme.zoonkType.sectionTitle)
        Spacer(Modifier.size(4.dp))
        Text(
            text = description,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.zoonkType.compact,
        )

        if (action != null) {
            Spacer(Modifier.size(16.dp))
            action()
        }
    }
}

/** Main's `max-w-md`: a readable line however wide the window. */
private val READABLE_WIDTH = 448.dp
