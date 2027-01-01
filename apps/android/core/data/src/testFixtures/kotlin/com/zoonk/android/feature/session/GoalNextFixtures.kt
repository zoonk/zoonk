package com.zoonk.android.feature.session

import com.zoonk.android.feature.home.LearnRead
import com.zoonk.android.feature.home.toRead
import com.zoonk.api.ApiJson
import com.zoonk.api.models.GoalNext
import com.zoonk.api.models.Learn
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import java.io.File
import java.util.UUID

private fun scenarios(property: String): JsonObject =
    ApiJson.parseToJsonElement(File(System.getProperty(property).orEmpty()).readText()).jsonObject

fun goalNextJson(name: String): JsonObject = scenarios("zoonk.goalNextFixtures").getValue(name).jsonObject

/** Core's `goal-next.json` scenario [name], as the app reads it. */
fun goalNext(name: String): GoalNext = ApiJson.decodeFromJsonElement(goalNextJson(name))

fun studyNext(name: String): GoalNextView.Study = goalNext(name).toView() as GoalNextView.Study

/** Core's `learn.json` scenario [name] with [overrides] on top. */
fun learnResponse(
    name: String,
    vararg overrides: Pair<String, Any?>,
): Learn {
    val shown = scenarios("zoonk.learnFixtures").getValue(name).jsonObject
    val fields = shown + overrides.associate { (key, value) -> key to value.toJson() }
    return ApiJson.decodeFromJsonElement(JsonObject(fields))
}

fun learnScenarios() = scenarios("zoonk.learnFixtures").keys

fun learnRead(
    name: String,
    vararg overrides: Pair<String, Any?>,
): LearnRead.Day = learnResponse(name, *overrides).toRead()

/** The goal of every `learn.json` scenario. */
val LEARN_GOAL: UUID = UUID.fromString("2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f5010")
