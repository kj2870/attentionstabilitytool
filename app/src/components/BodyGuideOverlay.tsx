import type { BodyRegion } from "../lib/sessionScript";

type BodyGuideOverlayProps = {
  activeRegion: BodyRegion;
  phaseSecondsLeft: number;
};

// Matches sessionScript.ts — each body phase is 12s: 8s clench, 4s release.
const PHASE_TOTAL = 12;
const RELEASE_SECONDS = 4;
const CLENCH_SECONDS = PHASE_TOTAL - RELEASE_SECONDS;

const LINE = "rgba(223, 210, 188, 0.5)";
const AMBER = "#ffb961";

// The same figure as on the Instructions page (assets/instructions/body.svg).
const OUTLINE = [
  "M36 20q-1 3-7 4c-2 1-3 3-4 7l-5 15q-1 5 2 4l8-16m14-14q1 3 7 4c2 1 3 3 4 7l5 15q1 5-2 4l-8-16",
  "M31 29q2 8 1 13-3 7-1 15l2 13-2 4h7l2-24 2 24h7l-2-4 2-13q2-8-1-15-1-5 1-13",
];
const DETAIL = "M35 29q5 3 10 0m-8 13q3 2 6 0";
const TRUNK = "M36 18q0 5-7 6l2 5q2 8 1 13-3 7-1 15l2 13-2 4h7l2-24 2 24h7l-2-4 2-13q2-8-1-15-1-5 1-13l2-5q-7-1-7-6z";
const ARMS = "M29 24c-2 1-3 3-4 7l-5 15q-1 5 2 4l8-16 1-5zM51 24c2 1 3 3 4 7l5 15q1 5-2 4l-8-16-1-5z";
const HEAD = { cx: 40, cy: 12, rx: 5.7, ry: 7.3 };

// Where each region sits on the trunk, top to bottom, in the figure's units.
const BANDS: Partial<Record<BodyRegion, [number, number]>> = {
  neck: [18.5, 23.5],
  backShoulders: [23.5, 35],
  pelvis: [39, 51],
  thighs: [50, 61],
  calves: [61, 71],
  feet: [71.5, 76],
};
const REGIONS: BodyRegion[] = ["feet", "calves", "thighs", "pelvis", "backShoulders", "armsFingers", "neck", "face"];

function RegionShape({ region }: { region: BodyRegion }) {
  if (region === "face") return <ellipse {...HEAD} />;
  if (region === "armsFingers") return <path d={ARMS} />;
  return <path d={TRUNK} mask={`url(#body-${region})`} />;
}

export default function BodyGuideOverlay({
  activeRegion,
  phaseSecondsLeft,
}: BodyGuideOverlayProps) {
  const isClench = phaseSecondsLeft > RELEASE_SECONDS;
  const elapsedInHalf = isClench
    ? PHASE_TOTAL - phaseSecondsLeft
    : RELEASE_SECONDS - phaseSecondsLeft;
  const halfProgress = Math.max(
    0,
    Math.min(1, elapsedInHalf / (isClench ? CLENCH_SECONDS : RELEASE_SECONDS))
  );

  // Light gathers during the clench and lets go during the release.
  const intensity = isClench
    ? 0.55 + halfProgress * 0.45
    : 1.0 - halfProgress * 0.7;

  return (
    <svg
      viewBox="4 0 72 80"
      aria-hidden="true"
      style={{
        // Always fits its container, feet to head.
        height: "min(100%, 380px)",
        maxWidth: "min(80vw, 342px)",
        overflow: "visible",
        pointerEvents: "none",
      }}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <filter id="body-glow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="3.2" />
        </filter>
        {/* Soft-edged bands, so light fades along the body instead of being cut. */}
        {Object.entries(BANDS).map(([region, [top, bottom]]) => {
          const soft = Math.min(2, (bottom - top) / 3);
          const at = (y: number) => `${((y - (top - soft)) / (bottom - top + 2 * soft)) * 100}%`;
          return (
            <g key={region}>
              <linearGradient id={`body-${region}-fade`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#000" />
                <stop offset={at(top + soft)} stopColor="#fff" />
                <stop offset={at(bottom - soft)} stopColor="#fff" />
                <stop offset="1" stopColor={region === "feet" ? "#fff" : "#000"} />
              </linearGradient>
              <mask id={`body-${region}`} maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80">
                <rect x="0" y={top - soft} width="80" height={bottom - top + 2 * soft} fill={`url(#body-${region}-fade)`} />
              </mask>
            </g>
          );
        })}
      </defs>

      {/* One layer per region, so moving up the body is a cross-fade. */}
      {REGIONS.map((region) => (
        <g
          key={region}
          fill={AMBER}
          style={{
            opacity: region === activeRegion ? intensity : 0,
            transition: "opacity 1s ease",
          }}
        >
          <g filter="url(#body-glow)" opacity="0.75"><RegionShape region={region} /></g>
          <g opacity="0.85"><RegionShape region={region} /></g>
        </g>
      ))}

      <g stroke={LINE} strokeWidth="0.9">
        <ellipse {...HEAD} />
        {OUTLINE.map((d) => <path key={d} d={d} />)}
        <path d={DETAIL} strokeWidth="0.7" opacity="0.6" />
      </g>
    </svg>
  );
}
