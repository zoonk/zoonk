package com.zoonk.schools.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.scaffold.LocalBackTargetVisible
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.scaffold.rememberBarScrollState

val STEP_WIDTH = 480.dp

/**
 * One question of a way in (the web's `StepPage`): whose school it is, the question, and what answers it. [onBack] null is a first
 * step, with nothing behind it.
 */
@Composable
fun StepPage(
    title: String?,
    onBack: (() -> Unit)?,
    modifier: Modifier = Modifier,
    school: ShownSchool? = null,
    actions: @Composable RowScope.() -> Unit = {},
    bar: (@Composable ColumnScope.() -> Unit)? = null,
    width: Dp = STEP_WIDTH,
    gap: Dp = 28.dp,
    content: @Composable ColumnScope.() -> Unit,
) {
    CompositionLocalProvider(LocalBackTargetVisible provides (onBack == null)) {
        PageScaffold(onBack = onBack ?: {}, modifier = modifier, actions = actions, bottomBar = bar, columnWidth = width) { padding ->
            Column(
                Modifier
                    .padding(padding)
                    .consumeWindowInsets(padding)
                    .imePadding()
                    .verticalScroll(rememberBarScrollState())
                    .centeredColumn(width)
                    .padding(horizontal = pageMargin())
                    .padding(top = 8.dp, bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(gap),
            ) {
                if (school != null || title != null) {
                    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
                        school?.let { SchoolLine(it) }
                        title?.let { StepTitle(it, Modifier.pageTitle()) }
                    }
                }
                content()
            }
        }
    }
}

/** Whose this is, over what it asks. */
@Composable
fun SchoolLine(
    school: ShownSchool,
    modifier: Modifier = Modifier,
) {
    Row(modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
        SchoolCrest(school)
        Text(school.name, Modifier.weight(1f).semantics { heading() }, style = MaterialTheme.typography.titleSmall)
    }
}
