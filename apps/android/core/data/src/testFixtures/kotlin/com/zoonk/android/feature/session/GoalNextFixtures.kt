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

fun onSet(name: String): GoalNextView.OnSet = goalNext(name).toView() as GoalNextView.OnSet

/**
 * Core's `today.json` scenario [name] with [overrides] on top, over the fields the response still carries from the day it
 * used to read.
 */
fun todayResponse(
    name: String,
    vararg overrides: Pair<String, Any?>,
): Today {
    val before = fixture("today")
    val shown = scenarios("zoonk.todayFixtures").getValue(name).jsonObject
    val goal = JsonObject(before.getValue("goal").jsonObject + shown.getValue("goal").jsonObject)
    // The goal's measure still needs its old fields too, and Today doesn't draw it.
    val fields = before + (shown - "progress") + ("goal" to goal) + overrides.associate { (key, value) -> key to value.toJson() }
    return ApiJson.decodeFromJsonElement(JsonObject(fields))
}

fun todayRead(
    name: String,
    vararg overrides: Pair<String, Any?>,
): TodayRead.Day = todayResponse(name, *overrides).toRead()

/** The goal of every `today.json` scenario. */
val TODAY_GOAL: UUID = UUID.fromString("2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f5001")
