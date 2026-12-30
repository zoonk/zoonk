package com.zoonk.android.feature.catalog

import androidx.compose.runtime.Composable
import com.zoonk.android.R
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.MissingPage
import com.zoonk.android.ui.components.NotFoundGoHome

/** A course, chapter or lesson that no longer exists is a not-found page inside the frame, as on main. */
@Composable
fun CatalogNotFound(navigator: AppNavigator) {
    MissingPage {
        NotFoundGoHome({ navigator.open(AppRoute.Catalog()) }, R.string.catalog_title)
    }
}
