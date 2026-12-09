package com.zoonk.android.feature.plan

/** The one change that keeps an exam's plan going after the exam. */
fun keepStudying(on: Boolean): List<PlanOp> = listOf(PlanOp.FullCourse(on))
