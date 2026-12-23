import { Link, useNavigate } from "react-router-dom";
import brassDiya from "../assets/brass-diya.svg";
import { RESEARCH_MODE } from "../lib/presentationMode";

function playThresholdSound() {
  try {
    const Ctx =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;

    const fundamental = ctx.createOscillator();
    fundamental.type = "sine";
    fundamental.frequency.setValueAtTime(72, now);
    fundamental.frequency.exponentialRampToValueAtTime(58, now + 1.6);
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.exponentialRampToValueAtTime(0.16, now + 0.35);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 1.7);

    const sub = ctx.createOscillator();
    sub.type = "sine";
    sub.frequency.setValueAtTime(48, now);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.exponentialRampToValueAtTime(0.09, now + 0.45);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);

    fundamental.connect(g1).connect(ctx.destination);
    sub.connect(g2).connect(ctx.destination);
    fundamental.start(now);
    fundamental.stop(now + 1.9);
    sub.start(now);
    sub.stop(now + 2.1);

    window.setTimeout(() => void ctx.close(), 2500);
  } catch {
    // Audio blocked or unavailable — the visual threshold carries it alone.
  }
}

export default function HomePage() {
  const navigate = useNavigate();

  if (RESEARCH_MODE) {
    return (
        <div
          className="page-shell"
          style={{
            minHeight: "100dvh",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            textAlign: "center",
            padding: "36px 24px",
          }}
        >
          <h1 style={{ fontSize: "clamp(46px, 7vw, 66px)", marginBottom: "14px", fontWeight: 400, lineHeight: 1.08 }}>
            Visual Attention Prototype
          </h1>
          <p style={{ maxWidth: "760px", fontSize: "clamp(18px, 2.5vw, 24px)", lineHeight: 1.5, color: "#d9cbb8", marginBottom: "30px" }}>
            Browser-based prototype for measuring visual fixation stability during guided sessions.
          </p>
          <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", justifyContent: "center" }}>
            <Link to="/session" style={{ textDecoration: "none" }}>
              <button className="primary-button">Start Session</button>
            </Link>
            <Link to="/privacy" style={{ textDecoration: "none" }}>
              <button className="secondary-button">Privacy</button>
            </Link>
          </div>
        </div>
    );
  }

  function beginSession() {
    playThresholdSound();
    navigate("/session");
  }

  return (
    <section className="practice-home" aria-labelledby="home-title">
      <img className="practice-home__diya" src={brassDiya} width="360" height="240" alt="" />
      <h1 id="home-title">drishti</h1>
      <button className="practice-home__begin" type="button" onClick={beginSession}>
        Begin
      </button>
    </section>
  );
}
