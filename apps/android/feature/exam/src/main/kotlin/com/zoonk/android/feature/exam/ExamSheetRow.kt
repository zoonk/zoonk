package com.zoonk.android.feature.exam

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.rememberExpandedBottomSheetState

/**
 * Main's `ExamSheetRow`: one fact about the exam as a row, its [icon], [title] and [trailing]; what
 * it holds opens in a sheet under the same title.
 */
@Composable
internal fun ExamSheetRow(
    @DrawableRes icon: Int,
    title: String,
    modifier: Modifier = Modifier,
    trailing: String? = null,
    content: @Composable () -> Unit,
) {
    var open by rememberSaveable { mutableStateOf(false) }

    ListRow(
        headline = { Text(title) },
        modifier = modifier,
        onClick = { open = true },
        leading = { MarkIcon(icon) },
        meta = trailing?.let { { Text(it) } },
    )

    if (open) TitledSheet(title, onDismiss = { open = false }, content = content)
}

/** Main's `DetailsDrawer`: a sheet under its [title], over the page. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun TitledSheet(
    title: String,
    onDismiss: () -> Unit,
    content: @Composable () -> Unit,
) {
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberExpandedBottomSheetState()) {
        Column(Modifier.padding(horizontal = 24.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
            Column(
                Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(24.dp),
            ) { content() }
        }
    }
}
