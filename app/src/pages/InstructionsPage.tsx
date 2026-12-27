import SafetyNote from "../components/SafetyNote";
import settle from "../assets/instructions/settle.svg";
import body from "../assets/instructions/body.svg";
import breath from "../assets/instructions/breath.svg";
import diya from "../assets/instructions/diya.svg";
import awareness from "../assets/instructions/awareness.svg";

const steps = [
  {
    title: "Settle",
    duration: "30 seconds",
    text: "Raise your laptop until the flame is at eye level. Sit comfortably and let your shoulders and jaw relax.",
    image: settle,
    setup: true,
  },
  {
    title: "Body release",
    duration: "About 1½ minutes",
    text: "Work from your feet up to your face. Gently tense each area for eight seconds, then release for four.",
    image: body,
  },
  {
    title: "Breath",
    duration: "2 minutes",
    text: "Breathe in for four seconds and out for eight. Repeat ten times.",
    image: breath,
  },
  {
    title: "Flame gaze",
    duration: "5 one-minute rounds",
    text: "Let your gaze rest on the flame. If your mind wanders, gently return.",
    image: diya,
    rest: "After each of the first four rounds, close your eyes and notice the afterimage.",
  },
  {
    title: "Open awareness",
    duration: "About 1 minute",
    text: "After the final round, close your eyes. Let your attention rest wherever it settles.",
    image: awareness,
  },
];

export default function InstructionsPage() {
  return (
    <article className="reading-page instructions" aria-labelledby="instructions-title">
      <div className="instructions-heading">
        <h1 id="instructions-title">Instructions</h1>
        <span>11 minutes · Uses your camera</span>
      </div>
      <SafetyNote className="instructions-safety" />
      <ol className="instructions-list" role="list">
        {steps.map((step, index) => (
          <li key={step.title}>
            <span className="step-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
            <div className="step-copy">
              <div className="step-heading">
                <h2>{step.title}</h2>
                <span>{step.duration}</span>
              </div>
              <p>{step.text}</p>
              {step.rest && (
                <div className="step-rest">
                  <div className="step-heading">
                    <h3>Eyes closed</h3>
                    <span>12 seconds between rounds</span>
                  </div>
                  <p>{step.rest}</p>
                </div>
              )}
            </div>
            <img src={step.image} width={120} height={84}
              alt={step.setup ? "Side view of a seated person with a laptop on a stand, the flame level with their eyes." : ""} />
          </li>
        ))}
      </ol>
    </article>
  );
}
