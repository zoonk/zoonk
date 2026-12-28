package com.zoonk.android.feature.people

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.GateMessage
import com.zoonk.android.ui.components.Button

/** A guest has no page until there's an account to keep it, nor a test whose check goes on it. */
@Composable
fun OwnPageGate(
    navigator: AppNavigator,
    padding: PaddingValues,
) = GateMessage(
    title = stringResource(R.string.people_your_page),
    description = stringResource(R.string.people_gate),
    padding = padding,
) { main -> Button(onClick = { navigator.open(AppRoute.Login) }, modifier = main) { Text(stringResource(R.string.gate_log_in)) } }
