export type BodyRegion =
  | "feet"
  | "calves"
  | "thighs"
  | "pelvis"
  | "backShoulders"
  | "armsFingers"
  | "neck"
  | "face";

export type BreathAction = "inhale" | "exhale";

export type VisualMode =
  | "settle"
  | "body"
  | "breath"
  | "gaze"
  | "eyesClosed"
  | "integrate";

export type SessionPhase = {
  id: string;
  label: string;
  durationSec: number;
  instruction: string;
  visualMode: VisualMode;
  bodyRegion?: BodyRegion;
  breathAction?: BreathAction;
  fireSoundOn?: boolean;
};

const BODY_SEQUENCE: Array<{ region: BodyRegion; instruction: string }> = [
  { region: "feet", instruction: "feet" },
  { region: "calves", instruction: "calves" },
  { region: "thighs", instruction: "thighs" },
  { region: "pelvis", instruction: "pelvis and abs" },
  { region: "backShoulders", instruction: "back and shoulders" },
  { region: "armsFingers", instruction: "arms" },
  { region: "neck", instruction: "neck" },
  { region: "face", instruction: "face" },
];

export function createSessionScript(): SessionPhase[] {
  const phases: SessionPhase[] = [
    {
      id: "settle-1",
      label: "Settle",
      durationSec: 15,
      instruction: "Sit tall. Uncross your arms and legs. Place the device at eye level.",
      visualMode: "settle",
    },
    {
      id: "settle-2",
      label: "Settle",
      durationSec: 15,
      instruction: "Soften your shoulders and jaw. Let your breath settle.",
      visualMode: "settle",
    },
  ];

  BODY_SEQUENCE.forEach((item, index) => {
    phases.push({
      id: `body-${index + 1}`,
      label: "Tense + Release",
      durationSec: 12,
      instruction: item.instruction,
      visualMode: "body",
      bodyRegion: item.region,
    });
  });

  for (let i = 1; i <= 10; i += 1) {
    phases.push({
      id: `breath-${i}-in`,
      label: "Regulate",
      durationSec: 4,
      instruction: "Inhale",
      visualMode: "breath",
      breathAction: "inhale",
    });

    phases.push({
      id: `breath-${i}-out`,
      label: "Regulate",
      durationSec: 8,
      instruction: "Exhale",
      visualMode: "breath",
      breathAction: "exhale",
    });
  }

  for (let i = 1; i <= 5; i += 1) {
    phases.push({
      id: `gaze-${i}`,
      label: "Focus",
      durationSec: 60,
      instruction: "Gaze",
      visualMode: "gaze",
      fireSoundOn: true,
    });

    // Round 5 flows directly into open awareness — no eyes-closed break.
    if (i < 5) {
      phases.push({
        id: `eyes-closed-${i}`,
        label: "Eyes Closed",
        durationSec: 12,
        instruction: "Eyes closed",
        visualMode: "eyesClosed",
        fireSoundOn: true,
      });
    }
  }

  phases.push({
    id: "integrate",
    label: "Integrate",
    durationSec: 66,
    instruction: "Open awareness",
    visualMode: "integrate",
    fireSoundOn: true,
  });

  return phases;
}

export function getScriptTotalDuration(script: SessionPhase[]) {
  return script.reduce((sum, phase) => sum + phase.durationSec, 0);
}

// The diya takes 2.4s to fade out after a round; swap footage only after that.
const FLAME_FADE_OUT_SEC = 4;

/**
 * Which gaze round's flame footage should be loaded (1-based). During an
 * eyes-closed hold this moves on to the next round once the diya is dark, which
 * leaves the rest of the hold for it to load.
 */
export function getFlameRound(
  phase: SessionPhase | undefined,
  phaseSecondsLeft: number,
): number {
  if (phase?.visualMode === "integrate") return 5;
  if (phase?.visualMode !== "gaze" && phase?.visualMode !== "eyesClosed") return 1;

  const round = Number(phase.id.split("-").pop());
  const fadedOut = phase.durationSec - phaseSecondsLeft >= FLAME_FADE_OUT_SEC;
  return phase.visualMode === "eyesClosed" && fadedOut ? round + 1 : round;
}
