const researchGroups = [
  {
    title: "Trataka studies",
    studies: [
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
        claim: "Anxiety and concentration improved across 8 weeks of practice",
        detail:
          "A study of 100 adolescents across two culturally distinct schools found that 15 minutes of trataka per day over 8 weeks reduced anxiety and improved concentration scores in both groups. The consistency across different backgrounds is encouraging, though replication in larger samples is needed.",
        citation: "Tripathi, 2024",
        href: "https://consensus.app/papers/details/75a67666fc7758e4880c89cf9b4613a1/",
      },
    ],
  },
  {
    title: "Related research",
    studies: [
      {
        claim: "Eye stability during fixation correlates with sustained attention",
        detail:
          "A 2025 eye-tracking study found that how steadily a person holds a visual fixation point predicts their sustained attention performance on a separate task. This provides some basis for using eye drift as a meaningful signal, which is what this app measures.",
        citation: "Zhang et al., 2025 — International Journal of Psychophysiology",
        href: "https://consensus.app/papers/details/cd820347342f58a58d8c1ed21cd0e04c/",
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
    ],
  },
];

export default function AboutPage() {
  return (
    <article className="reading-page" aria-labelledby="about-title">
      <h1 id="about-title">Why should I meditate?</h1>
      <p>
        Think of someone you love telling you a story. Halfway through, you start
        thinking about what you’ll say when they finish. You hear every word and
        still miss the part they most wanted you to understand.
      </p>
      <p>
        Good work asks for the same attention as a good conversation. A difficult
        idea takes time to unfold. So does a half-formed thing you’re trying to
        make. You can sit down with every intention of giving it an hour and find,
        a few minutes later, that your mind has gone elsewhere.
      </p>
      <p>
        Trataka gives you a simple way to practice. You sit before a small flame
        and let your gaze rest on it. After a while, a thought carries you off.
        When you notice, you come back to the flame. Some days you’ll spend most
        of the sitting coming back. That still counts.
      </p>
      <p>
        With practice, you may begin to recognize that moment elsewhere. A friend
        is talking. A thought of your own has taken you away. This time you catch
        it, let your reply wait, and hear how the story ends.
      </p>

      <details className="about-research" id="research">
        <summary>Research on candle gazing</summary>
        {researchGroups.map((group) => (
          <section key={group.title}>
            <h2>{group.title}</h2>
            {group.studies.map((study) => (
              <section className="science-finding" key={study.href}>
                <h3>{study.claim}</h3>
                <p>{study.detail}</p>
                <a className="science-citation" href={study.href} target="_blank" rel="noopener noreferrer">
                  {study.citation} <span aria-hidden="true">↗</span>
                </a>
              </section>
            ))}
          </section>
        ))}
      </details>

      <p className="about-quotes">
        The quotations that close each sit are drawn from classical spiritual
        texts and recorded teachings, rendered in contemporary English for
        clarity and readability.
      </p>
    </article>
  );
}
