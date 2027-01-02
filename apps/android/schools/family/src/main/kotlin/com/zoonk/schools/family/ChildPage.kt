package com.zoonk.schools.family

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState

internal val FAMILY_WIDTH = 640.dp

@Composable
internal fun ChildPage(
    title: String,
    onBack: () -> Unit,
    spacing: Dp = 36.dp,
    content: @Composable ColumnScope.() -> Unit,
) {
    PageScaffold(onBack = onBack, title = { Text(title) }, columnWidth = FAMILY_WIDTH) { padding ->
        Column(
            Modifier
                .padding(padding)
                .verticalScroll(rememberBarScrollState())
                .centeredColumn(FAMILY_WIDTH)
                .padding(pagePadding()),
            Arrangement.spacedBy(spacing),
            content = content,
        )
    }
}
