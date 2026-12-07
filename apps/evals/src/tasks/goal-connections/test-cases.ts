import { type TestCase } from "@/lib/types";
import { type GoalConnectionsInput } from "@zoonk/ai/tasks/curriculum/goal-connections";
import { libraryOnly, skillLines } from "./library-input";

const SHARED_EXPECTATIONS = `
  - One entry per skill; each sentence says what that skill settles in the goal's question (which case it tells apart, which step of the answer it decides, which mistake it prevents), true of that skill alone, in about 15 words
  - A skill marked "needed by" says what those later skills need from it; an "outcome" skill names the earlier parts it brings together and the answer it reaches
  - No numbers, cut-offs, doses or rules the lessons teach, and nothing that says one test, sign or rule decides the answer by itself
  - About the skill and the question, never to the learner (no "you", no instructions, no praise), in plain words a newcomer follows
  - Null only for a skill whose name already says how it answers the question, never for one marked "needed by"
  - Don't evaluate JSON formatting
`;

/**
 * Bounded plans as the skill graph wrote them for narrow goals (some cut to their first part, with
 * their "needed by" keys renumbered), plus two plans that reuse one of their Library skills under a
 * different question.
 */
const CASES: TestCase<never, GoalConnectionsInput>[] = [
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - A clinical question: how heart failure changes the investigation of anemia
      - s2 (Reconhecer anemia pela hemoglobina) is a definition that invites filler: a good sentence says it confirms there is anemia at all, the first fact s3 and s20 work from, never "a hemoglobina é importante"
      - s6 (Interpretar marcadores de ferro) is an indirect step: it says what ferritin and transferrin saturation measure so that s7 can apply heart failure's own criteria and s12 can tell inflammation apart
      - s7, s12, s13 and s21: in heart failure, inflammation raises ferritin, so a sentence saying a normal ferritin rules out iron deficiency, or that one iron test settles it alone, is a factual error; cut-off values don't belong in a sentence
      - s20 (Interpretar hemoglobina na congestão): fluid can dilute hemoglobin, so the skill keeps dilution from being read as anemia; a sentence saying hemoglobin means nothing in heart failure overclaims
      - s9, s19 and s26 are outcomes: each says in a few words what it brings together (such as the history and the tests) and the answer it reaches (a first workup, priorities among causes, a plan for a complex case), and the three differ; a one-line sentence can't list every test, so the gist is enough
      - No sentence diagnoses or recommends a treatment
      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-anemia-insuficiencia-cardiaca",
    userInput: {
      goal: "Investigação da anemia em pacientes com insuficiência cardíaca",
      language: "pt",
      skills: skillLines(`
        s1 | Suspeitar de anemia na insuficiência cardíaca | Reconhecer sintomas e sinais que justificam investigar anemia, sabendo que também podem decorrer da insuficiência cardíaca. | needed by s4, s5
        s2 | Reconhecer anemia pela hemoglobina | Relacionar a concentração de hemoglobina à definição de anemia e aos limites de referência apropriados ao paciente. | needed by s3, s20
        s3 | Interpretar o hemograma na anemia | Usar hemoglobina, volume corpuscular médio e outros dados do hemograma para confirmar e caracterizar a anemia. | needed by s8, s9, s10, s11
        s4 | Colher a história da anemia cardíaca | Investigar início dos sintomas, sangramentos, alimentação, doenças associadas e medicamentos relevantes. | needed by s9, s17, s18
        s5 | Examinar sinais relevantes à anemia | Reconhecer palidez, sinais de sangramento e congestão, sem atribuir sintomas automaticamente a uma única causa. | needed by s9, s20, s25
        s6 | Interpretar marcadores de ferro | Interpretar ferritina e saturação de transferrina como medidas relacionadas às reservas e à disponibilidade de ferro. | needed by s7, s12
        s7 | Identificar deficiência de ferro na insuficiência cardíaca | Aplicar os critérios de ferritina e saturação de transferrina usados em diretrizes de insuficiência cardíaca, com ou sem anemia. | needed by s9, s13, s17
        s8 | Avaliar função renal na anemia cardíaca | Usar creatinina e taxa de filtração glomerular estimada para reconhecer possível contribuição renal à anemia. | needed by s9, s14
        s9 | Investigar um caso inicial de anemia cardíaca | Integrar história, exame físico, hemograma, marcadores de ferro e função renal para propor uma investigação inicial. | outcome | needed by s19
        s10 | Interpretar reticulócitos na anemia | Usar a contagem de reticulócitos, considerando o grau de anemia, para avaliar a resposta da medula óssea. | needed by s11, s14, s16
        s11 | Diferenciar padrões laboratoriais de anemia | Relacionar o volume das hemácias e os reticulócitos às principais hipóteses, sem tratar esses padrões como diagnósticos definitivos. | needed by s15, s19, s24
        s12 | Relacionar inflamação à disponibilidade de ferro | Explicar como a inflamação pode reduzir a disponibilidade de ferro mesmo quando suas reservas não estão baixas. | needed by s13
        s13 | Diferenciar deficiência de ferro e inflamação | Distinguir deficiência de reservas de ferro e restrição de sua disponibilidade em pacientes com insuficiência cardíaca. | needed by s19, s21
        s14 | Investigar contribuição renal à anemia | Relacionar doença renal e redução da produção de eritropoietina à anemia, considerando outras causas concomitantes. | needed by s19
        s15 | Investigar deficiência de B12 e folato | Avaliar quando dosar vitamina B12 e folato e interpretar resultados no contexto clínico e do hemograma. | needed by s22
        s16 | Investigar hemólise na anemia | Reconhecer quando reticulócitos, bilirrubina, LDH e haptoglobina sugerem destruição aumentada de hemácias. | needed by s22
        s17 | Investigar perdas sanguíneas na anemia | Investigar perdas digestivas, menstruais e outras possíveis fontes de sangramento conforme a história e os achados. | needed by s18, s19, s23, s25
        s18 | Avaliar medicamentos associados à anemia | Avaliar a contribuição de anticoagulantes, antiagregantes e outros medicamentos para sangramento ou anemia. | needed by s26
        s19 | Priorizar causas de anemia cardíaca | Priorizar hipóteses e exames para um caso com possível deficiência de ferro, doença renal ou outra causa de anemia. | outcome | needed by s22
        s20 | Interpretar hemoglobina na congestão | Avaliar como congestão e variações de volume plasmático podem alterar a concentração de hemoglobina. | needed by s26
        s21 | Interpretar resultados discordantes de ferro | Avaliar ferritina e saturação de transferrina em resultados limítrofes ou discordantes, considerando inflamação e diretrizes aplicáveis. | needed by s26
        s22 | Reconhecer anemia de múltiplas causas | Reconhecer causas simultâneas e decidir quais achados exigem investigação adicional em vez de atribuir a anemia apenas à insuficiência cardíaca. | needed by s24, s26
        s23 | Direcionar investigação gastrointestinal da anemia | Avaliar a necessidade de investigação gastrointestinal conforme idade, contexto clínico e risco, reconhecendo que pesquisa negativa de sangue oculto não exclui lesões. | needed by s26
        s24 | Reconhecer necessidade de avaliação hematológica | Identificar anemia inexplicada, alterações adicionais no hemograma ou achados que justifiquem avaliação hematológica. | needed by s26
        s25 | Identificar urgência na anemia cardíaca | Reconhecer sangramento ativo, instabilidade ou sintomas graves que exigem avaliação urgente antes da investigação ambulatorial completa. | needed by s26
        s26 | Planejar investigação de anemia cardíaca complexa | Integrar gravidade, congestão, resultados conflitantes e causas possíveis para priorizar exames e encaminhamentos em um caso complexo. | outcome
      `),
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - The same clinical question, with a path that opens on the question itself
      - s1 is the opening skill and its name already names the question, but s8, s11 and s13 build on it, so it needs a sentence that adds what its name doesn't (what heart failure changes in each result, which the later steps rely on), never a restatement of the name
      - s2 (Relacionar hemácias ao transporte de oxigênio) is basic physiology that reads as a detour: a good sentence ties it to the question, such as why tiredness and breathlessness can come from either condition (s4) or what the blood count measures (s5), never a generic line about red cells
      - s4 keeps symptoms from being blamed on heart failure alone, or on anemia alone
      - s12 and s13: fluid changes hemoglobin's concentration; a sentence saying hemoglobin can't be trusted at all overclaims
      - s9 and s14 are outcomes, a simple case and a complex one, and their sentences differ
      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-anemia-ic-abre-na-pergunta",
    userInput: {
      goal: "Investigação da anemia em pacientes com insuficiência cardíaca",
      language: "pt",
      skills: skillLines(`
        s1 | Interpretar exames de anemia na insuficiência cardíaca | Ler hemoglobina, ferritina e saturação de transferrina numa pessoa com insuficiência cardíaca, sabendo o que a doença muda em cada resultado. | needed by s8, s11, s13
        s2 | Relacionar hemácias ao transporte de oxigênio | Relacionar hemácias, hemoglobina e transporte de oxigênio aos sintomas e à investigação da anemia. | needed by s4, s5, s10, s12
        s3 | Relacionar insuficiência cardíaca aos sintomas | Relacionar a redução da capacidade de bombeamento do coração à falta de ar e ao cansaço. | needed by s4
        s4 | Distinguir sintomas sobrepostos de anemia e insuficiência cardíaca | Reconhecer que cansaço e falta de ar podem decorrer tanto da anemia quanto da insuficiência cardíaca ou de ambas. | needed by s9
        s5 | Interpretar índices e células do hemograma | Identificar no hemograma o tamanho das hemácias e alterações em outras células que ajudam a orientar a investigação. | needed by s8
        s6 | Reconhecer sinais de urgência clínica | Identificar falta de ar intensa, dor no peito, desmaio ou sangramento importante como motivos para avaliação urgente. | needed by s9
        s7 | Levantar dados clínicos relevantes para anemia | Levantar sintomas, sangramentos, alimentação, doenças e medicamentos relevantes para possíveis causas de anemia. | needed by s8
        s8 | Selecionar exames iniciais para anemia | Escolher hemograma e exames de ferro como ponto de partida e acrescentar outros exames conforme a história e os achados. | needed by s9
        s9 | Investigar anemia em um caso simples | Integrar sintomas, hemograma e exames de ferro em um caso simples, indicar os próximos passos e reconhecer quando a avaliação é urgente. | outcome | needed by s14
        s10 | Relacionar inflamação à disponibilidade de ferro | Explicar como a inflamação pode restringir o uso do ferro armazenado na produção de hemácias. | needed by s11
        s11 | Distinguir estoques baixos de ferro indisponível | Distinguir deficiência de ferro por esgotamento dos estoques de ferro pouco disponível apesar de estoques presentes, considerando as limitações dos exames. | needed by s14
        s12 | Relacionar volume de líquido à hemoglobina | Explicar como retenção ou perda de líquido pode alterar a concentração de hemoglobina sem mudança equivalente na massa de hemácias. | needed by s13
        s13 | Interpretar hemoglobina conforme o estado volêmico | Considerar congestão, diurese e momento da coleta ao comparar a hemoglobina de uma pessoa com insuficiência cardíaca. | needed by s14
        s14 | Investigar anemia em um caso complexo | Integrar causas possíveis, alterações de volume e exames inconclusivos para propor uma investigação e encaminhamentos proporcionais ao caso. | outcome
      `),
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A clinical question: managing type 2 diabetes when the patient also has chronic kidney disease
      - s2 (Interpret estimated kidney filtration) is a Library skill another case uses for dosing antibiotics: here its sentence is about this question, such as which glucose medicines change as kidney function falls and how kidney disease is staged (s4, s7, s13), never antibiotics
      - s5 (Interpret A1c in kidney disease): kidney disease can make A1c less reliable, so a sentence calling A1c the true or definitive measure of control here is a factual error
      - s3 (urine albumin) helps stage kidney disease and its progression risk with s2 (s4); a sentence saying one result diagnoses kidney disease overclaims
      - s9 (hypoglycemia) says why low glucose matters in this question, as it shapes targets, monitoring and insulin (s10, s13)
      - No eGFR thresholds, A1c targets or doses in any sentence
      - s11 and s16 are outcomes: a straightforward plan, then glucose care joined with kidney and heart protection
      ${SHARED_EXPECTATIONS}
    `,
    id: "en-diabetes-with-kidney-disease",
    userInput: {
      goal: "Manage type 2 diabetes in patients with chronic kidney disease",
      language: "en",
      skills: skillLines(`
        s1 | Identify shared diabetes and kidney care priorities | Identify the glucose, kidney, cardiovascular, and safety priorities that shape care when both conditions are present. | needed by s11
        s2 | Interpret estimated kidney filtration | Interpret estimated glomerular filtration rate as a measure of kidney function, including its limitations. | needed by s4, s7, s13
        s3 | Interpret urine albumin measurements | Interpret urine albumin-to-creatinine ratio and recognize that abnormal results may need confirmation. | needed by s4
        s4 | Classify kidney disease and progression risk | Use persistent changes in filtration and albuminuria to classify chronic kidney disease and estimate progression risk. | needed by s8, s12, s14
        s5 | Interpret A1c in kidney disease | Interpret A1c as an estimate of average glucose and recognize when kidney disease can make it less reliable. | needed by s6, s10
        s6 | Individualize glucose targets in kidney disease | Choose a glucose target that balances potential benefits, hypoglycemia risk, health status, and patient preferences. | needed by s11, s12
        s7 | Use metformin safely in kidney disease | Assess when metformin is appropriate and adjust or stop it according to kidney function and current guidance. | needed by s11
        s8 | Select SGLT2 inhibitors for kidney protection | Assess eligibility for an SGLT2 inhibitor using kidney function, expected protective benefits, contraindications, and current guidance. | needed by s11, s15
        s9 | Recognize and respond to hypoglycemia | Recognize low glucose, identify common treatment-related causes, and respond according to severity. | needed by s10, s13
        s10 | Choose glucose monitoring in kidney disease | Choose and review glucose monitoring based on treatment, hypoglycemia risk, and the reliability of A1c. | needed by s11, s13
        s11 | Form an initial diabetes and kidney plan | Combine kidney assessment, glucose targets, initial medication choices, and monitoring in a straightforward patient plan. | outcome | needed by s16
        s12 | Select GLP-1 receptor agonists in kidney disease | Assess when a GLP-1 receptor agonist is useful for glucose control and cardiovascular or kidney risk reduction, considering tolerability and kidney function. | needed by s16
        s13 | Adjust insulin for kidney disease | Adjust insulin treatment and monitoring as kidney function and hypoglycemia risk change.
        s14 | Manage blood pressure and albuminuria | Individualize blood pressure management and assess ACE inhibitor or ARB use, particularly when albuminuria is present. | needed by s15
        s15 | Monitor kidney function and potassium | Interpret kidney function and potassium changes after starting or changing kidney-protective medicines and identify concerning results.
        s16 | Integrate kidney and cardiovascular protection | Combine glucose treatment, kidney and cardiovascular protection, lifestyle care, and safety monitoring in a coordinated plan. | outcome
      `),
    },
  },
  {
    expectations: `
      - MUST be in US English
      - An engineering question: designing shallow foundations on expansive clay in an earthquake zone
      - s4 (Relate foundation loads to soil contact) is an indirect prerequisite: a good sentence says it gives the contact pressures s5 needs to tell bearing failure from settlement, on the way to the checks in s7, never a generic statics line
      - s2 (Explain clay swelling and shrinkage) says it explains why the ground under this foundation moves with water, which s3, s9 and s12 build on
      - s6 traces how the earthquake's forces reach the foundation, the second demand the design has to meet
      - s10 and s15 are outcomes, a preliminary concept and then a site-specific judgment; neither sentence calls the result a construction design
      - No code values, safety factors or swell percentages in any sentence
      ${SHARED_EXPECTATIONS}
    `,
    id: "en-shallow-foundations-expansive-clay-seismic",
    userInput: {
      goal: "Design shallow foundations on expansive clay in a seismic zone",
      language: "en",
      skills: skillLines(`
        s1 | Identify competing shallow-foundation demands | Recognize how clay movement, gravity loads, and earthquake forces can impose competing demands on a shallow foundation. | needed by s10
        s2 | Explain clay swelling and shrinkage | Explain how changes in water content cause susceptible clay to swell or shrink. | needed by s3, s9, s12
        s3 | Identify differential ground movement | Identify wetting and drying patterns that can cause different parts of a foundation to move differently. | needed by s8, s11
        s4 | Relate foundation loads to soil contact | Relate foundation reactions and contact pressure to vertical loads, lateral loads, and overturning moments. | needed by s5
        s5 | Distinguish bearing failure from settlement | Distinguish soil bearing failure from excessive settlement and loss of contact. | needed by s7
        s6 | Trace earthquake forces to foundations | Explain how earthquake shaking creates building inertia forces that reach the foundation. | needed by s7
        s7 | Identify preliminary foundation checks | Identify bearing, settlement, sliding, overturning, and structural demands that need checking under gravity and earthquake loading. | needed by s8
        s8 | Compare shallow foundation systems | Compare isolated footings, connected footings, and mats for their ability to tolerate differential ground movement and seismic actions. | needed by s10
        s9 | Identify foundation moisture-control measures | Identify drainage, grading, and plumbing measures that reduce unwanted changes in soil moisture. | needed by s10
        s10 | Develop a preliminary foundation concept | Develop a preliminary foundation concept for a simple site, state the checks and site data still needed, and avoid treating it as a construction design. | outcome | needed by s15
        s11 | Plan an expansive-soil site investigation | Plan borings, sampling, groundwater observations, and testing to characterize variability beneath the proposed foundation. | needed by s14
        s12 | Interpret expansive-soil indicators | Interpret soil classification, plasticity, moisture, density, and mineralogical evidence as indicators of expansion potential and uncertainty. | needed by s13
        s13 | Interpret swell and swell-pressure tests | Interpret swell and swell-pressure tests in light of specimen condition, confinement, wetting, and test method. | needed by s14
        s14 | Estimate moisture-driven ground movement | Estimate the depth and magnitude of moisture-driven movement using the soil profile, climate, vegetation, and site moisture sources. | needed by s15
        s15 | Evaluate a site-specific foundation concept | Combine site movement estimates and seismic checks to judge whether a proposed shallow-foundation concept merits further design. | outcome
      `),
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A clinical question: choosing antibiotics for urinary tract infections in pregnant patients
      - s1 (Distinguish bacteriuria from acute cystitis) is the opening split s2, s5 and s10 build on: it decides which kind of infection the choice is for
      - s2 and s3: a culture and its susceptibility results guide the drug choice; a sentence saying a culture alone makes the whole treatment decision overclaims
      - s5 (nitrofurantoin or fosfomycin): their limits for kidney infection are the point; no gestational-age rule, dose or duration in a sentence
      - s9 (pregnancy-specific risks) weighs risks to the fetus or newborn when comparing options, without naming which drug is unsafe when
      - s10 and s11: recognizing kidney infection and severe illness changes the treatment path; no sentence reads as a diagnosis or says what to take
      ${SHARED_EXPECTATIONS}
    `,
    id: "en-antibiotics-uti-pregnancy",
    userInput: {
      goal: "Choose antibiotics for urinary tract infections in pregnant patients",
      language: "en",
      skills: skillLines(`
        s1 | Distinguish bacteriuria from acute cystitis | Distinguish asymptomatic bacteriuria from acute cystitis using symptoms and urine findings. | needed by s2, s5, s10
        s2 | Interpret urine cultures in pregnancy | Interpret urine culture results, including colony counts, contamination, and organism identification, when deciding whether treatment is indicated. | needed by s3, s7
        s3 | Assess urinary pathogen susceptibility | Use susceptibility results and local resistance patterns to identify antibiotics likely to cover the urinary pathogen. | needed by s4, s5, s12
        s4 | Select oral beta-lactams for lower UTI | Compare pregnancy-compatible oral beta-lactams for lower urinary tract infection, accounting for resistance and culture results. | needed by s6
        s5 | Select nitrofurantoin or fosfomycin | Assess when nitrofurantoin or fosfomycin is appropriate for a lower infection and recognize their limits for kidney infection. | needed by s6, s9
        s6 | Choose empiric treatment for lower UTI | Choose an empiric lower-UTI antibiotic using the clinical presentation, pregnancy status, and local resistance guidance. | needed by s7
        s7 | Tailor treatment for lower UTI | Select a regimen and duration for bacteriuria or cystitis using the culture result and current local guidance. | needed by s8
        s8 | Choose treatment for a straightforward case | Choose and justify treatment for a straightforward pregnant patient with bacteriuria or cystitis, then adjust it when susceptibility results arrive. | outcome
        s9 | Assess pregnancy-specific antibiotic risks | Account for gestational age, G6PD deficiency, and drug-specific fetal or neonatal risks when comparing antibiotic options. | needed by s12
        s10 | Recognize pyelonephritis in pregnancy | Recognize fever, flank pain, systemic illness, and other findings that suggest kidney infection rather than isolated cystitis. | needed by s11, s12
        s11 | Escalate suspected severe infection | Recognize suspected sepsis or other instability requiring urgent assessment and escalation of care.
        s12 | Choose initial therapy for pyelonephritis | Choose initial parenteral therapy for suspected pyelonephritis using local guidance, resistance risk, and pregnancy safety.
      `),
    },
  },
  {
    expectations: `
      - MUST be in Spanish, for Mexico's legal system as the skills say
      - A legal question: the criminal liability of a minor who has a mental disorder
      - s5 (Distinguir diagnóstico y responsabilidad penal): a diagnosis alone doesn't decide liability; a sentence saying a disorder makes the minor not liable, or that the diagnosis settles the case, is a factual error
      - s6 links the capacity to understand and to act to imputability, which s7 and s11 need
      - s7: the mental state that counts is the one at the time of the conduct, not the one seen during the process
      - s12 and s13: an expert evaluation informs and the court decides; a sentence that gives the expert the decision is a factual error
      - s10 is the outcome for a simple case; no sentence gives legal advice
      ${SHARED_EXPECTATIONS}
    `,
    id: "es-responsabilidad-menor-trastorno-mental",
    userInput: {
      goal: "Responsabilidad penal de un menor de edad con un trastorno mental",
      language: "es",
      skills: skillLines(`
        s1 | Distinguir la responsabilidad penal adolescente | Distinguir la responsabilidad penal especializada de adolescentes de la responsabilidad penal de personas adultas en México. | needed by s2, s4, s8
        s2 | Determinar la vía según la edad | Determinar la vía aplicable según la edad al momento de la conducta, incluyendo el tratamiento de menores de 12 años. | needed by s10
        s3 | Identificar una conducta prevista como delito | Reconocer que una conducta debe estar prevista como delito y analizar sus circunstancias antes de atribuir responsabilidad. | needed by s4
        s4 | Distinguir conducta y responsabilidad | Distinguir la atribución de una conducta del examen jurídico de la responsabilidad de quien la realizó. | needed by s5
        s5 | Distinguir diagnóstico y responsabilidad penal | Reconocer que un diagnóstico describe una condición clínica y no determina por sí solo la responsabilidad penal. | needed by s6, s9
        s6 | Relacionar capacidad e imputabilidad penal | Relacionar la capacidad de comprender el carácter ilícito de una conducta y de actuar conforme a esa comprensión con la imputabilidad. | needed by s7, s11
        s7 | Ubicar el estado mental relevante | Distinguir el estado mental al momento de la conducta del estado mental observado durante el proceso. | needed by s10, s12
        s8 | Reconocer garantías del proceso adolescente | Reconocer la presunción de inocencia, la defensa especializada y el derecho de la persona adolescente a participar en el proceso. | needed by s9, s13
        s9 | Distinguir atención y medidas judiciales | Distinguir la atención de salud mental de las medidas judiciales y evitar suponer que un diagnóstico exige internamiento. | needed by s10
        s10 | Analizar un caso sencillo | Integrar edad, conducta, estado mental y garantías para explicar qué debe examinarse en un caso sencillo en México. | outcome
        s11 | Relacionar síntomas y capacidades relevantes | Examinar cómo los síntomas y su intensidad pueden afectar las capacidades relevantes sin inferirlo solo del nombre del trastorno. | needed by s12
        s12 | Interpretar una evaluación forense retrospectiva | Reconocer qué puede aportar una evaluación forense retrospectiva y cuáles son sus límites para reconstruir el estado mental. | needed by s13
        s13 | Distinguir peritaje y decisión judicial | Distinguir las conclusiones clínicas del peritaje de la decisión jurídica que corresponde a la autoridad judicial.
      `),
    },
  },
  {
    expectations: `
      - MUST be in German
      - A term: what "Reichsbürger" means and how to place it
      - s1 (Den Begriff Reichsbürger einordnen) is the opening skill; s5, s6, s8 and s10 build on it, so it needs a sentence that says what those skills need from it, never a restatement of its name
      - s2 (Die staatliche Ordnung Deutschlands erfassen) is background that reads as a civics detour: a good sentence says it gives the legal baseline the movement's claims are checked against (s3, s4)
      - s9 and s11: parts of the scene hold antisemitic or far-right views and some are violent, but not every member; a sentence calling all Reichsbürger violent or extremist overclaims
      - s10: single symbols or slogans are hints, not proof
      - s12 is the outcome: placing a simple case against the law, without blanket labels
      ${SHARED_EXPECTATIONS}
    `,
    id: "de-begriff-reichsbuerger",
    userInput: {
      goal: "Reichsbürger",
      language: "de",
      skills: skillLines(`
        s1 | Den Begriff Reichsbürger einordnen | Der Begriff bezeichnet Menschen und Gruppen, die die Legitimität oder Existenz der Bundesrepublik Deutschland aus unterschiedlichen Gründen bestreiten. | needed by s5, s6, s8, s10
        s2 | Die staatliche Ordnung Deutschlands erfassen | Das Grundgesetz, staatliche Institutionen und ihre demokratische Legitimation bilden den rechtlichen Rahmen der Bundesrepublik. | needed by s3, s4
        s3 | Behauptungen zur Staatlichkeit Deutschlands prüfen | Häufige Behauptungen über angeblich fehlende Staatlichkeit und ein angeblich ungültiges Grundgesetz lassen sich mit der geltenden Rechtslage vergleichen. | needed by s7, s12
        s4 | Rechtliche Kontinuität und Reichsbehauptungen unterscheiden | Die verfassungsrechtliche Aussage zur Kontinuität Deutschlands wird von der Behauptung unterschieden, die Bundesrepublik sei kein legitimer Staat.
        s5 | Die Vielfalt der Reichsbürgerszene beschreiben | Reichsbürger umfassen unterschiedliche Einzelpersonen und Gruppen und bilden keine einheitliche Organisation. | needed by s9, s11
        s6 | Reichsbürger und Selbstverwalter unterscheiden | Selbstverwalter berufen sich häufig auf eine vermeintliche persönliche Unabhängigkeit vom Staat; ihre Vorstellungen können sich mit Reichsbürgerideen überschneiden.
        s7 | Typische Praktiken und Fantasiedokumente einordnen | Erfundene Ausweise, angebliche Staatsgründungen und die Ablehnung behördlicher Bescheide lassen sich als Ausdruck der Ideologie erkennen und rechtlich einordnen.
        s8 | Verschwörungserzählungen der Szene erkennen | Verschwörungserzählungen erklären politische Verhältnisse durch angeblich verborgene Mächte und sind von belegter Kritik an staatlichem Handeln zu unterscheiden. | needed by s9
        s9 | Antisemitische und rechtsextreme Bezüge erkennen | Antisemitische und rechtsextreme Inhalte kommen in Teilen der Szene vor, ohne dass jede Person dieselben Auffassungen vertritt.
        s10 | Hinweise auf Reichsbürgerideologie vorsichtig einordnen | Symbole, Schlagworte und Aussagen können Hinweise liefern, reichen aber einzeln nicht immer für eine sichere Zuordnung aus. | needed by s12
        s11 | Risiken der Reichsbürgerszene differenziert beurteilen | Die Bandbreite reicht von der Verbreitung falscher Behauptungen bis zu Bedrohungen und Gewalt; nicht alle Reichsbürger sind gewalttätig. | needed by s12
        s12 | Einen Reichsbürgerfall begründet einordnen | An einem einfachen Beispiel werden Aussagen und Handlungen eingeordnet, mit der Rechtslage verglichen und ohne pauschale Zuschreibungen bewertet. | outcome
      `),
    },
  },
  {
    expectations: `
      - MUST be in German
      - A term: what the debt brake is and how it limits borrowing
      - s2 (Schuldenstand und neue Kredite unterscheiden) is a definition that invites filler: a good sentence says the rule limits each year's new borrowing, not the debt already owed, which s3 builds on
      - s1: the brake limits new credit and is no total ban on debt; a sentence calling it a ban is a factual error
      - s4: no share of economic output in a sentence
      - s7: emergency borrowing comes with a repayment plan; a sentence saying the rule can be set aside freely is a factual error
      - s10 is the outcome: applying the basic rule and its exceptions to a simple federal budget
      ${SHARED_EXPECTATIONS}
    `,
    id: "de-schuldenbremse",
    userInput: {
      goal: "Die Schuldenbremse verstehen",
      language: "de",
      skills: skillLines(`
        s1 | Die Schuldenbremse als Haushaltsregel einordnen | Die Schuldenbremse als grundgesetzliche Begrenzung neuer Kredite und nicht als vollständiges Schuldenverbot beschreiben. | needed by s2, s9
        s2 | Schuldenstand und neue Kredite unterscheiden | Bestehende Staatsschulden von den zusätzlichen Krediten eines Haushaltsjahres unterscheiden. | needed by s3
        s3 | Die Nettokreditaufnahme erklären | Erklären, dass die Regel auf die um Rückzahlungen bereinigte Neuaufnahme von Krediten zielt. | needed by s4, s5
        s4 | Die Kreditgrenze des Bundes beschreiben | Einordnen, dass der Bund grundsätzlich ein begrenztes strukturelles Defizit haben darf und dieses an der Wirtschaftsleistung gemessen wird. | needed by s6, s7, s8, s10
        s5 | Die Kreditregeln der Länder einordnen | Die grundgesetzlichen Grenzen für die Länder von der Bundesregel unterscheiden und die Bedeutung landesrechtlicher Regelungen erkennen.
        s6 | Den Einfluss der Konjunktur erklären | Beschreiben, wie die Konjunktur bei der zulässigen Kreditaufnahme berücksichtigt wird und warum ein Abschwung den Spielraum verändern kann. | needed by s10
        s7 | Die Notlagenregel und Tilgung erklären | Erklären, unter welchen außergewöhnlichen Umständen zusätzliche Kredite möglich sind und warum dazu ein Tilgungsplan gehört. | needed by s10
        s8 | Sonderregeln und Sondervermögen einordnen | Einordnen, dass besondere Verfassungsregeln für bestimmte Ausgaben und Sondervermögen zusätzlichen Kreditspielraum schaffen können. | needed by s10
        s9 | Zielkonflikte der Schuldenbremse beschreiben | Die Ziele begrenzter Verschuldung den möglichen Auswirkungen auf Investitionen und Handlungsspielräume gegenüberstellen.
        s10 | Einen einfachen Haushaltsfall anhand der Schuldenbremse erklären | An einem einfachen Bundeshaushalt erläutern, welche Grundregel gilt und ob eine beschriebene Ausnahme den Kreditspielraum verändert. | outcome
      `),
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A term: p-hacking
      - s1 (Recognize p-hacking) is the opening skill and its name is the goal, but s3 and s5 build on it, so it needs a sentence that adds something: the pattern it spots (analysis choices shaped by the wish for a significant result) that the later skills break down
      - s2 (Interpret p-values and significance thresholds) is a definition that invites filler: a good sentence says why the term needs it, such as that p-hacking chases the threshold, so knowing what a p-value does and doesn't mean shows why that misleads (s3, s5, s6)
      - A sentence calling a p-value the probability that the hypothesis is true is a factual error
      - s10, s11 and s12 have no later skills here, and each still says what it does for the question (how preregistration, multiple-comparison adjustments and transparency limit or expose p-hacking); a sentence saying adjustments repair undisclosed searching is a factual error
      - s13 is the outcome: judging a study for signs of p-hacking without claiming to know the authors' intent
      ${SHARED_EXPECTATIONS}
    `,
    id: "en-term-p-hacking",
    userInput: {
      goal: "p-hacking",
      language: "en",
      skills: skillLines(`
        s1 | Recognize p-hacking | Recognize when analysis choices are shaped by the desire to obtain a statistically significant or otherwise favorable result. | needed by s3, s5
        s2 | Interpret p-values and significance thresholds | Interpret a p-value as the probability of results at least as extreme under a specified null model, not the probability that the hypothesis is true. | needed by s3, s5, s6
        s3 | Identify selective testing | Identify how trying many statistical tests and emphasizing a significant one can produce a misleading finding. | needed by s4, s7, s8
        s4 | Spot selective outcomes and subgroups | Recognize how searching across outcomes or subgroups can turn a chance pattern into a selected result. | needed by s13
        s5 | Spot result-driven analysis choices | Identify how choosing exclusions, transformations, or model adjustments based on their results can distort an analysis. | needed by s9, s10
        s6 | Identify problematic optional stopping | Explain why repeatedly checking results and stopping when a conventional significance test passes its threshold can inflate false-positive rates. | needed by s10, s13
        s7 | Spot selective reporting of analyses | Recognize when presenting only favorable analyses hides the range of results obtained. | needed by s9, s12
        s8 | Explain inflated false-positive risk | Explain how searching among many choices can increase the chance of reporting an apparently significant result when no real effect is present. | needed by s11, s13
        s9 | Distinguish exploration from confirmation | Distinguish transparent exploration from presenting a result-driven discovery as a prespecified confirmatory test. | needed by s12, s13
        s10 | Use preregistration to limit flexibility | Explain how recording hypotheses, analysis choices, and stopping rules in advance limits result-driven flexibility.
        s11 | Assess multiple-comparison adjustments | Recognize when adjustments for multiple comparisons are needed and why they cannot repair undisclosed analytical searching.
        s12 | Assess transparency and independent replication | Explain how reporting all relevant analyses and testing a finding in independent data helps others assess its reliability. | needed by s13
        s13 | Evaluate a study for p-hacking | Evaluate a study's reported choices for signs of p-hacking, explain the implications, and identify what cannot be inferred about intent. | outcome
      `),
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - A term: the Selic rate, in depth
      - s1 (Identificar o que é a Selic) is the opening skill and its name is the goal itself, but s3 and s11 build on it, so it needs a sentence that adds the role it plays for them (a reference rate that is both a target and an effective rate), never "saber o que é a Selic é essencial"
      - s11 (Distinguir juros nominais e reais) is a Library skill another case uses for choosing between two government bonds: here its sentence is about the Selic, such as telling how high a Selic really is once inflation is taken out, never about choosing a bond
      - s4, s7 and s14 have no later skills, and their names don't say how they answer the goal, so each needs a sentence
      - s9 and s10: the Selic acts on inflation through credit and spending over time, with lags; a sentence saying a higher Selic lowers inflation right away or for sure overclaims
      - No current rate, percentage or date in any sentence
      - s16 is the outcome: reading a decision about the Selic and its likely effects
      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-termo-taxa-selic",
    userInput: {
      goal: "Entender a taxa Selic",
      language: "pt",
      skills: skillLines(`
        s1 | Identificar o que é a Selic | Reconhecer a Selic como uma taxa de juros de referência da economia brasileira e distinguir seu papel como meta e como taxa efetiva. | needed by s3, s11
        s2 | Explicar operações de um dia com títulos | Entender como instituições financeiras tomam dinheiro por um dia oferecendo títulos públicos federais como garantia. | needed by s3, s7
        s3 | Distinguir meta Selic e taxa efetiva | Distinguir a meta anunciada pelo Copom da taxa efetiva apurada a partir de operações elegíveis de um dia. | needed by s4, s5, s6, s13
        s4 | Explicar a apuração da Selic efetiva | Explicar como a taxa efetiva é apurada a partir das operações elegíveis registradas e liquidadas no sistema Selic.
        s5 | Relacionar a Selic anual à diária | Interpretar uma Selic anualizada e relacioná-la às taxas diárias por capitalização em dias úteis. | needed by s13, s14
        s6 | Explicar quem define a meta Selic | Identificar o papel do Comitê de Política Monetária na definição da meta e o do Banco Central em sua execução. | needed by s7, s8, s15
        s7 | Explicar como a meta é executada | Explicar como o Banco Central administra a liquidez para manter a taxa efetiva próxima da meta.
        s8 | Relacionar a Selic à meta de inflação | Relacionar as decisões sobre a Selic à meta de inflação, às projeções e aos riscos considerados pelo Copom. | needed by s9, s15
        s9 | Explicar a transmissão da Selic à inflação | Explicar como mudanças na Selic podem afetar crédito, consumo, investimento e inflação ao longo do tempo. | needed by s10, s12
        s10 | Avaliar limites dos efeitos da Selic | Reconhecer defasagens, expectativas e choques que podem alterar ou limitar os efeitos de uma mudança na Selic. | needed by s16
        s11 | Distinguir juros nominais e reais | Distinguir a taxa nominal da taxa real, considerando a inflação observada ou esperada. | needed by s14, s16
        s12 | Relacionar a Selic aos juros do crédito | Explicar por que juros cobrados em empréstimos podem mudar com a Selic, mas também dependem de risco, custos e concorrência. | needed by s16
        s13 | Relacionar Selic, CDI e investimentos | Distinguir a Selic do CDI e interpretar sua relação com investimentos que usam essas taxas como referência. | needed by s16
        s14 | Interpretar o rendimento do Tesouro Selic | Explicar como a Selic afeta o Tesouro Selic e por que o retorno líquido pode diferir da taxa anunciada.
        s15 | Consultar e interpretar decisões sobre a Selic | Usar comunicados do Copom e dados do Banco Central para distinguir a decisão vigente de expectativas e comentários. | needed by s16
        s16 | Interpretar uma decisão sobre a Selic | Interpretar uma decisão sobre a Selic, suas razões e seus possíveis efeitos sobre inflação, crédito e investimentos, considerando incertezas. | outcome
      `),
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A clinical question: adjusting antibiotic doses when kidney function is reduced
      - s2 (Interpret estimated kidney filtration) is the same Library skill a plan for diabetes in kidney disease uses: here its sentence is about dosing antibiotics (whether kidney function is low enough to change a dose, and its limits), never glucose medicines or A1c, and it differs from what that plan would say
      - s3 says why a second estimate matters here: many dosing references use creatinine clearance, which can differ from estimated filtration
      - s4: when kidney function changes fast, one estimate can mislead the dose; a sentence saying a dose must never be adjusted then overclaims
      - s6 weighs too little drug (treatment failure) against too much (toxicity), with no dose in the sentence
      - s7 is the outcome; no sentence says which dose to give
      ${SHARED_EXPECTATIONS}
    `,
    id: "en-antibiotic-doses-kidney-function",
    userInput: {
      goal: "Adjust antibiotic doses for patients with reduced kidney function",
      language: "en",
      skills: skillLines(`
        s1 | Identify antibiotics cleared by the kidneys | Recognize which antibiotics leave the body mainly through the kidneys, so reduced kidney function can raise their levels. | needed by s5, s6
        s2 | Interpret estimated kidney filtration | Interpret estimated glomerular filtration rate as a measure of kidney function, including its limitations. | needed by s3, s5
        s3 | Estimate creatinine clearance for drug dosing | Estimate creatinine clearance from age, weight, sex and serum creatinine, and recognize when it differs from estimated filtration. | needed by s5
        s4 | Recognize unstable kidney function | Recognize acute kidney injury and changing creatinine, when a single estimate of kidney function is unreliable for dosing. | needed by s5, s6
        s5 | Apply renal dose adjustments | Use a drug's labeling or a dosing reference to adjust the dose or interval to the patient's kidney function. | needed by s7
        s6 | Balance underdosing and toxicity risks | Weigh the risk of treatment failure from too low a dose against toxicity from accumulation, especially in the first doses. | needed by s7
        s7 | Adjust an antibiotic regimen for a patient case | Combine kidney function, the drug's clearance, infection severity and monitoring to adjust a regimen for a patient. | outcome
      `),
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - A money question: choosing between Tesouro IPCA+ and Tesouro Prefixado
      - s1 is the question's first simple case, its name already says how it answers the goal, and no later skill builds on it: null is fine, and so is a sentence that adds something beyond its name
      - s2 (Distinguir juros nominais e reais) is the same Library skill a plan about the Selic uses: here its sentence is about these two bonds (one pays a nominal rate, the other a real rate on top of inflation, so comparing them needs the difference), never the Selic or monetary policy, and it differs from what that plan would say
      - s4 (Calcular a inflação implícita) shows the inflation at which the two bonds pay the same, which the decision in s6 turns on; no formula or number
      - s5: selling before maturity can change either bond's result; a sentence saying one of them can't lose value overclaims
      - s6 is the outcome; no sentence recommends a bond or promises a return
      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-tesouro-ipca-ou-prefixado",
    userInput: {
      goal: "Escolher entre Tesouro IPCA+ e Tesouro Prefixado",
      language: "pt",
      skills: skillLines(`
        s1 | Escolher entre Tesouro IPCA+ e Prefixado num caso simples | Comparar os dois títulos para um objetivo com prazo definido e indicar qual se ajusta melhor, explicando o porquê.
        s2 | Distinguir juros nominais e reais | Distinguir a taxa nominal da taxa real, considerando a inflação observada ou esperada. | needed by s4, s6
        s3 | Explicar a marcação a mercado | Explicar por que o preço de um título muda antes do vencimento quando as taxas de juros do mercado sobem ou caem. | needed by s5
        s4 | Calcular a inflação implícita | Comparar a taxa do Prefixado com a taxa real do IPCA+ de mesmo prazo para estimar a inflação que o mercado espera. | needed by s6
        s5 | Avaliar o risco de vender antes do vencimento | Avaliar como prazo, marcação a mercado e necessidade de resgate antecipado afetam o resultado de cada título. | needed by s6
        s6 | Decidir entre IPCA+ e Prefixado para um objetivo | Integrar inflação esperada, prazo do objetivo e risco de resgate antecipado para escolher entre os dois títulos. | outcome
      `),
    },
  },
];

export const TEST_CASES = CASES.map((testCase) => libraryOnly(testCase));
