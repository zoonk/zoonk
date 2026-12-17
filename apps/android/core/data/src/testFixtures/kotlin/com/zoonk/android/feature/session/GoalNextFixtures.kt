package com.zoonk.android.feature.session

import com.zoonk.android.feature.today.TodayRead
import com.zoonk.android.feature.today.toRead
import com.zoonk.api.ApiJson
import com.zoonk.api.models.GoalNext
import com.zoonk.api.models.Today
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import java.io.File
import java.util.UUID

private fun scenarios(property: String): JsonObject =
    ApiJson.parseToJsonElement(File(System.getProperty(property).orEmpty()).readText()).jsonObject

/** Core's `today.json` scenario [name] as it's written. */
fun todayJson(name: String): JsonObject = scenarios("zoonk.todayFixtures").getValue(name).jsonObject

fun goalNextJson(name: String): JsonObject = scenarios("zoonk.goalNextFixtures").getValue(name).jsonObject

/** Core's `goal-next.json` scenario [name], as the app reads it. */
fun goalNext(name: String): GoalNext = ApiJson.decodeFromJsonElement(goalNextJson(name))

fun studyNext(name: String): GoalNextView.Study = goalNext(name).toView() as GoalNextView.Study

/** Core's `today.json` scenario [name] with [overrides] on top. */
fun todayResponse(
    name: String,
    vararg overrides: Pair<String, Any?>,
): Today {
    val shown = scenarios("zoonk.todayFixtures").getValue(name).jsonObject
    val fields = shown + overrides.associate { (key, value) -> key to value.toJson() }
    return ApiJson.decodeFromJsonElement(JsonObject(fields))
}

fun todayRead(
    name: String,
    vararg overrides: Pair<String, Any?>,
): TodayRead.Day = todayResponse(name, *overrides).toRead()

/** The goal of every `today.json` scenario. */
val TODAY_GOAL: UUID = UUID.fromString("2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f5001")
