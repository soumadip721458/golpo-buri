import type { Book } from "../types/book";

export const SAMPLE_BOOKS: Book[] = [
  {
    id: "sample-kabuliwala",
    title: "Kabuliwala (Selected Excerpt)",
    author: "Rabindranath Tagore",
    category: "Classic Fiction",
    sourceType: "sample",
    addedAt: 1733300000000,
    currentStepIndex: 0,
    completedStepIds: [],
    isSample: true,
    steps: [
      {
        id: "kabuliwala-1",
        index: 0,
        chapterTitle: "Chapter 1: Mini and the Storyteller",
        title: "A Five-Year-Old Who Cannot Stay Silent",
        wordCount: 152,
        text: `My five years' old daughter Mini cannot live without chattering. I really believe that in all her life she has not wasted a minute in silence. Her mother is often vexed at this, and would stop her prattle, but I would not. To see Mini quiet is unnatural, and I cannot bear it long. And so my own talk with her is always lively.

One morning, for instance, when I was in the midst of the seventeenth chapter of my new novel, my little Mini stole into the room, and putting her hand into mine, said: "Father! Ramdayal the door-keeper calls a crow a krow! He doesn't know anything, does he?" Before I could explain to her the differences of language in this world, she was embarked on the full tide of another subject.`,
      },
      {
        id: "kabuliwala-2",
        index: 1,
        chapterTitle: "Chapter 1: Mini and the Storyteller",
        title: "The Tall Pedlar from the Mountain Roads",
        wordCount: 168,
        text: `Suddenly Mini left me, and ran to the window that overlooked the road, crying out, "A Kabuliwala! A Kabuliwala!" Sure enough in the street below was a Kabuliwala, passing slowly along. He wore the loose, soiled clothing of his people, with a tall turban; there was a bag on his back, and he carried boxes of grapes in his hand.

I cannot tell what were my daughter's feelings at the sight of this man, but she began to call him loudly. "Ah!" I thought, "he will come in, and my seventeenth chapter will never be finished!" At which exact moment the Kabuliwala turned and looked up at the child. When she saw this, overcome by terror, she fled to her mother's protection and disappeared. She had a blind belief that inside the bag which the big man carried were perhaps two or three other children like herself.`,
      },
      {
        id: "kabuliwala-3",
        index: 2,
        chapterTitle: "Chapter 2: Nuts, Raisins, and an Unlikely Friendship",
        title: "Overcoming Fear with Kindness and Laughter",
        wordCount: 156,
        text: `A few mornings later, however, as I was leaving the house, I was startled to find Mini seated on a bench near the door, laughing and talking, with the great Kabuliwala at her feet. In all her life it appeared my small daughter had never found so patient a listener, save her father. And already the corner of her little sari was stuffed with almonds and raisins, the gift of her visitor.

"Why did you give her those?" I said, and taking out an eight-anna bit, I handed it to him. The man accepted the money without demur, and slipped it into his pocket. Alas, on my return an hour later, I found the unfortunate coin had made twice its own worth of trouble! For the Kabuliwala had given it to Mini, and her mother catching sight of the bright round object had pounced on the child with anxious questions.`,
      },
      {
        id: "kabuliwala-4",
        index: 3,
        chapterTitle: "Chapter 3: The Little Handprint from Afar",
        title: "A Father's Heart Across Distant Mountains",
        wordCount: 162,
        text: `Years rolled by, and on the bright morning of Mini's wedding, Rahamat the Kabuliwala returned to our courtyard, older and quieter than before. When I hesitated to call Mini out from the bridal rituals, he slowly drew a small and dirty piece of paper from inside his breast pocket.

With great care he unfolded this, and smoothed it out with both hands on my table. It bore the impression of a little hand—not a photograph, not a drawing, only the ink-smeared print of a very small hand laid flat upon the page. With this memento of his own little daughter in Kabul he came every year to Calcutta to sell his wares in the streets, as though the soft touch of that distant child brought warmth to his lonely heart. Tears came to my eyes; I forgot that he was a poor Kabuli fruit-seller while I was a man of Calcutta—we were simply two fathers.`,
      },
    ],
  },
  {
    id: "sample-neurons",
    title: "The Architecture of Memory & Neurons",
    author: "Study Companion Edition",
    category: "Neuroscience Study",
    sourceType: "sample",
    addedAt: 1733200000000,
    currentStepIndex: 0,
    completedStepIds: [],
    isSample: true,
    steps: [
      {
        id: "neurons-1",
        index: 0,
        chapterTitle: "Module 1: Cellular Messengers",
        title: "How a Single Neuron Receives and Sends Signals",
        wordCount: 155,
        text: `The human brain contains roughly eighty-six billion neurons—specialized electrically excitable cells that process and transmit information. Each neuron possesses three primary anatomical regions: branching dendrites that act as receiving antennae, a central cell body (soma) that integrates incoming chemical cues, and a long slender axon that conducts outgoing electrical impulses toward neighboring cells.

When signals arrive at the dendrites, they gently alter the electrical voltage across the cell membrane. Most of the time, these tiny shifts fade away quietly. However, if the combined incoming excitement crosses a critical electrical threshold near the base of the axon, the neuron commits to firing a rapid, all-or-nothing electrical pulse known as an action potential.`,
      },
      {
        id: "neurons-2",
        index: 1,
        chapterTitle: "Module 1: Cellular Messengers",
        title: "The Action Potential and Ion Gates",
        wordCount: 148,
        text: `An action potential is not like electricity flowing continuously through a copper wire. Instead, it is a domino-like wave of voltage changes driven by microscopic protein channels embedded in the axon's membrane. At rest, the inside of the neuron holds a slightly negative charge of roughly minus seventy millivolts compared to the salty fluid outside.

Once threshold is reached, voltage-gated sodium channels snap open, allowing positively charged sodium ions to rush inward and briefly flip the membrane charge positive. Milliseconds later, sodium gates slam shut while potassium channels open, letting positive potassium ions flow back out to restore the resting balance. A fatty insulating wrap called myelin speeds this wave dramatically by letting the signal leap between tiny uninsulated gaps.`,
      },
      {
        id: "neurons-3",
        index: 2,
        chapterTitle: "Module 2: Synapses and Plasticity",
        title: "Crossing the Microscopic Synaptic Cleft",
        wordCount: 142,
        text: `Neurons rarely touch one another directly. Between the axon terminal of a sending neuron and the dendrite of a receiving neuron lies a microscopic gap called the synaptic cleft, barely twenty nanometers wide. When an electrical action potential reaches the axon tip, it triggers tiny membrane bubbles called vesicles to fuse with the cell wall and release chemical messengers known as neurotransmitters.

These neurotransmitters—such as glutamate, dopamine, or serotonin—drift swiftly across the cleft and lock into matching receptor proteins on the neighboring cell, much like a key fitting into a precision lock. Depending on the receptor type, the receiving neuron is either nudged closer to firing or gently calmed down.`,
      },
      {
        id: "neurons-4",
        index: 3,
        chapterTitle: "Module 2: Synapses and Plasticity",
        title: "Neuroplasticity: Why Practice Rewires the Brain",
        wordCount: 146,
        text: `Every time you practice a new language, master a musical phrase, or revisit a difficult chapter, your brain physically remodels its microscopic connections. Neuroscientists call this capacity neuroplasticity. When two neurons repeatedly fire together in a meaningful sequence, the synapse linking them undergoes long-term potentiation: the receiving dendrite sprouts extra receptors, making future communication faster and more reliable.

Conversely, pathways that are rarely used gradually weaken through synaptic pruning, conserving energy for skills that matter most. Sleep plays a crucial role in this consolidation, replaying the day's neural patterns in quiet waves so fragile short-term traces harden into durable long-term memory.`,
      },
    ],
  },
  {
    id: "sample-relativity",
    title: "How Gravity Bends Time",
    author: "Everyday Physics Essays",
    category: "Popular Science",
    sourceType: "sample",
    addedAt: 1733100000000,
    currentStepIndex: 0,
    completedStepIds: [],
    isSample: true,
    steps: [
      {
        id: "relativity-1",
        index: 0,
        chapterTitle: "Part 1: Rethinking Space and Time",
        title: "Why Time Is Not a Universal Wall Clock",
        wordCount: 144,
        text: `For centuries after Isaac Newton, physicists imagined space as a rigid, invisible stage and time as a single grand wall clock ticking at the exact same rate for every creature in the universe. Whether you stood beside the sea, rode a fast carriage, or drifted past Jupiter, one second was assumed to be universally identical everywhere.

In the early twentieth century, Albert Einstein overturned that comforting intuition. Because the speed of light in a vacuum remains stubbornly constant for every observer regardless of how fast they move, something else had to bend to keep the universe consistent. That flexible fabric turned out to be space and time themselves, woven together into a single four-dimensional continuum called spacetime.`,
      },
      {
        id: "relativity-2",
        index: 1,
        chapterTitle: "Part 1: Rethinking Space and Time",
        title: "Mass Curves the Fabric of Spacetime",
        wordCount: 150,
        text: `In Einstein's general theory of relativity, gravity is no longer an invisible rope pulling planets across empty darkness. Instead, massive objects like stars and planets bend the geometry of spacetime around them. Smaller objects, from falling apples to orbiting moons, simply follow the straightest possible paths—called geodesics—through that curved geometry.

What surprises most readers is that mass curves time even more noticeably than it curves space. The deeper you sit inside a gravitational well, the slower your local clock ticks compared to someone floating far above in weaker gravity. Even between the ground floor and the top floor of a tall building, ultra-precise atomic clocks measure a tiny, real difference in the flow of time.`,
      },
      {
        id: "relativity-3",
        index: 2,
        chapterTitle: "Part 2: Relativity in Your Pocket",
        title: "Why Your Phone's GPS Needs Einstein Every Second",
        wordCount: 148,
        text: `Gravitational time dilation might sound like science fiction reserved for distant black holes, yet you rely on it every time you open a map on your smartphone. Global Positioning System satellites orbit twenty thousand kilometers above Earth, where Earth's gravitational pull is significantly weaker than on the sidewalk where you stand.

Because gravity is weaker up there, the atomic clocks aboard GPS satellites tick roughly forty-five microseconds faster each day than clocks on the ground. Meanwhile, their rapid orbital speed slows them down by about seven microseconds, leaving a net gain of thirty-eight microseconds daily. If engineers did not program Einstein's relativistic corrections directly into the satellite clocks, navigation errors would drift by more than ten kilometers every single day.`,
      },
    ],
  },
];
