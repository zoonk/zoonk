package com.zoonk.android.ui.scaffold

import androidx.annotation.DrawableRes
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.components.BusyContent
import com.zoonk.android.ui.components.busy
import com.zoonk.android.ui.components.navigationRing

@Composable
fun BackButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    busy: Boolean = false,
) {
    NavigationButton(R.drawable.ic_arrow_back, stringResource(R.string.navigation_back), onClick, modifier, enabled, busy)
}

@Composable
fun CloseButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    label: String? = null,
    enabled: Boolean = true,
    busy: Boolean = false,
) {
    NavigationButton(R.drawable.ic_close, label ?: stringResource(R.string.task_leave), onClick, modifier, enabled, busy)
}

@Composable
private fun NavigationButton(
    @DrawableRes icon: Int,
    label: String,
    onClick: () -> Unit,
    modifier: Modifier,
    enabled: Boolean,
    busy: Boolean,
) {
    IconButton(onClick = { if (!busy) onClick() }, modifier = modifier.navigationRing().busy(busy), enabled = enabled) {
        BusyContent(busy) { Icon(painterResource(icon), contentDescription = label) }
    }
}
