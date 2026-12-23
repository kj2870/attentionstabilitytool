const findings = [
  {
    claim: "Steady gazing appears to reduce mind-wandering",
    detail:
      "A randomised controlled trial of 106 adults found that two weeks of trataka practice significantly reduced mind-wandering and improved state mindfulness compared to a control group. The same study found reductions in visual fatigue from screen use.",
    citation: "Saoji et al., 2022 — Work",
    href: "https://consensus.app/papers/details/e39add0984d552c99968bf26c91b1b82/",
  },
  {
    claim: "Working memory and spatial attention may improve after a single session",
    detail:
      "Participants showed improvements in both forward and backward spatial memory spans after one trataka session, more so than after an equivalent period of eye exercises. This suggests the effect comes from focused visual attention, not just eye movement.",
    citation: "Swathi et al., 2021 — Frontiers in Psychology",
    href: "https://consensus.app/papers/details/8c0708514e6d54c5913f5b6bb8609ba8/",
  },
  {
    claim: "Eye stability during fixation correlates with sustained attention",
    detail:
      "A 2025 eye-tracking study found that how steadily a person holds a visual fixation point predicts their sustained attention performance on a separate task. This provides some basis for using eye drift as a meaningful signal, which is what this app measures.",
    citation: "Zhang et al., 2025 — International Journal of Psychophysiology",
    href: "https://consensus.app/papers/details/cd820347342f58a58d8c1ed21cd0e04c/",
  },
  {
    claim: "Anxiety and concentration improved across 8 weeks of practice",
    detail:
      "A study of 100 adolescents across two culturally distinct schools found that 15 minutes of trataka per day over 8 weeks reduced anxiety and improved concentration scores in both groups. The consistency across different backgrounds is encouraging, though replication in larger samples is needed.",
    citation: "Tripathi, 2024",
    href: "https://consensus.app/papers/details/75a67666fc7758e4880c89cf9b4613a1/",
  },
  {
    claim: "Fixation-based attention training benefits children over 12 weeks",
    detail:
      "82 elementary school students who practiced fixation focus training once a week for 12 weeks showed significant improvements in focused and selective attention compared to controls. Participants also reported better concentration in class and improved ability to fall asleep.",
    citation: "Lai et al., 2020 — International Journal of Environmental Research and Public Health",
    href: "https://consensus.app/papers/details/ce83f0b28e8857edaec76d0afe7d982a/",
  },
  {
    claim: "Mindfulness practices broadly improve executive function, across 56 studies",
    detail:
      "A meta-analysis of 56 randomised mindfulness studies (2,931 participants) found reliable improvements in executive function and working memory. Effect sizes were modest, and the authors note that mindfulness outperformed inactive but not always active comparators. Trataka is a specific form of this broader category.",
    citation: "Whitfield et al., 2021 — Neuropsychology Review",
    href: "https://consensus.app/papers/details/174089e46f3a5c3194db0973d31764a8/",
  },
];

export default function SciencePage() {
  return (
    <article className="reading-page" aria-labelledby="science-title">
      <h1 id="science-title">What the studies say</h1>
      <p>
        The studies below look at candle gazing, visual attention, and other
        forms of meditation. They ask different questions and follow people for
        different lengths of time.
      </p>

      {findings.map((finding) => (
        <section className="science-finding" key={finding.href}>
          <h2>{finding.claim}</h2>
          <p>{finding.detail}</p>
          <a className="science-citation" href={finding.href} target="_blank" rel="noopener noreferrer">
            {finding.citation} <span aria-hidden="true">↗</span>
          </a>
        </section>
      ))}

      <section className="science-finding">
        <h2>Finding your practice</h2>
        <p>
          A study can measure how long you stay with a task. It’s harder to
          measure the moment you notice your thoughts drifting in a conversation.
          Changes like that can be subtle, and it may take time to recognize
          them in your own life.
        </p>
        <p>
          Candle gazing is one way to meditate. If it doesn’t suit you, try
          following your breath, walking quietly, or listening to a guided
          practice. Give yourself room to find one you enjoy coming back to.
        </p>
      </section>
    </article>
  );
}
