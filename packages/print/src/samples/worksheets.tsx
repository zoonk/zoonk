import { AnswerKey, Worksheet } from "../documents/worksheet";
import { EQUAL_BARS } from "./pictures";
import { MEXICO_SCHOOL, type Sample } from "./schools";
import { speakFractions } from "./spoken-math";

export const worksheet: Sample = {
  items: [
    {
      content: (
        <>
          <Worksheet
            details={["5.º grado", "Matemáticas"]}
            fields={["Nombre", "Fecha"]}
            id="hoja"
            lang="es-MX"
            paper="letter"
            questions={[
              {
                figure: {
                  alt: "Dos barras del mismo largo. La primera está partida en 4 partes iguales, con 3 sombreadas. La segunda está partida en 8 partes iguales, sin sombrear.",
                  src: EQUAL_BARS,
                  width: 130,
                },
                lines: 1,
                text: "Sombrea la segunda barra para que tenga la misma parte que la primera. ¿Cuántos octavos sombreaste?",
              },
              {
                choices: [
                  String.raw`$\frac{2}{6}$`,
                  String.raw`$\frac{3}{4}$`,
                  String.raw`$\frac{4}{10}$`,
                  String.raw`$\frac{1}{2}$`,
                ],
                text: String.raw`¿Cuál fracción vale lo mismo que $\frac{6}{8}$?`,
              },
              {
                lines: 3,
                text: String.raw`Lucía comió $\frac{1}{3}$ de un pastel y Tomás comió $\frac{2}{6}$ de otro igual. ¿Quién comió más? Explica cómo lo sabes.`,
              },
              {
                lines: 2,
                text: String.raw`Completa: $\frac{2}{5} = \frac{4}{\square}$. ¿Por cuánto multiplicaste?`,
              },
              {
                drawingRoom: 55,
                text: String.raw`Dibuja dos rectángulos iguales y muestra que $\frac{1}{2} = \frac{4}{8}$.`,
              },
              {
                lines: 4,
                text: String.raw`En una receta para 4 personas se usan $\frac{3}{4}$ de taza de azúcar. Escribe la misma cantidad en octavos y en doceavos.`,
              },
            ]}
            school={MEXICO_SCHOOL}
            speakMath={speakFractions(({ bottom, top }) => `${top} sobre ${bottom}`)}
            title="Fracciones que valen lo mismo"
          />
          <AnswerKey
            answers={[
              {
                answer: "6 octavos",
                why: String.raw`$\frac{3}{4} = \frac{6}{8}$: cada cuarto son dos octavos.`,
              },
              { answer: String.raw`B, $\frac{3}{4}$` },
              { answer: "Comieron lo mismo", why: String.raw`$\frac{1}{3} = \frac{2}{6}$.` },
              { answer: String.raw`$\frac{4}{10}$`, why: "Se multiplica por 2 arriba y abajo." },
              { answer: "El dibujo muestra la mitad en los dos" },
              { answer: String.raw`$\frac{6}{8}$ y $\frac{9}{12}$` },
            ]}
            details={["5.º grado", "Matemáticas"]}
            id="respuestas"
            lang="es-MX"
            paper="letter"
            school={MEXICO_SCHOOL}
            speakMath={speakFractions(({ bottom, top }) => `${top} sobre ${bottom}`)}
            title="Respuestas"
          />
        </>
      ),
      id: "hoja",
    },
  ],
  lang: "es-MX",
  name: "2-worksheet-mexico",
  title: "Fracciones que valen lo mismo",
};
