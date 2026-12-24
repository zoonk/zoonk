import { type WrittenText } from "./written-text";

const AESOP = {
  author: "Aesop",
  source: "https://www.gutenberg.org/ebooks/19994",
};

/** Ours unless they name an author. No numbers: a listener may write "9th" for "ninth". */
export const ENGLISH_TEXTS: readonly WrittenText[] = [
  {
    key: "en-the-wet-dog",
    text: `Pip is a big brown dog. He likes mud. He likes rain. He does not like a bath.

"Come here, Pip," said Dad. Pip hid under the bed. Dad could see his tail.

"I see you," said Dad. He got a bit of cheese and sat on the floor. Pip came out to get it. Then Dad picked him up and put him in the tub.

Splash! Pip shook and shook. Now Dad was wet. The cat was wet. The wall was wet too.

Pip was clean. He ran out to the yard and lay down in the mud.`,
    title: "The wet dog",
  },
  {
    key: "en-a-box-on-the-step",
    text: `There was a box on the step. It was not big. It had no name on it.

"Is it for me?" said Rosa.

"Is it for me?" said her brother.

They sat down and looked at it. Then the box moved. It went bump, bump, bump.

"It is alive!" said Rosa. She put her ear on the lid. She could hear a soft sound.

Mom came home from work. She opened the box, and out came a small gray kitten. It had one white foot.

"She is for all of us," said Mom. "But who will feed her?"

"Me!" said Rosa and her brother.`,
    title: "A box on the step",
  },
  {
    key: "en-the-lost-tooth",
    text: `Max had a loose tooth. He pushed it with his tongue all day. It moved a lot, but it did not fall out.

At lunch he ate an apple. He took a big bite, and then he felt a hole. The tooth was gone!

He looked on his plate. He looked under the table. His friends got down on the floor to help. They found a spoon, a button and an old pea, but no tooth.

"I think you ate it," said his friend Lena.

Max started to laugh. At home that night he wrote a note and put it under his pillow. "Dear Tooth Fairy," it said. "My tooth is in my belly. Please do not try to get it."`,
    title: "The lost tooth",
  },
  {
    key: "en-grandpas-boat",
    text: `Every summer, Grandpa took his little blue boat out on the lake. This year he asked Sam to come along.

They left the house before the sun was up. The water was flat and dark, and the air smelled like wet grass. Grandpa rowed, and Sam held the net.

"When do we talk?" Sam whispered.

"When the fish are asleep," said Grandpa.

So they sat still and listened. A frog jumped in with a plop. Far away, a bird called to another bird. The sky turned pink, and then it turned gold.

They did not catch any fish that day. But on the way home, Sam said it was the best morning of the whole summer.`,
    title: "Grandpa’s boat",
  },
  {
    key: "en-how-bees-talk",
    text: `A bee cannot say a word, but it can tell its sisters where to find food. It does this with a dance.

When a bee finds a field full of flowers, it flies back to the hive. Then it runs in a line and shakes its body from side to side. The other bees stay close and feel the dance in the dark.

The dance is like a map. If the bee runs straight up, the flowers are toward the sun. If the bee shakes for a long time, the flowers are far away. A short dance means they are near.

Soon the other bees fly off. They have never seen that field, but they know just how to get there.`,
    title: "How bees talk",
  },
  {
    author: AESOP.author,
    key: "en-the-crow-and-the-pitcher",
    source: AESOP.source,
    text: `In a spell of dry weather, when the Birds could find very little to drink, a thirsty Crow found a pitcher with a little water in it. But the pitcher was high and had a narrow neck, and no matter how he tried, the Crow could not reach the water. The poor thing felt as if he must die of thirst.

Then an idea came to him. Picking up some small pebbles, he dropped them into the pitcher one by one. With each pebble the water rose a little higher until at last it was near enough so he could drink.

In a pinch a good use of our wits may help us out.`,
    title: "The Crow and the Pitcher",
  },
  {
    key: "en-the-night-the-lights-went-out",
    text: `The storm arrived just after dinner. Rain hammered on the roof, and the wind pushed against the windows. Then, without any warning, every light in the building went out.

Amir waited for his eyes to get used to the dark. He heard doors opening in the hallway and people calling to each other. Somebody was laughing.

His mother found a flashlight, and they stepped outside their apartment. Neighbors who had never spoken before were sitting on the stairs together. Mrs. Wells had brought a plate of cookies. A man from the top floor was playing a slow song on his guitar.

When the lights came back, everyone blinked and groaned. Nobody wanted to go home yet. "Same time tomorrow?" asked Mrs. Wells, and the whole staircase cheered.`,
    title: "The night the lights went out",
  },
  {
    key: "en-the-octopus-escapes",
    text: `An octopus has no bones at all. If its beak can fit through a gap, the rest of its body can follow, even when the gap looks far too small.

Inky was an octopus who lived in an aquarium in New Zealand. One night, a worker left the lid of his tank slightly open. Inky climbed out, slid across the floor and squeezed into a narrow pipe. The pipe led straight to the sea, and nobody ever saw him again.

Scientists were not surprised. Octopuses can open jars, solve puzzles and remember faces. Some have been caught sneaking into a nearby tank to eat the fish, then returning home before morning.

The people at the aquarium missed Inky, but they were not angry. They thought he was simply curious about the world outside.`,
    title: "The octopus who escaped",
  },
  {
    author: AESOP.author,
    key: "en-the-lion-and-the-mouse",
    source: AESOP.source,
    text: `A Lion lay asleep in the forest, his great head resting on his paws. A timid little Mouse came upon him unexpectedly, and in her fright and haste to get away, ran across the Lion’s nose. Roused from his nap, the Lion laid his huge paw angrily on the tiny creature to kill her.

“Spare me!” begged the poor Mouse. “Please let me go and some day I will surely repay you.”

The Lion was much amused to think that a Mouse could ever help him. But he was generous and finally let the Mouse go.

Some days later, while stalking his prey in the forest, the Lion was caught in the toils of a hunter’s net. Unable to free himself, he filled the forest with his angry roaring. The Mouse knew the voice and quickly found the Lion struggling in the net. Running to one of the great ropes that bound him, she gnawed it until it parted, and soon the Lion was free.

“You laughed when I said I would repay you,” said the Mouse. “Now you see that even a Mouse can help a Lion.”`,
    title: "The Lion and the Mouse",
  },
  {
    key: "en-the-bridge-of-roots",
    text: `In the hills of northeastern India, some of the bridges are alive. The rivers there rise quickly during the rainy season, and a wooden bridge rots after only a few years. So the local people learned to grow their bridges instead of building them.

They begin with a rubber fig tree beside the river. As its long roots appear, families guide them across the water along hollow trunks. The work is slow. A grandmother may start a bridge that only her grandchildren will be able to cross.

Once the roots reach the opposite bank, they enter the soil and continue to grow. Other roots are woven between them to make a floor and railings. An ordinary bridge becomes weaker with age, but a living bridge becomes stronger, and some are thought to be several centuries old.`,
    title: "The bridge of roots",
  },
  {
    key: "en-behind-the-curtain",
    text: `Nobody noticed that Imani knew the entire play by heart. Her job was to open the curtain. She stood in the shadows during every practice, silently moving her lips.

On the night of the show, the main actor lost his voice. The teacher looked around in alarm. Parents were already filling the hall, and the band had started to tune up.

“I could try it,” Imani heard herself say.

The costume was enormous, and somebody fastened it with safety pins. When the curtain opened, the bright lights surprised her. For a terrible moment, her mind was completely empty. Then she remembered the quiet afternoons behind the curtain, and the first line came as easily as breathing.

Afterward, the teacher asked why she had never mentioned that she knew the part. Imani thought about it. “You never asked who was behind the curtain,” she answered.`,
    title: "Behind the curtain",
  },
  {
    author: AESOP.author,
    key: "en-the-north-wind-and-the-sun",
    source: AESOP.source,
    text: `The North Wind and the Sun had a quarrel about which of them was the stronger. While they were disputing with much heat and bluster, a Traveler passed along the road wrapped in a cloak.

“Let us agree,” said the Sun, “that he is the stronger who can strip that Traveler of his cloak.”

“Very well,” growled the North Wind, and at once sent a cold, howling blast against the Traveler.

With the first gust of wind the ends of the cloak whipped about the Traveler’s body. But he immediately wrapped it closely around him, and the harder the Wind blew, the tighter he held it to him. The North Wind tore angrily at the cloak, but all his efforts were in vain.

Then the Sun began to shine. At first his beams were gentle, and in the pleasant warmth after the bitter cold of the North Wind, the Traveler unfastened his cloak and let it hang loosely from his shoulders. The Sun’s rays grew warmer and warmer. The man took off his cap and mopped his brow. At last he became so heated that he pulled off his cloak, and, to escape the blazing sunshine, threw himself down in the welcome shade of a tree by the roadside.

Gentleness and kind persuasion win where force and bluster fail.`,
    title: "The North Wind and the Sun",
  },
];
