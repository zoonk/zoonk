package com.zoonk.android.feature.today

import com.zoonk.android.data.AppCache
import com.zoonk.android.feature.focustest.FocusTestStore
import com.zoonk.android.feature.focustest.unusedFocusTests
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanApi
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.session.FakeGoalStopApi
import com.zoonk.android.feature.session.GoalStopApi
import com.zoonk.android.feature.session.GoalStopStore

internal fun todayViewModel(
    cache: AppCache,
    store: TodayStore,
    plans: PlanApi = FakePlanApi(),
    stops: GoalStopApi = FakeGoalStopApi(),
    focusTests: FocusTestStore = unusedFocusTests(cache),
) = TodayViewModel(GoalStopStore(stops, cache, store) { "UTC" }, store, PlanStore(plans, cache), focusTests)
