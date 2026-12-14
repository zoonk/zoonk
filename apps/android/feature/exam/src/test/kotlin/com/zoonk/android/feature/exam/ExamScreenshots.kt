package com.zoonk.android.feature.exam

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.material3.Surface
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.layout.FoldingFeature
import androidx.window.testing.layout.FoldingFeature
import androidx.window.testing.layout.TestWindowLayoutInfo
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.mock.MockStore
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.LocalDate
import kotlin.time.Clock
import kotlin.time.Duration.Companion.minutes

/** Review screenshots of the exam page, written only with `-Pzoonk.shots=<folder>`. No goldens. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class ExamScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h2600dp-xxhdpi")
    fun phone() = capture("exam-phone")

    @Test
    @Config(qualifiers = "w411dp-h2600dp-night-xxhdpi")
    fun phoneDarkMoreContrast() = capture("exam-phone-dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h2600dp-xxhdpi")
    fun nextYearPhone() = capture("exam-next-year-phone", exam = nextYear())

    @Test
    @Config(qualifiers = "w1280dp-h1800dp-land-night-xhdpi")
    fun nextYearWideDark() = capture("exam-next-year-wide-dark", dark = true, exam = nextYear())

    @Test
    @Config(qualifiers = "w320dp-h5600dp-xhdpi")
    fun nextYearSmallAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("exam-next-year-small-font200", exam = nextYear())
    }

    @Test
    @Config(qualifiers = "w411dp-h5200dp-xhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("exam-phone-font200")
    }

    /** The narrowest phone at the largest text, where a row's words and the day cards have least room. */
    @Test
    @Config(qualifiers = "w320dp-h5600dp-xhdpi")
    fun smallPhoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("exam-small-phone-font200")
    }

    @Test
    @Config(qualifiers = "pt-rBR-w320dp-h5600dp-xhdpi")
    fun smallPhoneInPortugueseAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("exam-small-phone-pt-font200")
    }

    @Test
    @Config(qualifiers = "de-w411dp-h2800dp-xxhdpi")
    fun phoneInGerman() = capture("exam-phone-de")

    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h2800dp-xxhdpi")
    fun phoneInPortuguese() = capture("exam-phone-pt")

    /** A phased exam: five days months apart, two written papers on some, and a mock from last year. */
    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h2800dp-xxhdpi")
    fun phasedPhoneInPortuguese() = capture("exam-phased-phone-pt", exam = PHASED)

    /** Ten mocks taken and one running: a crowded row keeps one column's words, whole. */
    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h2800dp-xxhdpi")
    fun crowdedPhoneInPortuguese() = capture("exam-crowded-phone-pt", exam = CROWDED)

    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h2800dp-xxhdpi")
    fun phasedDaysInPortuguese() =
        capture("exam-phased-days-pt", exam = PHASED, open = appPlural(R.plurals.exam_format_days, 5, 5), sheet = true)

    @Test
    @Config(qualifiers = "w411dp-h1800dp-xxhdpi")
    fun afterTheExamOnFree() = capture("exam-phone-after-free", exam = AFTER_EXAM_FREE)

    @Test
    @Config(qualifiers = "w411dp-h1800dp-xxhdpi")
    fun theDayBefore() = capture("exam-phone-day-before", exam = DAY_BEFORE)

    @Test
    @Config(qualifiers = "w700dp-h2400dp-xhdpi")
    fun medium() = capture("exam-medium")

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun book() = capture("exam-book", fold = true)

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBook() = capture("exam-small-book", fold = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-night-xhdpi")
    fun bookDark() = capture("exam-book-dark", dark = true, fold = true)

    @Test
    @Config(qualifiers = "w852dp-h1766dp-xhdpi")
    fun bookAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("exam-book-font200", fold = true)
    }

    @Test
    @Config(qualifiers = "w1280dp-h1400dp-land-xhdpi")
    fun expanded() = capture("exam-expanded")

    @Test
    @Config(qualifiers = "w1280dp-h1400dp-land-night-xhdpi")
    fun expandedDark() = capture("exam-expanded-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun speakingOpenedPhone() = capture("exam-speaking-opened-phone", exam = SPEAKING, opensAtSpeaking = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun speakingOpenedPhoneDark() = capture("exam-speaking-opened-phone-dark", dark = true, exam = SPEAKING, opensAtSpeaking = true)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun speakingOpenedExpanded() = capture("exam-speaking-opened-expanded", exam = SPEAKING, opensAtSpeaking = true)

    @Test
    @Config(qualifiers = "w411dp-h2000dp-xxhdpi")
    fun mapPhone() = capture("exam-map-phone", exam = MAP, open = "Mathematics")

    @Test
    @Config(qualifiers = "w1280dp-h1400dp-land-night-xhdpi")
    fun mapExpandedDark() = capture("exam-map-expanded-dark", dark = true, exam = MAP, open = "Mathematics")

    private fun capture(
        name: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
        exam: String = PREPARING,
        fold: Boolean = false,
        opensAtSpeaking: Boolean = false,
        open: String? = null,
        sheet: Boolean = false,
    ) {
        val api = FakeExamApi(exam(exam))
        val mocks =
            FakeMockApi(
                mockOptions(
                    when (exam) {
                        AFTER_EXAM_FREE -> """"access":"plusRequired""""
                        PREPARING -> """"running":{"id":"$BLOCK","purpose":"practice","shape":$MATHEMATICS}"""
                        else -> ""
                    },
                ),
            )
        compose.setContent {
            val context = LocalContext.current
            val app = remember { AppContainer.preview(context) }
            val cache =
                remember {
                    AppCache(
                        FakeSession(AuthenticatedSession("ana", "token", "local")),
                        CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
                    )
                }
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                Surface {
                    GoalExam(
                        goalId = GOAL,
                        app = app,
                        navigator = rememberAppNavigator(),
                        exams = remember { ExamStore(api, cache) { "UTC" } },
                        mockStore = remember { MockStore(mocks, cache) },
                        plans = remember { PlanStore(FakePlanApi(), cache) },
                        opensAtSpeaking = opensAtSpeaking,
                    )
                }
            }
        }
        if (fold) unfold()
        compose.waitForIdle()
        open?.let { compose.onNodeWithText(it).tapForRender() }
        compose.waitForIdle()
        val root = if (sheet) compose.onNode(isDialog()) else compose.onRoot()
        write(name, root.captureRender().asAndroidBitmap())
    }

    /** Opens the book flat, telling again what the fold composed, as a device tells every new reader. */
    private fun unfold() =
        repeat(2) {
            compose.waitForIdle()
            folds.overrideWindowLayoutInfo(
                TestWindowLayoutInfo(
                    listOf(
                        FoldingFeature(
                            compose.activity,
                            state = FoldingFeature.State.FLAT,
                            orientation = FoldingFeature.Orientation.VERTICAL,
                        ),
                    ),
                ),
            )
        }

    private fun write(
        name: String,
        bitmap: Bitmap,
    ) {
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
    }

    private companion object {
        fun nextYear(): String {
            val today = LocalDate.now()
            val first = LocalDate.of(today.year + 1, 11, 14)
            return PREPARING
                .replace("2026-11-08", first.toString())
                .replace("2026-11-15", first.plusWeeks(1).toString())
                .replace("2026-11-22", first.plusWeeks(2).toString())
                .replace("2026-11-01", today.plusDays(5).toString())
                .replace(""""daysLeft":24""", """"daysLeft":${first.toEpochDay() - today.toEpochDay()}""")
        }

        val PREPARING =
            """
            "stage":"finalStretch","daysEstimated":true,"daysLeft":24,
            "days":[{"date":"2026-11-08","label":null,"startTime":"13:30"},{"date":"2026-11-15","label":null,"startTime":"13:30"}],
            "noticeDay":{"date":"2026-11-22","dayNumber":1,"estimated":true},
            "runningMocks":[{"answered":12,"deadline":"${Clock.System.now() + 80.minutes}","id":"$BLOCK","number":3,"purpose":"practice","questions":45,
             "shape":{"area":"Mathematics","day":null,"kind":"area"}}],
            "mocks":[{"blockId":"$BLOCK","correct":52,"examQuestions":180,"finishedAt":"2026-10-20T15:00:00Z","measure":52,"number":2,
              "purpose":"practice","scoring":"irt","shape":{"area":null,"day":1,"kind":"full"},"total":90},
             {"blockId":null,"correct":36.5,"examQuestions":null,"finishedAt":"2026-10-01T15:00:00Z","measure":36.5,"number":1,
              "purpose":"placement","scoring":"irt","shape":null,"total":90}],
            "progress":{"improved":["Mathematics"],"needsWork":["Languages"],
             "subjects":[{"change":12,"name":"Mathematics","colorKey":"math","percents":[40,52]},{"change":-3,"name":"Languages","colorKey":"languages","percents":[48,45]},
              {"change":null,"name":"Natural Sciences","colorKey":"general","percents":[38]}],
             "mocks":[{"finishedAt":"2026-10-01T15:00:00Z","number":1,"percent":41,"purpose":"placement","shape":null},
              {"finishedAt":"2026-10-20T15:00:00Z","number":2,"percent":58,"purpose":"practice","shape":{"area":null,"day":1,"kind":"full"}}]},
            "format":[{"date":"2026-11-08","day":1,"minutes":330,"parts":[{"name":"Languages","questions":45,"written":false},
              {"name":"Human Sciences","questions":45,"written":false},{"name":"Essay","questions":null,"written":true}]},
             {"date":"2026-11-15","day":2,"minutes":300,"parts":[{"name":"Mathematics","questions":45,"written":false},
              {"name":"Natural Sciences","questions":45,"written":false}]}],
            "cutoff":{"course":"Medicine","edition":"2025","institution":"USP","maxScore":1000,"position":null,"quota":null,"score":812.4,
             "source":{"title":"SISU","url":"https://www.sisu.mec.gov.br/cutoffs"}},
            "targetScore":"Medicine at USP"
            """.trimIndent()

        val PHASED =
            PREPARING
                .replace(""""daysEstimated":true""", """"daysEstimated":false""")
                .replace(""""stage":"finalStretch"""", """"stage":"preparing"""")
                .replace(""""noticeDay":{"date":"2026-11-22","dayNumber":1,"estimated":true}""", """"noticeDay":null""")
                .replace(""""daysLeft":24""", """"daysLeft":${LocalDate.parse("2027-03-28").toEpochDay() - LocalDate.now().toEpochDay()}""")
                .replace("2026-10-01T15:00:00Z", "${LocalDate.now().minusYears(1)}T15:00:00Z")
                .replace(
                    """"days":""" + PREPARING.substringAfter(""""days":""").substringBefore("]") + "]",
                    """"days":[{"date":"2027-03-28","label":null,"startTime":"09:00"},{"date":"2027-05-02","label":null,"startTime":"09:00"},
                    {"date":"2027-05-09","label":null,"startTime":"09:00"},{"date":"2027-08-15","label":null,"startTime":"09:00"},
                    {"date":"2027-08-22","label":null,"startTime":"09:00"}]""",
                ).replace(
                    PREPARING.substringAfter(""""format":""").substringBefore(""","cutoff""""),
                    """[{"date":"2027-03-28","day":1,"minutes":330,"parts":[{"name":"Prova objetiva","questions":73,"written":false}]},
                    {"date":"2027-05-02","day":2,"minutes":300,"parts":[{"name":"Prova escrita de Língua Inglesa","questions":null,"written":true}]},
                    {"date":"2027-05-09","day":3,"minutes":300,"parts":[{"name":"Prova escrita de Política Internacional","questions":null,"written":true},
                     {"name":"Prova escrita de Geografia","questions":null,"written":true}]},
                    {"date":"2027-08-15","day":4,"minutes":300,"parts":[{"name":"Prova escrita de Economia","questions":null,"written":true},
                     {"name":"Prova escrita de Direito","questions":null,"written":true}]},
                    {"date":"2027-08-22","day":5,"minutes":300,"parts":[{"name":"Prova escrita de Língua Portuguesa","questions":null,"written":true},
                     {"name":"Prova escrita de História do Brasil","questions":null,"written":true}]}]""",
                )

        val CROWDED =
            PHASED.replace(
                """"mocks":[""" + PHASED.substringAfter(""""mocks":[""").substringBefore("}],") + "}]",
                (1..10).joinToString(",", """"mocks":[""", "]") { number ->
                    val score = 30 + number * 3
                    """{"blockId":"$BLOCK","correct":$score,"examQuestions":90,""" +
                        """"finishedAt":"2026-0${number % 9 + 1}-1${number % 9}T15:00:00Z","measure":$score,""" +
                        """"number":$number,"purpose":"practice","scoring":"irt","shape":null,"total":90}"""
                },
            )

        /** A DELE B1 goal: its speaking paper's four tasks, the first tried once. */
        val SPEAKING =
            """
            "examName":"DELE B1",
            "speaking":{"exam":"dele","language":"es","level":"B1","paper":"Expresión e interacción orales",
             "source":"https://examenes.cervantes.es/es/dele/examenes/b1","title":"DELE B1","access":"open",
             "minutes":{"min":15,"max":15},"prepMinutes":15,"prepTasks":["t1","t2"],
             "tasks":[
              {"activity":"presentTopic","key":"t1","minutes":{"min":2,"max":3},"mode":"monologue","name":"Presentación de un tema",
               "options":2,"prepMinutes":15,"prepShared":null,"role":"examiner","stimulus":"topic",
               "criteria":[{"key":"coherence","name":"Coherencia"},{"key":"fluency","name":"Fluidez"}],
               "lastTry":{"atLevel":1,"nearLevel":1,"rated":3,"conversationId":"$BLOCK"}},
              {"activity":"interviewOnTalk","key":"t2","minutes":{"min":3,"max":4},"mode":"interaction",
               "name":"Conversación sobre la presentación","options":1,"prepMinutes":0,"prepShared":null,"role":"examiner",
               "stimulus":"topic","criteria":[{"key":"interaction","name":"Interacción"}],"lastTry":null},
              {"activity":"describePhoto","key":"t3","minutes":{"min":2,"max":3},"mode":"monologue","name":"Descripción de una fotografía",
               "options":2,"prepMinutes":0,"prepShared":null,"role":"examiner","stimulus":"photos",
               "criteria":[{"key":"range","name":"Alcance"}],"lastTry":null},
              {"activity":"negotiate","key":"t4","minutes":{"min":2,"max":3},"mode":"rolePlay","name":"Diálogo en una situación simulada",
               "options":1,"prepMinutes":0,"prepShared":null,"role":"examiner","stimulus":"topic",
               "criteria":[{"key":"accuracy","name":"Corrección"}],"lastTry":null}]}
            """.trimIndent()

        /** An exam with no format: its subjects under the notice's days, some asked a lot, from a past edition's count. */
        val MAP =
            """
            "map":{"hasFrequency":true,"topicCount":9,
             "questionsSource":{"edition":"ENEM 2025","title":"Answer key","url":"https://download.inep.gov.br/enem/key.pdf"},
             "subjects":[
              {"colorKey":"languages","frequency":"high","group":null,"level":null,"name":"Languages","questions":45,"share":null,
               "topics":[{"appearances":null,"frequency":"high","name":"Reading and interpreting texts"},
                {"appearances":null,"frequency":null,"name":"Literature"}]},
              {"colorKey":"general","frequency":"medium","group":null,"level":null,"name":"Human Sciences","questions":45,"share":null,
               "topics":[{"appearances":null,"frequency":null,"name":"History of Brazil"},{"appearances":null,"frequency":null,"name":"Geography"}]},
              {"colorKey":"math","frequency":"high","group":"Day 2","level":null,"name":"Mathematics","questions":45,"share":null,
               "topics":[{"appearances":12,"frequency":"high","name":"Percentages"},{"appearances":9,"frequency":"high","name":"Functions"},
                {"appearances":3,"frequency":"medium","name":"Geometry"}]},
              {"colorKey":"health","frequency":"medium","group":"Day 2","level":null,"name":"Natural Sciences","questions":null,"share":0.25,
               "topics":[{"appearances":null,"frequency":null,"name":"Ecology"},{"appearances":null,"frequency":null,"name":"Electricity"}]}]}
            """.trimIndent()

        const val MATHEMATICS = """{"area":"Mathematics","day":null,"kind":"area"}"""

        val DAY_BEFORE =
            """
            "stage":"dayBefore","daysLeft":1,"dayBefore":"review","sessionsDone":42,"prepared":true,"daysEstimated":false,
            "days":[{"date":"${LocalDate.now().plusDays(1)}","label":null,"startTime":"13:30"}],"noticeDay":null,
            "checklist":["documents","blackPen","route","sleep"],"tools":["A basic calculator"]
            """.trimIndent()

        val AFTER_EXAM_FREE =
            """
            "stage":"afterExam","daysLeft":-2,"mocksRequirePlus":true,
            "scoring":{"method":"net","note":null,"noticeScale":{"max":120,"min":-120,"name":null,"passScore":60},"rule":"net",
             "scale":null,"stated":true,"wrongPenalty":1},
            "calibration":{"advice":"blankUnsure","blankingGain":2,"sure":{"answered":40,"right":34},"unsure":{"answered":12,"right":5}},
            "passMarks":{"language":"en","texts":["At least 60 net points."]}
            """.trimIndent()
    }
}
