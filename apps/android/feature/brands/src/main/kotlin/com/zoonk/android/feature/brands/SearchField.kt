package com.zoonk.android.feature.brands

import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import com.zoonk.android.R
import com.zoonk.android.ui.components.OutlinedTextField

@Composable
internal fun SearchField(
    words: TextFieldState,
    label: String,
    placeholder: String,
    modifier: Modifier,
    onFocus: () -> Unit = {},
) = OutlinedTextField(
    state = words,
    modifier = modifier.onFocusChanged { if (it.hasFocus) onFocus() }.semantics { contentDescription = label },
    placeholder = { Text(placeholder) },
    leadingIcon = { Icon(painterResource(R.drawable.ic_search), contentDescription = null) },
    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
    lineLimits = TextFieldLineLimits.SingleLine,
)
