package com.zoonk.android.feature.goalcontent

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.Syllabus
import com.zoonk.api.models.SyllabusTopic
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class PlanReasonTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aKnownPhaseSaysItWasSkippedAsKnown() = reason("known", appString(R.string.plan_skipped_known))

    @Test
    fun aPastBasicsSubjectDoesNotClaimThereIsTooLittleTime() = reason("pastBasics", appString(R.string.plan_outside_past_basics))

    @Test
    fun aSkippedBaseNamesTheLearnersChoice() = reason("skippedBase", appString(R.string.plan_outside_skipped_base))

    @Test
    fun anUnknownFutureReasonStillReadsAsOutsideThePlan() {
        val original = examSyllabus()
        val encoded = ApiJson.encodeToJsonElement(Syllabus.serializer(), original).jsonObject
        val subject =
            encoded.getValue("subjects").jsonArray.first().jsonObject.toMutableMap().apply {
                set("notPlannedReason", JsonPrimitive("futureReason"))
                set("bar", kotlinx.serialization.json.JsonNull)
            }
        val wire = JsonObject(encoded + ("subjects" to JsonArray(listOf(JsonObject(subject)))))
        val decoded = ApiJson.decodeFromJsonElement(Syllabus.serializer(), wire)
        compose.setContent { ZoonkTheme { PlanSyllabusSection(decoded, {}) } }
        compose.onNodeWithContentDescription(appString(R.string.plan_not_in_your_plan)).assertExists()
        compose.onNodeWithContentDescription(appString(R.string.plan_outside_others_first)).assertDoesNotExist()
    }

    @Test
    fun topicRowsUseTheSameReasonAsThePath() {
        val original = examSyllabus()
        val subject = original.subjects.first { it.topics.isNotEmpty() }
        val reason = mutableStateOf("pastBasics")
        compose.setContent {
            ZoonkTheme {
                Column {
                    SubjectTopics(
                        subject.copy(
                            topics =
                                listOf(
                                    subject.topics.first().copy(
                                        status = SyllabusTopic.Status.NOT_PLANNED,
                                        notPlannedReason = reason.value,
                                        chapters = emptyList(),
                                    ),
                                ),
                        ),
                        SubjectActions({}, {}, {}, {}, {}),
                    )
                }
            }
        }
        for ((value, label) in listOf(
            "pastBasics" to appString(R.string.plan_outside_past_basics),
            "skippedBase" to appString(R.string.plan_outside_skipped_base),
            "known" to appString(R.string.plan_skipped_known),
            "skipped" to appString(R.string.plan_outside_skipped),
            "time" to appString(R.string.plan_outside_others_first),
            "missing" to appString(R.string.today_coming_not_written),
        )) {
            compose.runOnIdle { reason.value = value }
            compose.onNodeWithText(label).assertExists()
        }
    }

    private fun reason(
        reason: String,
        label: String,
    ) {
        val original = examSyllabus()
        val syllabus = original.copy(subjects = listOf(original.subjects.first().copy(notPlannedReason = reason)))
        compose.setContent { ZoonkTheme { PlanSyllabusSection(syllabus, {}) } }
        compose.onNodeWithContentDescription(label).assertExists()
        compose.onNodeWithContentDescription(appString(R.string.plan_outside_others_first)).assertDoesNotExist()
    }
}
