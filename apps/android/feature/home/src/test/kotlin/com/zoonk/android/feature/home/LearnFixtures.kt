package com.zoonk.android.feature.home

import com.zoonk.android.data.AppCache
import com.zoonk.android.feature.focustest.FocusTestStore
import com.zoonk.android.feature.focustest.unusedFocusTests
import com.zoonk.android.feature.session.FakeGoalStopApi
import com.zoonk.android.feature.session.GoalStopApi
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.stages.FakePlanApi
import com.zoonk.android.feature.stages.PlanApi
import com.zoonk.android.feature.stages.PlanStore

internal fun learnViewModel(
    cache: AppCache,
    store: LearnStore,
    plans: PlanApi = FakePlanApi(),
    stops: GoalStopApi = FakeGoalStopApi(),
    focusTests: FocusTestStore = unusedFocusTests(cache),
) = LearnViewModel(GoalStopStore(stops, cache, store) { "UTC" }, store, PlanStore(plans, cache), focusTests)
