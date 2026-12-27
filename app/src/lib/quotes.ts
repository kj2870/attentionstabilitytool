// One quote per mandala day (1-48), shown on the session summary screen.
// Sequenced as an arc: days 1-16 ground the practice, 17-32 deepen it,
// 33-48 point past technique toward the self. Sources are the contemplative
// traditions behind trataka — Yoga Sutras, Gita, Upanishads, Zen, Vedanta.
// Each must make sense alone, to someone who has never read the source.
// "after" marks our own plain wording of a passage; anything else is quoted.
// Don't add popular quotes without a findable source: many are misattributed.
export type DailyQuote = {
  text: string;
  source: string;
};

export const DAILY_QUOTES: DailyQuote[] = [
  // --- Days 1-16: grounding the practice -----------------------------------
  {
    text: "Yoga is the stilling of the fluctuations of the mind.",
    source: "after Patanjali, Yoga Sutras 1.2",
  },
  {
    text: "Practice becomes firmly grounded when attended to for a long time, without break, and with devotion.",
    source: "after Patanjali, Yoga Sutras 1.14",
  },
  {
    text: "As a lamp in a windless place does not flicker, so is the disciplined mind of one absorbed in the self.",
    source: "after Bhagavad Gita 6.19",
  },
  {
    text: "The mind is restless and hard to curb, but by practice and dispassion it can be held.",
    source: "after Bhagavad Gita 6.35",
  },
  {
    text: "Muddy water, let stand, becomes clear.",
    source: "after Lao Tzu, Tao Te Ching 15",
  },
  {
    text: "We do not see our reflection in running water. We see it in still water.",
    source: "after Zhuangzi",
  },
  {
    text: "The tree which fills the arms grew from the tiniest sprout.",
    source: "Lao Tzu, Tao Te Ching 64 · James Legge translation",
  },
  {
    text: "When the breath wanders, the mind is unsteady. When the breath is calm, the mind is calm.",
    source: "after Hatha Yoga Pradipika 2.2",
  },
  {
    text: "Sit upright and still, body, head and neck in line, and let the gaze rest.",
    source: "after Bhagavad Gita 6.13",
  },
  {
    text: "Feelings come and go like clouds in a windy sky. Conscious breathing is my anchor.",
    source: "Thich Nhat Hanh",
  },
  {
    text: "Rivers pour into the ocean, and the ocean stays still. So desires may come and go in one who is at peace.",
    source: "after Bhagavad Gita 2.70",
  },
  {
    text: "As a solid rock is not shaken by the wind, wise people falter not amidst blame and praise.",
    source: "Dhammapada, verse 81 · Max Müller translation",
  },
  {
    text: "Lift yourself by yourself. You alone are your friend; you alone are your enemy.",
    source: "after Bhagavad Gita 6.5",
  },
  {
    text: "All that we are is the result of what we have thought.",
    source: "Dhammapada, verse 1 · Max Müller translation",
  },
  {
    text: "Take up one idea. Make that one idea your life. Let the brain, muscles, nerves, every part of your body be full of that idea.",
    source: "Swami Vivekananda, Raja Yoga (shortened)",
  },
  {
    text: "Sitting quietly, doing nothing, spring comes, and the grass grows by itself.",
    source: "Zen verse, Zenrin Kushu",
  },

  // --- Days 17-32: deepening -----------------------------------------------
  {
    text: "Yoga is evenness of mind.",
    source: "after Bhagavad Gita 2.48",
  },
  {
    text: "One word that brings peace is better than a thousand empty ones.",
    source: "after Dhammapada, verse 100",
  },
  {
    text: "Though one should conquer a thousand men a thousand times, the one who conquers himself is the greater victor.",
    source: "after Dhammapada, verse 103",
  },
  {
    text: "Rest a steady gaze on one small point, with the whole mind gathered there.",
    source: "after Hatha Yoga Pradipika 2.31, on trataka",
  },
  {
    text: "Concentration is holding the mind in one place.",
    source: "after Patanjali, Yoga Sutras 3.1",
  },
  {
    text: "When the mind is still, the one who sees rests in their own true nature.",
    source: "after Patanjali, Yoga Sutras 1.3",
  },
  {
    text: "Whenever the mind wanders, restless and unsteady, gently bring it back.",
    source: "after Bhagavad Gita 6.26",
  },
  {
    text: "By earnestness, by restraint and control, the wise make for themselves an island which no flood can overwhelm.",
    source: "after Dhammapada, verse 25",
  },
  {
    text: "The present moment is the only time over which we have dominion.",
    source: "Thich Nhat Hanh",
  },
  {
    text: "You must make the effort yourself. The teachers only point the way.",
    source: "after Dhammapada, verse 276",
  },
  {
    text: "As an archer straightens an arrow, the wise straighten the trembling, unsteady mind.",
    source: "after Dhammapada, verse 33",
  },
  {
    text: "When the five senses are stilled, when the mind is stilled, when the intellect is stilled — that, say the wise, is the highest state.",
    source: "after Katha Upanishad 2.3.10",
  },
  {
    text: "As a tortoise draws in its limbs, the wise draw their senses in from the world.",
    source: "after Bhagavad Gita 2.58",
  },
  {
    text: "To study the self is to forget the self. To forget the self is to be awakened by all things.",
    source: "after Dogen, Genjokoan",
  },
  {
    text: "With meditation, wisdom grows. Without it, wisdom fades.",
    source: "after Dhammapada, verse 282",
  },
  {
    text: "What the eye cannot see, but by which the eye sees: know that as the true self.",
    source: "after Kena Upanishad 1.7",
  },

  // --- Days 33-48: pointing inward -----------------------------------------
  {
    text: "The mind is only a bundle of thoughts, and the thoughts have their root in the thought 'I'.",
    source: "after Ramana Maharshi, Upadesa Saram 18",
  },
  {
    text: "One who is steady in practice sees the self in all beings, and all beings in the self.",
    source: "after Bhagavad Gita 6.29",
  },
  {
    text: "By its light, everything else is lit.",
    source: "after Katha Upanishad 2.2.15",
  },
  {
    text: "Become completely empty. Keep perfectly still.",
    source: "after Lao Tzu, Tao Te Ching 16",
  },
  {
    text: "You are pure awareness, the witness of all things.",
    source: "after Ashtavakra Gita 1.3",
  },
  {
    text: "The finest essence, the self of everything that is: you are that.",
    source: "after Chandogya Upanishad 6.8.7",
  },
  {
    text: "Be a lamp unto yourself.",
    source: "after the Buddha, Mahaparinibbana Sutta",
  },
  {
    text: "At this moment, what is there to seek?",
    source: "after Hakuin, Song of Zazen",
  },
  {
    text: "Better than a hundred restless years is one day lived in wisdom and meditation.",
    source: "after Dhammapada, verse 111",
  },
  {
    text: "All the happiness in the world comes from wishing others happy.",
    source: "after Shantideva, Bodhicharyavatara 8.129",
  },
  {
    text: "The winds of grace are always blowing; it is for us to raise our sails.",
    source: "after Sri Ramakrishna",
  },
  {
    text: "Faith is the bird that feels the light and sings when the dawn is still dark.",
    source: "Rabindranath Tagore, Fireflies",
  },
  {
    text: "What is soft is strong: water wears away the hardest stone.",
    source: "after Lao Tzu, Tao Te Ching 78",
  },
  {
    text: "From the unreal, lead me to the real. From darkness, lead me to light.",
    source: "after Brihadaranyaka Upanishad 1.3.28",
  },
  {
    text: "The whole moon and sky are held in a single drop of dew.",
    source: "after Dogen, Genjokoan",
  },
  {
    text: "By the light of the self, as by a lamp, one sees what is real.",
    source: "after Svetasvatara Upanishad 2.15",
  },
];

// Returns the quote for a given mandala day (1-48). Days past 48 wrap so
// long-term practitioners keep receiving the cycle.
export function getQuoteForDay(day: number): DailyQuote {
  const index = (Math.max(1, Math.round(day)) - 1) % DAILY_QUOTES.length;
  return DAILY_QUOTES[index];
}
