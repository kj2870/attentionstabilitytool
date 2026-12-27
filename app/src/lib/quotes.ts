// One quote per mandala day (1-48), shown on the session summary screen.
// Sequenced as an arc: days 1-16 ground the practice, 17-32 deepen it,
// 33-48 point past technique toward the self. Sources are the contemplative
// traditions behind trataka — Yoga Sutras, Gita, Upanishads, Zen, Vedanta.
// Each must make sense alone, to someone who has never read the source.
// Where no translator is named, the wording is a modern English rendering (the
// About page says so). Don't add popular quotes without a findable source.
export type DailyQuote = {
  text: string;
  source: string;
};

export const DAILY_QUOTES: DailyQuote[] = [
  // --- Days 1-16: grounding the practice -----------------------------------
  {
    text: "Yoga is the stilling of the fluctuations of the mind.",
    source: "Patanjali, Yoga Sutras 1.2",
  },
  {
    text: "Practice becomes firmly grounded when cultivated for a long time, without interruption and with devotion.",
    source: "Patanjali, Yoga Sutras 1.14",
  },
  {
    text: "As a lamp in a windless place does not flicker, so is the mind of a yogi absorbed in meditation on the Self.",
    source: "Bhagavad Gita 6.19",
  },
  {
    text: "The mind is restless and difficult to restrain, but through practice and dispassion it can be mastered.",
    source: "Bhagavad Gita 6.35",
  },
  {
    text: "Let muddy water become still, and it will gradually become clear.",
    source: "Lao Tzu, Tao Te Ching 15",
  },
  {
    text: "We do not see our reflection in running water, but in still water.",
    source: "Zhuangzi, chapter 5",
  },
  {
    text: "The tree which fills the arms grew from the tiniest sprout.",
    source: "Lao Tzu, Tao Te Ching 64 · James Legge translation",
  },
  {
    text: "When the breath is unsteady, the mind is unsteady. When the breath becomes still, the mind becomes still.",
    source: "Hatha Yoga Pradipika 2.2",
  },
  {
    text: "Hold the body, head and neck upright and still, the gaze steady, without looking elsewhere.",
    source: "Bhagavad Gita 6.13",
  },
  {
    text: "Feelings come and go like clouds in a windy sky. Conscious breathing is my anchor.",
    source: "Thich Nhat Hanh",
  },
  {
    text: "Little by little, with patience and determination, let the mind come to rest in the Self.",
    source: "Bhagavad Gita 6.25",
  },
  {
    text: "As a solid rock is not shaken by the wind, wise people falter not amidst blame and praise.",
    source: "Dhammapada, verse 81 · Max Müller translation",
  },
  {
    text: "Lift yourself by your own self; do not let yourself fall. The self alone is its own friend, and the self alone is its own enemy.",
    source: "Bhagavad Gita 6.5",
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
    text: "Equanimity is called yoga.",
    source: "Bhagavad Gita 2.48",
  },
  {
    text: "Better than a thousand meaningless words is one word that brings peace.",
    source: "Dhammapada 100",
  },
  {
    text: "Though one may conquer a thousand men a thousand times in battle, greater is the victory of one who conquers oneself.",
    source: "Dhammapada 103",
  },
  {
    text: "Being calm, one should gaze steadily at a small mark.",
    source: "Swatmarama, Hatha Yoga Pradipika 2.31 · Pancham Sinh translation (excerpt)",
  },
  {
    text: "Concentration is the binding of the mind to one place.",
    source: "Patanjali, Yoga Sutras 3.1",
  },
  {
    text: "Meditation is the uninterrupted flow of attention toward a single object.",
    source: "Patanjali, Yoga Sutras 3.2",
  },
  {
    text: "Whenever the restless and unsteady mind wanders, withdraw it and bring it back to the Self.",
    source: "Bhagavad Gita 6.26",
  },
  {
    text: "Through effort, heedfulness, discipline and self-mastery, the wise build an island that no flood can overwhelm.",
    source: "Dhammapada 25",
  },
  {
    text: "The present moment is the only time over which we have dominion.",
    source: "Thich Nhat Hanh",
  },
  {
    text: "You must make the effort yourself. The Buddhas only show the way.",
    source: "Dhammapada 276",
  },
  {
    text: "As an arrow-maker straightens an arrow, the wise straighten the restless and unsteady mind.",
    source: "Dhammapada 33",
  },
  {
    text: "When the five senses are still, together with the mind, and the intellect ceases to stir, that is called the highest state.",
    source: "Katha Upanishad 2.3.10",
  },
  {
    text: "As a tortoise draws in its limbs, one who withdraws the senses from their objects is established in wisdom.",
    source: "Bhagavad Gita 2.58",
  },
  {
    text: "To study the self is to forget the self. To forget the self is to awaken through all things.",
    source: "Dogen, Genjokoan",
  },
  {
    text: "Through meditation, wisdom grows. Without meditation, wisdom declines.",
    source: "Dhammapada 282",
  },
  {
    text: "Without a steady mind there is no meditation. Without meditation there is no peace. And without peace, how can there be happiness?",
    source: "Bhagavad Gita 2.66",
  },

  // --- Days 33-48: pointing inward -----------------------------------------
  {
    text: "The mind consists only of thoughts. Of all thoughts, the thought 'I' is the root.",
    source: "Ramana Maharshi, Upadesa Saram 18",
  },
  {
    text: "One whose mind is established in yoga sees the Self in all beings and all beings in the Self.",
    source: "Bhagavad Gita 6.29",
  },
  {
    text: "The mind becomes steady by contemplating an inner light free from sorrow.",
    source: "Patanjali, Yoga Sutras 1.36",
  },
  {
    text: "Attain the utmost emptiness. Hold firmly to stillness.",
    source: "Lao Tzu, Tao Te Ching 16",
  },
  {
    text: "See yourself as distinct from the body and rest in awareness. Even now, you can be happy, peaceful and free.",
    source: "Ashtavakra Gita 1.4",
  },
  {
    text: "That subtle essence is the Self of all that exists. That is truth. That is the Self. You are that.",
    source: "Chandogya Upanishad 6.8.7",
  },
  {
    text: "If you hold yourself dear, watch over yourself with care.",
    source: "Dhammapada 157",
  },
  {
    text: "Truly, is anything missing now?",
    source: "Hakuin, Song of Zazen",
  },
  {
    text: "Better than a hundred years lived without wisdom or discipline is a single day lived in wisdom and meditation.",
    source: "Dhammapada 111",
  },
  {
    text: "As a mother protects her only child with her life, cultivate a boundless love for all beings.",
    source: "The Buddha, Karaniya Metta Sutta (Sutta Nipata 1.8)",
  },
  {
    text: "The winds of grace are always blowing, but you have to raise your sail.",
    source: "Sri Ramakrishna, adapted",
  },
  {
    text: "Faith is the bird that feels the light and sings when the dawn is still dark.",
    source: "Rabindranath Tagore, Fireflies",
  },
  {
    text: "Nothing in the world is softer than water, yet nothing surpasses it in overcoming the hard and strong.",
    source: "Lao Tzu, Tao Te Ching 78",
  },
  {
    text: "From the unreal, lead me to the real. From darkness, lead me to light. From death, lead me to immortality.",
    source: "Brihadaranyaka Upanishad 1.3.28",
  },
  {
    text: "Even in a single drop of dew, the entire moon and the vast sky are reflected.",
    source: "Dogen, Genjokoan",
  },
  {
    text: "Like a flame without smoke, the light within is the same today and tomorrow.",
    source: "Katha Upanishad 2.1.13",
  },
];

// Returns the quote for a given mandala day (1-48). Days past 48 wrap so
// long-term practitioners keep receiving the cycle.
export function getQuoteForDay(day: number): DailyQuote {
  const index = (Math.max(1, Math.round(day)) - 1) % DAILY_QUOTES.length;
  return DAILY_QUOTES[index];
}
