import { type OfficialText } from "../../requirement-contract";

const READ_ON = "2026-12-26";

export const SAFETY_DIRECTIVE: OfficialText = {
  articles: {
    "art. 10(1)(a)":
      "the safety and health risks and protective and preventive measures and activities in respect of both the undertaking and/ or establishment in general and each type of workstation and/ or job",
    "art. 10(1)(b)": "the measures taken pursuant to Article 8 (2).",
    "art. 12(1)":
      "The employer shall ensure that each worker receives adequate safety and health training, in particular in the form of information and instructions specific to his workstation or job: … on recruitment … in the event of a transfer or a change of job … in the event of the introduction of new work equipment or a change in equipment … in the event of the introduction of any new technology. … adapted to take account of new or changed risks … repeated periodically if necessary.",
    "art. 12(3)":
      "Workers' representatives with a specific role in protecting the safety and health of workers shall be entitled to appropriate training.",
    "art. 12(4)":
      "may not be at the workers' expense or at that of the workers' representatives. … must take place during working hours.",
    "art. 13(2)(d)":
      "immediately inform the employer and/ or the workers with specific responsibility for the safety and health of workers of any work situation they have reasonable grounds for considering represents a serious and immediate danger",
    "art. 2(1) and 3(a)":
      "This Directive shall apply to all sectors of activity, both public and private … any person employed by an employer, including trainees and apprentices but excluding domestic servants",
    "art. 8(1) to (3)":
      "take the necessary measures for first aid, fire-fighting and evacuation of workers … designate the workers required to implement such measures. … give instructions to enable workers in the event of serious, imminent and unavoidable danger to stop work and/ or immediately to leave the work place",
    "art. 8(2)":
      "designate the workers required to implement such measures. … The number of such workers, their training and the equipment available to them shall be adequate, taking account of the size and/ or specific hazards of the undertaking and/ or establishment.",
    "art. 8(3) to (5)":
      "immediately to leave the work place and proceed to a place of safety … may not be placed at any disadvantage because of their action",
    "art. 9(1)(a)": "be in possession of an assessment of the risks to safety and health at work",
  },
  id: "safety-directive",
  name: "Directive 89/391",
  readOn: READ_ON,
  title:
    "Directive 89/391/EEC on measures to encourage improvements in the safety and health of workers at work",
  url: "https://eur-lex.europa.eu/eli/dir/1989/391/2008-12-11",
};

export const SCREEN_DIRECTIVE: OfficialText = {
  articles: {
    Annex:
      "The work chair shall be stable and allow the operator easy freedom of movement and a comfortable position.",
    "art. 1(3)":
      "This Directive shall not apply to: … ‘portable’ systems not in prolonged use at a workstation … calculators, cash registers and any equipment having a small data or measurement display",
    "art. 2(c)":
      "who habitually uses display screen equipment as a significant part of his normal work.",
    "art. 3":
      "Employers shall be obliged to perform an analysis of workstations in order to evaluate the safety and health conditions to which they give rise for their workers, particularly as regards possible risks to eyesight, physical problems and problems of mental stress.",
    "art. 6(1)":
      "workers shall receive information on all aspects of safety and health relating to their workstation, in particular information on such measures applicable to workstations as are implemented under Articles 3, 7 and 9.",
    "art. 6(1) and (2)":
      "workers shall receive information on all aspects of safety and health relating to their workstation … every worker shall also receive training in use of the workstation",
    "art. 6(2)":
      "every worker shall also receive training in use of the workstation before commencing this type of work and whenever the organization of the workstation is substantially modified.",
    "art. 7 and 9":
      "daily work on a display screen is periodically interrupted by breaks or changes of activity reducing the workload at the display screen. … Workers shall be entitled to an appropriate eye and eyesight test",
  },
  id: "screen-directive",
  name: "Directive 90/270",
  readOn: READ_ON,
  title:
    "Directive 90/270/EEC on the minimum safety and health requirements for work with display screen equipment",
  url: "https://eur-lex.europa.eu/eli/dir/1990/270/2019-07-26",
};

export const CHEMICALS_DIRECTIVE: OfficialText = {
  articles: {
    "article 8(1)":
      "training and information on appropriate precautions and actions to be taken in order to safeguard themselves and other workers at the workplace … access to any safety data sheet provided by the supplier … updated to take account of changing circumstances.",
  },
  id: "chemicals-directive",
  name: "Directive 98/24",
  readOn: READ_ON,
  title: "Council Directive 98/24/EC on the risks of chemical agents at work, as amended",
  url: "https://eur-lex.europa.eu/eli/dir/1998/24/2019-07-26",
};

export const INFECTIONS_DIRECTIVE: OfficialText = {
  articles: {
    "article 10(1)":
      "Employers shall provide written instructions at the workplace and, if appropriate, display notices",
    "article 3(1)":
      "This Directive shall apply to activities in which workers are or are potentially exposed to biological agents as a result of their work.",
    "article 9(1)":
      "potential risks to health … precautions to be taken to prevent exposure … hygiene requirements … wearing and use of protective equipment and clothing … steps to be taken by workers in the case of incidents and to prevent incidents.",
    "article 9(2)":
      "given at the beginning of work involving contact with biological agents … adapted to take account of new or changed risks … repeated periodically if necessary.",
  },
  id: "biological-agents-directive",
  name: "Directive 2000/54",
  readOn: READ_ON,
  title: "Directive 2000/54/EC on biological agents at work, as amended",
  url: "https://eur-lex.europa.eu/eli/dir/2000/54/2020-06-24",
};

export const LIFTING_DIRECTIVE: OfficialText = {
  articles: {
    "article 2":
      "any transporting or supporting of a load, by one or more workers, including lifting, putting down, pushing, pulling, carrying or moving of a load, which, by reason of its characteristics or of unfavourable ergonomic conditions, involves a risk particularly of back injury to workers.",
    "article 6(1)":
      "the weight of a load … the centre of gravity of the heaviest side when a package is eccentrically loaded.",
    "article 6(2)":
      "workers receive in addition proper training and information on how to handle loads correctly and the risks they might be open to particularly if these tasks are not performed correctly",
  },
  id: "lifting-directive",
  name: "Directive 90/269",
  readOn: READ_ON,
  title: "Council Directive 90/269/EEC on the manual handling of loads, as amended",
  url: "https://eur-lex.europa.eu/eli/dir/1990/269/2019-07-26",
};

export const EQUIPMENT_DIRECTIVE: OfficialText = {
  articles: {
    "annex II, 2.1":
      "Self-propelled work equipment shall be driven only by workers who have been appropriately trained in the safe driving of such equipment.",
    "article 2(a)": "any machine, apparatus, tool or installation used at work",
    "article 9(a)":
      "workers given the task of using work equipment receive adequate training, including training on any risks which such use may entail",
    "article 9(b)": "workers referred to in Article 6(b) receive adequate specific training.",
  },
  id: "work-equipment-directive",
  name: "Directive 2009/104",
  readOn: READ_ON,
  title: "Directive 2009/104/EC on the use of work equipment",
  url: "https://eur-lex.europa.eu/eli/dir/2009/104/oj",
};

export const PROTECTION_DIRECTIVE: OfficialText = {
  articles: {
    "article 2(2)(a)":
      "ordinary working clothes and uniforms not specifically designed to protect the safety and health of the worker",
    "article 4(7)":
      "The employer shall first inform the worker of the risks against which the wearing of the personal protective equipment protects him.",
    "article 4(8)":
      "The employer shall arrange for training and shall, if appropriate, organize demonstrations in the wearing of personal protective equipment.",
  },
  id: "protective-equipment-directive",
  name: "Directive 89/656",
  readOn: READ_ON,
  title: "Council Directive 89/656/EEC on personal protective equipment, as amended",
  url: "https://eur-lex.europa.eu/eli/dir/1989/656/2019-11-20",
};

export const NOISE_DIRECTIVE: OfficialText = {
  articles: {
    "article 3(1)(c)": "lower exposure action values: L EX,8h = 80 dB(A) and p peak = 112 Pa",
    "article 8":
      "workers who are exposed to noise at work at or above the lower exposure action values, and/or their representatives, receive information and training relating to risks resulting from exposure to noise … the correct use of hearing protectors … why and how to detect and report signs of hearing damage",
  },
  id: "noise-directive",
  name: "Directive 2003/10",
  readOn: READ_ON,
  title: "Directive 2003/10/EC on the risks of noise at work, as amended",
  url: "https://eur-lex.europa.eu/eli/dir/2003/10/2019-07-26",
};

export const VIBRATION_DIRECTIVE: OfficialText = {
  articles: {
    "article 6":
      "workers who are exposed to the risks from mechanical vibration at work and/or their representatives receive information and training relating to the outcome of the risk assessment … why and how to detect and report signs of injury … safe working practices to minimise exposure to mechanical vibration.",
  },
  id: "vibration-directive",
  name: "Directive 2002/44",
  readOn: READ_ON,
  title: "Directive 2002/44/EC on the risks of vibration at work, as amended",
  url: "https://eur-lex.europa.eu/eli/dir/2002/44/2019-07-26",
};
