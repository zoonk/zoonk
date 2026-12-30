package com.zoonk.android.feature.player

import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab

fun AppNavigator.leaveTaskFor(route: AppRoute) {
    closeTask()
    if (route == AppRoute.Learn) showRoot(AppTab.Learn) else open(route)
}
