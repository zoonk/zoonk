package com.zoonk.android.feature.brands

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.app.AppContainer
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute

fun EntryProviderScope<NavKey>.brandsEntries(
    app: AppContainer,
    navigator: AppNavigator,
) {
    entry<AppRoute.Brands> { BrandsScreen(app, navigator) }
    entry<AppRoute.Brand> { route -> BrandScreen(route, app, navigator) }
    entry<AppRoute.Product> { route -> ProductScreen(route, app, navigator) }
    entry<AppRoute.BrandCourse> { route -> BrandCourseScreen(route.brandSlug, route.slug, app, navigator) }
    entry<AppRoute.Job> { route -> JobScreen(BrandJob(route.brandSlug, route.slug), app, navigator) }
    entry<AppRoute.Ask> { route -> AskScreen(route.requestId, app, navigator) }
}
