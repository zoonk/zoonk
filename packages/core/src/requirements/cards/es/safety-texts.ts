import { type OfficialText } from "../../requirement-contract";

const READ_ON = "2026-12-26";

const PLACE = { country: "ES" };

export const SPAIN_SAFETY: OfficialText = {
  articles: {
    "art. 16.2":
      "El empresario deberá realizar una evaluación inicial de los riesgos para la seguridad y salud de los trabajadores",
    "art. 18.1":
      "deberá informarse directamente a cada trabajador de los riesgos específicos que afecten a su puesto de trabajo o función y de las medidas de protección y prevención aplicables a dichos riesgos.",
    "art. 19.1":
      "el empresario deberá garantizar que cada trabajador reciba una formación teórica y práctica, suficiente y adecuada, en materia preventiva, tanto en el momento de su contratación, cualquiera que sea la modalidad o duración de ésta, como cuando se produzcan cambios en las funciones que desempeñe o se introduzcan nuevas tecnologías o cambios en los equipos de trabajo. … La formación deberá estar centrada específicamente en el puesto de trabajo o función de cada trabajador, adaptarse a la evolución de los riesgos y a la aparición de otros nuevos y repetirse periódicamente, si fuera necesario.",
    "art. 19.2":
      "deberá impartirse, siempre que sea posible, dentro de la jornada de trabajo o, en su defecto, en otras horas pero con el descuento en aquélla del tiempo invertido en la misma. La formación se podrá impartir por la empresa mediante medios propios o concertándola con servicios ajenos, y su coste no recaerá en ningún caso sobre los trabajadores.",
    "art. 20":
      "adoptar las medidas necesarias en materia de primeros auxilios, lucha contra incendios y evacuación de los trabajadores, designando para ello al personal encargado de poner en práctica estas medidas y comprobando periódicamente, en su caso, su correcto funcionamiento. El citado personal deberá poseer la formación necesaria, ser suficiente en número y disponer del material adecuado",
    "art. 27.1":
      "el empresario informará a dichos jóvenes y a sus padres o tutores que hayan intervenido en la contratación … de los posibles riesgos y de todas las medidas adoptadas para la protección de su seguridad y salud.",
  },
  id: "spain-safety",
  name: "Ley 31/1995",
  place: PLACE,
  readOn: READ_ON,
  title: "Ley 31/1995, de 8 de noviembre, de prevención de Riesgos Laborales",
  url: "https://www.boe.es/buscar/act.php?id=BOE-A-1995-24292",
};

export const SPAIN_FINES: OfficialText = {
  articles: {
    "art. 12.8 y 40.2.b":
      "El incumplimiento de las obligaciones en materia de formación e información suficiente y adecuada a los trabajadores acerca de los riesgos del puesto de trabajo susceptibles de provocar daños para la seguridad y salud y sobre las medidas preventivas aplicables, salvo que se trate de infracción muy grave conforme al artículo siguiente. … Las graves con multa, en su grado mínimo, de 2.451 a 9.830 euros; en su grado medio, de 9.831 a 24.585 euros; y en su grado máximo, de 24.586 a 49.180 euros.",
  },
  id: "spain-fines",
  name: "LISOS",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Real Decreto Legislativo 5/2000, de 4 de agosto, texto refundido de la Ley sobre Infracciones y Sanciones en el Orden Social",
  url: "https://www.boe.es/buscar/act.php?id=BOE-A-2000-15060",
};

export const SPAIN_SCREENS: OfficialText = {
  articles: {
    "art. 1.3":
      "Las calculadoras, cajas registradoras y todos aquellos equipos que tengan un pequeño dispositivo de visualización de datos",
    "art. 2.c":
      "cualquier trabajador que habitualmente y durante una parte relevante de su trabajo normal utilice un equipo con pantalla de visualización.",
    "art. 5.3":
      "cada trabajador reciba una formación adecuada sobre las modalidades de uso de los equipos con pantallas de visualización, antes de comenzar este tipo de trabajo y cada vez que la organización del puesto de trabajo se modifique de manera apreciable.",
  },
  id: "spain-screens",
  name: "Real Decreto 488/1997",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Real Decreto 488/1997, de 14 de abril, sobre disposiciones mínimas de seguridad y salud relativas al trabajo con equipos que incluyen pantallas de visualización",
  url: "https://www.boe.es/buscar/act.php?id=BOE-A-1997-8671",
};

export const SPAIN_LIFTING: OfficialText = {
  articles: {
    "art. 4":
      "proporcionará a los trabajadores una formación e información adecuada sobre la forma correcta de manipular las cargas y sobre los riesgos que corren de no hacerlo de dicha forma … sobre el peso de las cargas y, cuando el contenido de un embalaje esté descentrado, sobre su centro de gravedad o lado más pesado.",
  },
  id: "spain-lifting",
  name: "Real Decreto 487/1997",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Real Decreto 487/1997, de 14 de abril, sobre disposiciones mínimas de seguridad y salud relativas a la manipulación manual de cargas que entrañe riesgos, en particular dorsolumbares, para los trabajadores",
  url: "https://www.boe.es/buscar/act.php?id=BOE-A-1997-8670",
};

export const SPAIN_PROTECTION: OfficialText = {
  articles: {
    "art. 8.2":
      "El empresario deberá informar a los trabajadores, previamente al uso de los equipos, de los riesgos contra los que les protegen, así como de las actividades u ocasiones en las que deben utilizarse. Asimismo, deberá proporcionarles instrucciones, preferentemente por escrito, sobre la forma correcta de utilizarlos y mantenerlos. El manual de instrucciones o la documentación informativa facilitados por el fabricante estarán a disposición de los trabajadores. La información a que se refieren los párrafos anteriores deberá ser comprensible para los trabajadores.",
    "art. 8.3":
      "El empresario garantizará la formación y organizará, en su caso, sesiones de entrenamiento para la utilización de equipos de protección individual",
  },
  id: "spain-protective-equipment",
  name: "Real Decreto 773/1997",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Real Decreto 773/1997, de 30 de mayo, sobre disposiciones mínimas de seguridad y salud relativas a la utilización por los trabajadores de equipos de protección individual",
  url: "https://www.boe.es/buscar/act.php?id=BOE-A-1997-12735",
};

export const SPAIN_EQUIPMENT: OfficialText = {
  articles: {
    "anexo II, 2.1":
      "La conducción de equipos de trabajo automotores estará reservada a los trabajadores que hayan recibido una formación específica para la conducción segura de esos equipos de trabajo.",
    "art. 5.1":
      "reciban una formación e información adecuadas sobre los riesgos derivados de la utilización de los equipos de trabajo, así como sobre las medidas de prevención y protección que hayan de adoptarse",
  },
  id: "spain-work-equipment",
  name: "Real Decreto 1215/1997",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Real Decreto 1215/1997, de 18 de julio, por el que se establecen las disposiciones mínimas de seguridad y salud para la utilización por los trabajadores de los equipos de trabajo",
  url: "https://www.boe.es/buscar/act.php?id=BOE-A-1997-17824",
};

export const SPAIN_CHEMICALS: OfficialText = {
  articles: {
    "art. 2.1":
      "todo elemento o compuesto químico, por sí solo o mezclado, tal como se presenta en estado natural o es producido, utilizado o vertido, incluido el vertido como residuo, en una actividad laboral, se haya elaborado o no de modo intencional y se haya comercializado o no.",
    "art. 9.1":
      "reciban una formación e información adecuadas sobre los riesgos derivados de la presencia de agentes químicos peligrosos en el lugar de trabajo, así como sobre las medidas de prevención y protección que hayan de adoptarse",
    "art. 9.2.d": "Acceso a toda ficha técnica facilitada por el proveedor",
    "art. 9.3":
      "podrá ser necesario proporcionar instrucciones y formación individuales respaldadas por información escrita, o podrá bastar la comunicación verbal. La información deberá ser actualizada siempre que sea necesario tener en cuenta nuevas circunstancias.",
  },
  id: "spain-chemicals",
  name: "Real Decreto 374/2001",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Real Decreto 374/2001, de 6 de abril, sobre la protección de la salud y seguridad de los trabajadores contra los riesgos relacionados con los agentes químicos durante el trabajo",
  url: "https://www.boe.es/buscar/act.php?id=BOE-A-2001-8436",
};

export const SPAIN_INFECTIONS: OfficialText = {
  articles: {
    "art. 12.1":
      "reciban una formación suficiente y adecuada e información precisa basada en todos los datos disponibles, en particular en forma de instrucciones",
    "art. 12.2":
      "Impartirse cuando el trabajador se incorpore a un trabajo que suponga un contacto con agentes biológicos. … Adaptarse a la aparición de nuevos riesgos y a su evolución. … Repetirse periódicamente si fuera necesario.",
    "art. 12.3":
      "El empresario dará instrucciones escritas en el lugar de trabajo y, si procede, colocará avisos que contengan, como mínimo, el procedimiento que habrá de seguirse",
  },
  id: "spain-biological-agents",
  name: "Real Decreto 664/1997",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Real Decreto 664/1997, de 12 de mayo, sobre la protección de los trabajadores contra los riesgos relacionados con la exposición a agentes biológicos durante el trabajo",
  url: "https://www.boe.es/buscar/act.php?id=BOE-A-1997-11144",
};

export const SPAIN_NOISE: OfficialText = {
  articles: {
    "art. 5.1.c":
      "Valores inferiores de exposición que dan lugar a una acción: L Aeq,d = 80 dB(A) y L pico = 135 dB (C), respectivamente.",
    "art. 9":
      "los trabajadores que se vean expuestos en el lugar de trabajo a un nivel de ruido igual o superior a los valores inferiores de exposición que dan lugar a una acción y/o sus representantes reciban información y formación relativas a los riesgos derivados de la exposición al ruido",
  },
  id: "spain-noise",
  name: "Real Decreto 286/2006",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Real Decreto 286/2006, de 10 de marzo, sobre la protección de la salud y la seguridad de los trabajadores contra los riesgos relacionados con la exposición al ruido",
  url: "https://www.boe.es/buscar/act.php?id=BOE-A-2006-4414",
};

export const SPAIN_VIBRATION: OfficialText = {
  articles: {
    "art. 6":
      "los trabajadores expuestos a riesgos derivados de vibraciones mecánicas en el lugar de trabajo y/o sus representantes reciban información y formación relativas al resultado de la evaluación de los riesgos",
  },
  id: "spain-vibration",
  name: "Real Decreto 1311/2005",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Real Decreto 1311/2005, de 4 de noviembre, sobre la protección de la salud y la seguridad de los trabajadores frente a los riesgos derivados o que puedan derivarse de la exposición a vibraciones mecánicas",
  url: "https://www.boe.es/buscar/act.php?id=BOE-A-2005-18262",
};
