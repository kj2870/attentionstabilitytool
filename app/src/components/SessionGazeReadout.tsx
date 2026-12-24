import { useEffect, useState } from "react";
import type { SessionGazeTrial } from "../lib/sessionGazeTrial";

export default function SessionGazeReadout({ trial, finished }: { trial: SessionGazeTrial; finished: boolean }) {
  const [threshold, setThreshold] = useState(0.08);
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (finished) return;
    const timer = window.setInterval(() => setNow(performance.now()), 250);
    return () => window.clearInterval(timer);
  }, [finished]);
  const results = trial.results(threshold, now);
  const live = results.find(round => round.live);
  return <aside className="session-gaze-readout" aria-label="Gaze test">
    {live && <div>{live.state} · {(live.readable / 1000).toFixed(0)} s readable</div>}
    <details key={finished ? "finished" : "live"}>
      <summary>Gaze test results</summary>
      <label>Iris tolerance · {threshold.toFixed(3)}
        <input type="range" min=".02" max=".20" step=".005" value={threshold}
          onChange={e => setThreshold(Number(e.target.value))} />
      </label>
      {results.length > 0 && <table><thead><tr><th>Round</th><th>Steady s/min</th><th>Readable</th></tr></thead>
        <tbody>{results.map(row => <tr key={row.id}><td>{row.id.slice(5)}</td>
          <td>{row.secondsPerMinute?.toFixed(1) ?? "—"}</td><td>{(row.readable / 1000).toFixed(1)} s</td></tr>)}</tbody></table>}
      <p>Each score needs 45 readable seconds. Adjust tolerance to compare the same rounds.</p>
    </details>
  </aside>;
}
