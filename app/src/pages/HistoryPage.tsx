import { useEffect, useId, useMemo, useRef, useState } from "react";
import "./RecordPage.css";
import { RESEARCH_MODE } from "../lib/presentationMode";
import { getActiveProfile, getMandalaDay, loadHistory, loadLatestGazeChart, syncHistory, type SessionRecord } from "../lib/storage";

// ---------------------------------------------------------------------------
function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

// ---------------------------------------------------------------------------
// Shared chart bits
// ---------------------------------------------------------------------------
const AXIS_LABEL: React.CSSProperties = {
  fontSize: "11px",
  fontFamily: '"Mukta", "DM Sans", sans-serif',
  fontWeight: 300,
  letterSpacing: "0.04em",
  color: "rgba(245, 233, 218, 0.7)",
};

function EmptyChartNote({ text }: { text: string }) {
  return (
    <div
      style={{
        fontSize: "12px",
        fontFamily: '"Mukta", "DM Sans", sans-serif',
        fontWeight: 300,
        color: "rgba(245, 233, 218, 0.7)",
        textAlign: "center",
        padding: "26px 0",
        border: "1px dashed rgba(245, 233, 218, 0.08)",
        borderRadius: "12px",
      }}
    >
      {text}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Within-sit gaze steadiness arc — per-second 0/1 samples smoothed with a
// rolling mean. Upgrades for readability:
//   • "held N% of gaze time" headline so the chart has a takeaway
//   • faint separators at each 60s gaze-round boundary
//   • steady / drifting side labels so the y-axis has meaning
// ---------------------------------------------------------------------------
function GazeSteadinessArc({ samples }: { samples: number[] }) {
  const width = 600;
  const height = 96;
  const padX = 8;
  const padY = 8;

  const smoothed = useMemo(() => {
    if (samples.length === 0) return [] as number[];
    const window = 5;
    const out: number[] = [];
    for (let i = 0; i < samples.length; i += 1) {
      let sum = 0;
      let count = 0;
      for (let j = Math.max(0, i - window + 1); j <= i; j += 1) {
        sum += samples[j];
        count += 1;
      }
      out.push(sum / count);
    }
    return out;
  }, [samples]);

  if (smoothed.length === 0) {
    return <EmptyChartNote text="appears after your next sit with the camera on" />;
  }

  const heldPercent = Math.round(
    (samples.reduce((s, v) => s + v, 0) / samples.length) * 100
  );

  const stepX = (width - padX * 2) / Math.max(1, smoothed.length - 1);
  const yFor = (v: number) => padY + (1 - v) * (height - padY * 2);
  const points = smoothed.map((v, i) => `${padX + i * stepX},${yFor(v)}`).join(" ");

  // Gaze rounds are 60s each — separators mark the boundaries so the five
  // rounds read as chapters.
  const roundBoundaries: number[] = [];
  for (let s = 60; s < samples.length; s += 60) roundBoundaries.push(s);

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: "8px",
          marginBottom: "10px",
        }}
      >
        <span
          style={{
            fontSize: "26px",
            fontFamily: '"Crimson Text", Georgia, serif',
            color: "rgba(245, 233, 218, 0.92)",
            lineHeight: 1,
          }}
        >
          {heldPercent}%
        </span>
        <span style={AXIS_LABEL}>of gaze time held steady</span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "8px" }}>
        {/* y-axis meaning */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "2px 0",
          }}
        >
          <span style={AXIS_LABEL}>steady</span>
          <span style={AXIS_LABEL}>drifting</span>
        </div>

        <div>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            style={{ width: "100%", height: "96px", display: "block" }}
          >
            <defs>
              <linearGradient id="arc-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(255,179,71,0.32)" />
                <stop offset="100%" stopColor="rgba(255,179,71,0)" />
              </linearGradient>
            </defs>

            {/* Reference line at fully-steady */}
            <line
              x1={padX}
              y1={yFor(1)}
              x2={width - padX}
              y2={yFor(1)}
              stroke="rgba(245,233,218,0.10)"
              strokeWidth="1"
              strokeDasharray="2 5"
              vectorEffect="non-scaling-stroke"
            />

            {/* Round separators */}
            {roundBoundaries.map((s) => (
              <line
                key={s}
                x1={padX + s * stepX}
                y1={padY}
                x2={padX + s * stepX}
                y2={height - padY}
                stroke="rgba(245,233,218,0.08)"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            ))}

            <polyline
              points={`${padX},${height - padY} ${points} ${
                padX + (smoothed.length - 1) * stepX
              },${height - padY}`}
              fill="url(#arc-fill)"
              stroke="none"
            />
            <polyline
              points={points}
              fill="none"
              stroke="rgba(255, 200, 130, 0.9)"
              strokeWidth={1.6}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginTop: "4px",
            }}
          >
            <span style={AXIS_LABEL}>round 1</span>
            <span style={AXIS_LABEL}>
              round {Math.min(5, Math.ceil(samples.length / 60))}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Trend chart — one value per sit. Readability upgrades:
//   • current value stated as a headline, with unit
//   • visible dots per sit while data is sparse (≤14 points)
//   • soft area fill + min/max gridlines
//   • works from a single data point (dot + value, no degenerate line)
// ---------------------------------------------------------------------------
function TrendChart({
  values,
  unitLabel,
  hint,
  emptyText,
}: {
  values: number[];
  unitLabel: string;
  hint?: string;
  emptyText: string;
}) {
  const fillId = useId();
  const width = 600;
  const height = 84;
  const padX = 10;
  const padY = 12;

  if (values.length === 0) {
    return <EmptyChartNote text={emptyText} />;
  }

  const current = values[values.length - 1];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const stepX =
    values.length === 1 ? 0 : (width - padX * 2) / (values.length - 1);
  const yFor = (v: number) =>
    values.length === 1
      ? height / 2
      : padY + (1 - (v - min) / range) * (height - padY * 2);
  const xFor = (i: number) => (values.length === 1 ? width / 2 : padX + i * stepX);

  const points = values.map((v, i) => `${xFor(i)},${yFor(v)}`).join(" ");
  const showDots = values.length <= 14;

  const fmt = (v: number) => v.toFixed(v < 10 && v % 1 !== 0 ? 1 : 0);

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: "8px",
          marginBottom: "10px",
          flexWrap: "wrap",
        }}
      >
        <span
          style={{
            fontSize: "26px",
            fontFamily: '"Crimson Text", Georgia, serif',
            color: "rgba(245, 233, 218, 0.92)",
            lineHeight: 1,
          }}
        >
          {fmt(current)}
          <span
            style={{
              fontSize: "14px",
              fontFamily: '"Mukta", "DM Sans", sans-serif',
              fontWeight: 300,
              color: "rgba(245, 233, 218, 0.45)",
              marginLeft: "4px",
            }}
          >
            {unitLabel}
          </span>
        </span>
        <span style={AXIS_LABEL}>latest sit</span>
        {hint && (
          <span style={{ ...AXIS_LABEL, marginLeft: "auto" }}>{hint}</span>
        )}
      </div>

      <div style={{ position: "relative" }}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          style={{ width: "100%", height: "84px", display: "block" }}
        >
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(255,179,71,0.22)" />
              <stop offset="100%" stopColor="rgba(255,179,71,0)" />
            </linearGradient>
          </defs>

          {/* min / max gridlines */}
          {values.length > 1 && (
            <>
              <line
                x1={padX}
                y1={yFor(max)}
                x2={width - padX}
                y2={yFor(max)}
                stroke="rgba(245,233,218,0.08)"
                strokeWidth="1"
                strokeDasharray="2 5"
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={padX}
                y1={yFor(min)}
                x2={width - padX}
                y2={yFor(min)}
                stroke="rgba(245,233,218,0.08)"
                strokeWidth="1"
                strokeDasharray="2 5"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}

          {values.length > 1 && (
            <>
              <polyline
                points={`${xFor(0)},${height - padY} ${points} ${xFor(
                  values.length - 1
                )},${height - padY}`}
                fill={`url(#${fillId})`}
                stroke="none"
              />
              <polyline
                points={points}
                fill="none"
                stroke="rgba(255, 200, 130, 0.9)"
                strokeWidth={1.6}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
        </svg>

        {/* Dots as HTML overlays so they stay circular despite the SVG's
            horizontal stretch. Shown while data is sparse; the latest sit
            always gets the bright marker. */}
        {values.map((v, i) => {
          const isLast = i === values.length - 1;
          if (!showDots && !isLast) return null;
          const xPct = (xFor(i) / width) * 100;
          const yPct = (yFor(v) / height) * 100;
          return (
            <div
              key={i}
              aria-hidden
              style={{
                position: "absolute",
                left: `calc(${xPct}% - ${isLast ? 4 : 2.5}px)`,
                top: `calc(${yPct}% - ${isLast ? 4 : 2.5}px)`,
                width: isLast ? "8px" : "5px",
                height: isLast ? "8px" : "5px",
                borderRadius: "50%",
                background: isLast
                  ? "rgba(255, 220, 160, 1)"
                  : "rgba(255, 200, 130, 0.55)",
                boxShadow: isLast ? "0 0 10px rgba(255, 200, 130, 0.45)" : "none",
                pointerEvents: "none",
              }}
            />
          );
        })}
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginTop: "4px",
        }}
      >
        <span style={AXIS_LABEL}>
          {values.length === 1 ? "first sit" : `${values.length} sits`}
        </span>
        <span style={AXIS_LABEL}>
          {values.length > 1 ? `${fmt(min)}–${fmt(max)} ${unitLabel}` : "your trend starts here"}
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
function hasCameraReading(session: SessionRecord) {
  return (session.longestGazeSec ?? 0) > 0 || (session.blinkRateDuringGaze ?? 0) > 0 ||
    session.gazeStabilitySamples?.includes(1) === true;
}

export default function HistoryPage({ accountId }: { accountId: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const [remoteChart, setRemoteChart] = useState<Awaited<ReturnType<typeof loadLatestGazeChart>>>(null);
  const [chartStatus, setChartStatus] = useState<"idle" | "loading" | "error">("idle");
  const [, refreshHistory] = useState(0);
  useEffect(() => {
    const refresh = () => refreshHistory(value => value + 1);
    window.addEventListener("drishti:profile-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      request.current?.abort();
      window.removeEventListener("drishti:profile-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  async function openProgress() {
    dialog.current?.showModal();
    void syncHistory(accountId).catch(() => {});
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setChartStatus("loading");
    try {
      const chart = await loadLatestGazeChart(accountId, controller.signal);
      if (controller.signal.aborted) return;
      setRemoteChart(chart);
      setChartStatus("idle");
    } catch {
      if (!controller.signal.aborted) setChartStatus("error");
    }
  }
  const history = loadHistory().filter(s => Number.isFinite(Date.parse(s.date)))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const day = getMandalaDay(history);
  const pendingCount = Object.keys(getActiveProfile()?.pendingSessions ?? {}).length;
  const days = Array.from({ length: 14 }, (_, i) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - 13 + i);
    return { date, minutes: 0, sits: 0 };
  });
  const byDate = new Map(days.map(d => [d.date.toDateString(), d]));
  for (const session of history) {
    const d = byDate.get(new Date(session.date).toDateString());
    if (d) {
      d.sits++;
      if (Number.isFinite(session.durationMin)) d.minutes += session.durationMin;
    }
  }
  const daysPracticed = days.filter(d => d.sits > 0).length;
  const minutes = Math.round(days.reduce((sum, d) => sum + d.minutes, 0));
  const tallest = Math.max(1, ...days.map(d => d.minutes));
  // Older records can contain zero-filled camera fields even with the camera
  // off. Include them in practice totals; only plot confirmed camera activity.
  const measured = history.filter(hasCameraReading);
  const localChart = measured.find(s => s.gazeStabilitySamples?.length);
  const latestArc = remoteChart && (!localChart || Date.parse(remoteChart.date) > Date.parse(localChart.date))
    ? remoteChart : localChart;
  const recent = measured.slice(0, 30).reverse();
  const numeric = (v: number | undefined): v is number => typeof v === "number" && Number.isFinite(v);
  if (RESEARCH_MODE) return <section className="record-unavailable"><h1>Record</h1><p>Hidden in research mode.</p></section>;

  const art = `/record/day-${String(Math.max(1, day)).padStart(2, "0")}.svg`;
  return <section className="record-landscape" aria-label="Practice record">
    <div className="record-panorama">
      {[0, 1439].map(edge => (
        <svg key={edge} className={edge ? "record-edge right" : "record-edge left"}
          aria-hidden="true" viewBox={`${edge} 0 1 900`} preserveAspectRatio="none">
          <image href={art} width="1440" height="900" />
        </svg>
      ))}
      <picture>
        {/* Upright screens get a wider view of the same drawing, whose sky and
            ground carry on past its frame, so the whole ring fits. */}
        <source media="(max-aspect-ratio: 3/4)" srcSet={`${art}#svgView(viewBox(-664,-431,2769,1731))`} />
        <img className="record-landscape__art" src={art}
          alt={day ? `Growth artwork for day ${day}` : "A seed resting in a clay lamp"} />
      </picture>
    </div>
    <div className="record-landscape__footer">
      <h1>{day ? `Day ${day} of 48` : "Your first sit"}</h1>
      <button className="record-action" aria-haspopup="dialog" onClick={() => void openProgress()}>View progress</button>
    </div>

    <dialog ref={dialog} className="record-drawer" aria-labelledby="record-progress-title"
      onClick={e => {
        if (e.target !== e.currentTarget) return;
        const bounds = e.currentTarget.getBoundingClientRect();
        if (e.clientX < bounds.left || e.clientX > bounds.right) dialog.current?.close();
      }}>
      <header><h2 id="record-progress-title">Your practice</h2>
        <button className="record-action" onClick={() => dialog.current?.close()}>Close</button></header>
      {pendingCount > 0 && <p role="status">Saved on this device. {pendingCount === 1 ? "1 sit is" : `${pendingCount} sits are`} waiting to sync.</p>}
      <section aria-labelledby="record-fortnight">
        <h3 id="record-fortnight">Last 14 days</h3>
        <div className="record-totals"><div><strong>{daysPracticed}</strong> {daysPracticed === 1 ? "day" : "days"} practiced</div><div><strong>{minutes}</strong> {minutes === 1 ? "minute" : "minutes"}</div></div>
        <ol className="record-days" aria-label="Daily practice time">{days.map(d => {
          const description = `${formatDate(d.date.toISOString())} · ${d.sits} ${d.sits === 1 ? "sit" : "sits"} · ${Number(d.minutes.toFixed(1))} min`;
          return <li key={d.date.toDateString()} title={description} aria-label={description}>
            <span className={d.sits ? "record-day-bar practiced" : "record-day-bar"}
              style={{ height: d.sits ? `max(4px, ${100 * d.minutes / tallest}%)` : "2px" }} /></li>;
        })}</ol>
        <div className="record-axis"><span>{formatDate(days[0].date.toISOString())}</span><span>Today</span></div>
      </section>
      {!latestArc && chartStatus !== "idle" && <p role="status">
        {chartStatus === "loading" ? "Loading gaze chart…" : "Couldn’t load the gaze chart. Reopen progress to retry."}
      </p>}
      {latestArc?.gazeStabilitySamples && <section>
        <h3>Last measured gaze</h3><p className="record-date">{formatDate(latestArc.date)}</p>
        <GazeSteadinessArc samples={latestArc.gazeStabilitySamples} />
      </section>}
      {measured.length > 0 && <details className="record-more"><summary>Camera trends</summary>
        <h4>Longest gaze</h4><TrendChart values={recent.map(s => s.longestGazeSec).filter(numeric)} unitLabel="s" emptyText="No gaze measurements yet." />
        <h4>Blink rate</h4><TrendChart values={recent.map(s => s.blinkRateDuringGaze).filter(numeric)} unitLabel="/min" emptyText="No blink measurements yet." />
      </details>}
      {history.length ? <details className="record-more"><summary>Earlier sessions · {history.length}</summary>
        <ul className="record-history">{history.map(s => <li key={s.id}>
          <div><time dateTime={s.date}>{formatDate(s.date)} · {formatTime(s.date)}</time><span>{s.durationMin} min</span></div>
          {hasCameraReading(s) && <p>
            {numeric(s.longestGazeSec) && <span>Longest gaze {s.longestGazeSec} s</span>}
            {numeric(s.blinkRateDuringGaze) && <span className="record-blinks">Blinks {s.blinkRateDuringGaze.toFixed(1)}/min</span>}
          </p>}
          {s.feeling && <p>{s.feeling}</p>}{s.note && <p>{s.note}</p>}
        </li>)}</ul>
      </details> : <p>Complete a sit to start your record.</p>}
    </dialog>
  </section>;
}
