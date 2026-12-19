package com.zoonk.android.feature.conversation

import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureScreenRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LanguageConversation
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID

/** Review screenshots of each call result, opened again after the call, every step: `-Pzoonk.shots=<folder>`. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class CallResultScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var folded = false

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder>", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = results("phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDark() = results("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneLargeFont() {
        RuntimeEnvironment.setFontScale(2f)
        results("phone-large-font")
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-mdpi")
    fun tablet() = results("tablet")

    @Test
    @Config(qualifiers = "w700dp-h1000dp-xhdpi")
    fun medium() = results("medium", contrast = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun book() {
        folded = true
        results("book")
    }

    /** Each result from its first step to its way on, as a learner pages through it. */
    private fun results(
        size: String,
        dark: Boolean = false,
        contrast: Boolean = false,
    ) {
        val harnesses = RESULTS.map { (_, json) -> ConversationHarness().also { it.api.stored = conversationOf(json(it.id)) } }
        var shown by mutableIntStateOf(0)
        compose.setContent { ZoonkTheme(darkTheme = dark, moreContrast = contrast) { key(shown) { harnesses[shown].Conversation() } } }

        RESULTS.forEachIndexed { index, (name, _) ->
            shown = index
            val harness = harnesses[index]
            var step = 0
            while (harness.closed == 0 && harness.opened.isEmpty()) {
                shot("$name-$step-$size")
                if (name == "practice" && step == 1 && size == "phone") {
                    compose.onNode(hasText("La cuenta, por favor.")).tapForRender()
                    shot("practice-expanded-$size")
                }
                compose.onNode(NEXT.map { hasText(appString(it)) and hasClickAction() }.first(::present)).tapForRender()
                step++
            }
        }
    }

    private fun present(matcher: SemanticsMatcher) = compose.onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty()

    private fun shot(name: String) {
        if (folded) compose.unfoldBook(folds) else compose.waitForIdle()
        writeRender(File(folder, "$name.png"), compose.captureScreenRender().asAndroidBitmap())
    }

    private companion object {
        /** What each step's main action can say, the next step's title first. */
        val NEXT =
            listOf(
                R.string.conversation_review,
                R.string.conversation_next_task,
                R.string.steps_continue,
            )

        val RESULTS: List<Pair<String, (UUID) -> String>> =
            listOf(
                "practice" to ::practiceCall,
                "speaking-mock" to ::speakingMock,
                "exam-task" to ::examTask,
            )

        fun conversationOf(json: String): LanguageConversation = ApiJson.decodeFromString(json)

        const val GOAL = "00000000-0000-4000-8000-0000000000e2"

        fun practiceCall(id: UUID) =
            """
            {"character":{"name":"Lucía","place":"Café in Madrid","role":"Waiter"},"exam":null,"examTask":null,"goalId":"$GOAL",
            "hints":["¿Me pone…?"],"id":"$id","kind":"practice","level":"A2","locked":false,"minutes":3,
            "openingLine":"¡Hola! ¿Qué le pongo?","result":{"brainPower":12,"spokenSeconds":95,
            "feedback":{"kind":"call","communication":"You ordered coffee and asked for the bill.","strength":null,
            "corrections":[{"why":"Use “con” for what goes in your coffee.","occurrences":[{"said":"Un café de leche.","better":"Un café con leche."}]},
            {"why":"Use “la” with feminine nouns.","occurrences":[{"said":"El cuenta, por favor.","better":"La cuenta, por favor."},
            {"said":"¿Tiene el carta?","better":"¿Tiene la carta?"}]}],
            "pronunciation":[{"heard":"ku-enta","word":"cuenta","respelling":"KWEN-tah","tip":"Say *kw* together, as in *quick*."}]}},
            "runningMockId":null,"situation":"You're at a café in Madrid.","status":"completed","targetLanguage":"es",
            "title":"Coffee in Madrid","unit":{"chapterId":"00000000-0000-4000-8000-0000000000f1","title":"At the café"}}
            """.trimIndent()

        fun speakingMock(id: UUID) =
            """
            {"character":{"name":"Emma","place":"IELTS test centre","role":"Examiner"},"exam":"ielts","examTask":null,"goalId":"$GOAL",
            "hints":[],"id":"$id","kind":"speakingMock","level":"B2","locked":false,"minutes":11,"objectives":[],
            "openingLine":"Good morning.","result":{"brainPower":0,"spokenSeconds":610,
            "feedback":{"kind":"speakingMock","exam":"ielts","overall":{"bandLow":6.0,"bandHigh":6.5},"focus":"grammar","criteria":[
            {"criterion":"fluencyCoherence","bandLow":6.5,"bandHigh":6.5,"evidence":"You kept going with few pauses.","tip":"Link ideas with “because” and “so”."},
            {"criterion":"lexicalResource","bandLow":6.0,"bandHigh":6.5,"evidence":"You used “commute” and “rush hour” well.","tip":"Try one less common word per answer."},
            {"criterion":"grammar","bandLow":5.5,"bandHigh":6.0,"evidence":"Past tenses slipped: “I go there last year”.","tip":"Say what happened with the past simple: “I went”."},
            {"criterion":"pronunciation","bandLow":6.0,"bandHigh":6.0,"evidence":"Clear overall; word stress slipped on “comfortable”.","tip":"Stress the first syllable: COMF-ta-ble."}]}},
            "runningMockId":null,"situation":"An IELTS speaking test.","status":"completed","targetLanguage":"en",
            "title":"IELTS speaking mock","unit":null}
            """.trimIndent()

        fun examTask(id: UUID) =
            """
            {"character":{"name":"Marta","place":"Instituto Cervantes","role":"Examiner"},"exam":null,
            "examTask":${com.zoonk.android.feature.speaking.EXAM_TASK},
            "goalId":"$GOAL","hints":[],"id":"$id","kind":"examSpeaking","level":"B2","locked":false,"minutes":7,"objectives":[],
            "openingLine":"Buenos días.","result":{"brainPower":0,"spokenSeconds":400,
            "feedback":{"kind":"examSpeaking","brief":false,"heard":true,"focus":"range","criteria":[
            {"criterion":"fluency","bandLow":2,"bandHigh":2,"estimate":{"display":"band","low":2,"high":2,"max":3},"standing":"at",
            "evidence":"Hablaste con pocas pausas.","tip":"Usa “además” para unir ideas."},
            {"criterion":"range","bandLow":1,"bandHigh":2,"estimate":{"display":"band","low":1,"high":2,"max":3},"standing":"near",
            "evidence":"Repetiste “bueno” y “interesante”.","tip":"Prepara dos adjetivos para valorar una propuesta."}]}},
            "runningMockId":null,"situation":"An exam room.","status":"completed","targetLanguage":"es","title":"Valorar propuestas","unit":null}
            """.trimIndent()
    }
}
