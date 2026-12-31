package com.zoonk.android.feature.people

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.runtime.Composable
import com.zoonk.android.R
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.GateAsk
import com.zoonk.android.navigation.GatePage
import com.zoonk.android.navigation.SignInGate

/** A guest has no page until there's an account to keep it. */
@Composable
fun OwnPageGate(
    navigator: AppNavigator,
    padding: PaddingValues,
) = SignInGate(GateAsk.CreateAccount, navigator, padding, page = GatePage(R.string.people_your_page, R.string.people_gate))
