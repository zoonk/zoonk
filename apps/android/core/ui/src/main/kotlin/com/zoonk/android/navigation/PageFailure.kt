package com.zoonk.android.navigation

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.zoonk.android.data.ApiError
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.NotFoundMessage

@Composable
fun PageFailure(
    error: ApiError,
    navigator: AppNavigator,
    modifier: Modifier = Modifier,
    retry: () -> Unit,
) {
    if (error == ApiError.NotFound) {
        NotFoundMessage(onGoHome = { navigator.showRoot(AppTab.Learn) }, modifier)
    } else {
        LoadFailedMessage(onRetry = retry, modifier = modifier)
    }
}
