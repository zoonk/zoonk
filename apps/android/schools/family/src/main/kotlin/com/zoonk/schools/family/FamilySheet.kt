package com.zoonk.schools.family

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.TitledSheet

/** One thing to say over a page, with the one button that says it, or none where what's typed goes by itself. */
@Composable
internal fun FamilySheet(
    title: String,
    action: String?,
    busy: Boolean,
    canSend: Boolean,
    problem: String?,
    onSend: () -> Unit,
    onClose: () -> Unit,
    content: @Composable ColumnScope.() -> Unit,
) {
    TitledSheet(
        title = title,
        onDismiss = onClose,
        footer =
            action?.let {
                {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        problem?.let { InlineFailure(it) }
                        Button(onClick = onSend, modifier = Modifier.fillMaxWidth(), enabled = canSend, busy = busy) { Text(action) }
                    }
                }
            },
    ) {
        Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(20.dp), content = content)
    }
}
