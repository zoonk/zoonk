package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.RowScope
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import com.zoonk.android.R
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedButton

/** Filled until pressed, since it's the one thing a page's bar asks for; followed, it stays as quiet as the rest. */
@Composable
fun FollowButton(
    name: String,
    following: Boolean,
    busy: Boolean,
    onClick: () -> Unit,
) {
    val spoken = stringResource(if (following) R.string.brands_following_named else R.string.brands_follow_named, name)
    val modifier = Modifier.semantics { contentDescription = spoken }
    val icon: @Composable () -> Unit = { ButtonIcon(if (following) R.drawable.ic_check else R.drawable.ic_add) }
    val words: @Composable RowScope.() -> Unit = {
        Text(stringResource(if (following) R.string.brands_following else R.string.brands_follow), Modifier.clearAndSetSemantics {})
    }

    if (following) {
        OutlinedButton(onClick, modifier, busy = busy, size = ButtonSize.Small, leadingIcon = icon, content = words)
    } else {
        Button(onClick, modifier, busy = busy, size = ButtonSize.Small, leadingIcon = icon, content = words)
    }
}
