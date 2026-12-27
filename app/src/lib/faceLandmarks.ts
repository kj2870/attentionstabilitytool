import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

// Per-frame eye metrics derived from MediaPipe face landmarks.
// All values are normalised to video frame coordinates (0..1 space).
export type EyeMetricsSnapshot = {
  // Whether a face with usable landmarks was found this frame.
  facePresent: boolean;
  // Vertical eyelid gap estimates (legacy single-pair measure, kept for back-compat).
  leftEyeOpen: number;
  rightEyeOpen: number;
  // Mean of left/right openness — used by the existing blink event logic.
  eyeOpenAvg: number;
  // Convenience flag for "closed-like" eye state in this frame.
  blinkLikely: boolean;

  // --- New fields for confident gaze tracking ---
  // Eye Aspect Ratio (EAR) per eye — robust to head tilt and distance.
  leftEAR: number;
  rightEAR: number;
  // Mean EAR of both eyes; primary signal for "eyes open" going forward.
  earAvg: number;
  // Iris centre relative to the line between the eye's own corners, in eye
  // widths, so one unit means the same thing on both axes.
  // x: 0 = the corner at image left, 1 = the corner at image right.
  // y: 0.5 = on the corner line, larger = lower.
  // Eyelids are deliberately not part of this: they drift during a long gaze.
  leftIrisX: number;
  leftIrisY: number;
  rightIrisX: number;
  rightIrisY: number;
  // Mean iris position across both eyes (the "gaze direction" signal).
  irisX: number;
  irisY: number;
  // True if iris landmarks were available (model has them by default but be defensive).
  irisAvailable: boolean;

  // --- Head pose (Phase 1b) ---
  // Euler angles in radians, derived from MediaPipe's facial transformation matrix.
  // yaw   = rotation around vertical axis (turning head left/right)
  // pitch = rotation around horizontal axis (nodding up/down)
  // roll  = rotation around forward axis (tilting head sideways)
  headYaw: number;
  headPitch: number;
  headRoll: number;
  // True if a head pose matrix was produced this frame.
  headPoseAvailable: boolean;

  // Face bounds as fractions of the video frame, for camera setup.
  faceCenterX: number;
  faceCenterY: number;
  faceHeight: number;
};

// --- Landmark indices (MediaPipe Face Landmarker, 478-point mesh) ---
// Single eyelid pair (legacy, used by existing blink logic).
const LEFT_EYE_TOP = 159;
const LEFT_EYE_BOTTOM = 145;
const RIGHT_EYE_TOP = 386;
const RIGHT_EYE_BOTTOM = 374;

// Six points per eye for Eye Aspect Ratio (EAR).
// Order: outer corner, upper-outer, upper-inner, inner corner, lower-inner, lower-outer.
const LEFT_EYE_EAR = [33, 160, 158, 133, 153, 144];
const RIGHT_EYE_EAR = [362, 385, 387, 263, 373, 380];

// Iris centres (provided by MediaPipe's iris refinement, included by default in the .task model).
const LEFT_IRIS_CENTER = 468;
const RIGHT_IRIS_CENTER = 473;

type Pt = { x: number; y: number };

// Landmarks arrive as fractions of the frame's width and height, so a unit of x
// and a unit of y differ on any frame that isn't square. Scale to pixels before
// measuring a shape, or the same eye reads twice as open on a laptop as on a
// phone held upright.
function toPixels(p: Pt, width: number, height: number): Pt {
  return { x: p.x * width, y: p.y * height };
}

function dist(a: Pt, b: Pt): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

// Standard Eye Aspect Ratio computation. Returns ~0.30+ for open, ~0.10 for closed.
export function computeEAR(landmarks: Pt[], idx: number[]): number {
  const p1 = landmarks[idx[0]];
  const p2 = landmarks[idx[1]];
  const p3 = landmarks[idx[2]];
  const p4 = landmarks[idx[3]];
  const p5 = landmarks[idx[4]];
  const p6 = landmarks[idx[5]];
  if (!p1 || !p2 || !p3 || !p4 || !p5 || !p6) return 0;

  const horizontal = dist(p1, p4);
  if (horizontal === 0) return 0;

  return (dist(p2, p6) + dist(p3, p5)) / (2 * horizontal);
}

// Extracts (yaw, pitch, roll) in radians from a 4x4 head-pose matrix.
// MediaPipe returns a column-major flat array of 16 numbers (OpenGL convention).
// Column-major index for row r, column c: m[c * 4 + r].
function extractEulerAngles(matrix: number[]): { yaw: number; pitch: number; roll: number } {
  // Rotation submatrix R (3x3) — column-major. Only the entries we need.
  const r00 = matrix[0];
  const r02 = matrix[8];
  const r10 = matrix[1];
  const r11 = matrix[5];
  const r12 = matrix[9];
  const r20 = matrix[2];
  const r22 = matrix[10];

  // YXZ Euler order (yaw around Y, pitch around X, roll around Z).
  // Standard derivation: pitch = asin(-r12); yaw = atan2(r02, r22); roll = atan2(r10, r11).
  // We clamp the asin argument to avoid NaN from floating-point drift outside [-1, 1].
  const sinPitch = Math.min(1, Math.max(-1, -r12));
  const pitch = Math.asin(sinPitch);

  let yaw: number;
  let roll: number;

  // Gimbal-lock guard: when |pitch| ≈ pi/2, yaw and roll become indeterminate.
  if (Math.abs(sinPitch) < 0.9999) {
    yaw = Math.atan2(r02, r22);
    roll = Math.atan2(r10, r11);
  } else {
    yaw = Math.atan2(-r20, r00);
    roll = 0;
  }

  return { yaw, pitch, roll };
}

// Returns the iris centre in the eye's own frame: along the corner-to-corner
// line (x) and across it (y), both in eye widths. Following the corner line
// keeps a head tilt from reading as an eye movement.
export function computeIrisPosition(
  landmarks: Pt[],
  irisCenterIdx: number,
  outerIdx: number,
  innerIdx: number
): { x: number; y: number; available: boolean } {
  const missing = { x: 0.5, y: 0.5, available: false };
  const iris = landmarks[irisCenterIdx];
  const outer = landmarks[outerIdx];
  const inner = landmarks[innerIdx];
  if (!iris || !outer || !inner) return missing;

  // Order corners by x so both eyes share one direction and can be averaged.
  const [a, b] = outer.x <= inner.x ? [outer, inner] : [inner, outer];
  const width = dist(a, b);
  if (width === 0) return missing;

  const ux = (b.x - a.x) / width;
  const uy = (b.y - a.y) / width;
  const mx = iris.x - (a.x + b.x) / 2;
  const my = iris.y - (a.y + b.y) / 2;
  return {
    x: 0.5 + (mx * ux + my * uy) / width,
    y: 0.5 + (my * ux - mx * uy) / width,
    available: true,
  };
}

export class SessionFaceLandmarker {
  private landmarker: FaceLandmarker | null = null;
  private initializing = false;

  // Initialises the MediaPipe Face Landmarker once.
  // Safe to call repeatedly; concurrent init calls are ignored.
  async init() {
    if (this.landmarker || this.initializing) return;

    this.initializing = true;

    try {
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/wasm"
      );

      this.landmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
        },
        runningMode: "VIDEO",
        numFaces: 1,
        // Provides a 4x4 head pose matrix per frame — we extract Euler angles
        // from it to detect head rotation (the user can otherwise look at
        // screen corners by turning their head without iris moving).
        outputFacialTransformationMatrixes: true,
      });
    } finally {
      this.initializing = false;
    }
  }

  // Runs landmark inference for a single video frame.
  // Input: a ready HTMLVideoElement.
  // Output: full eye metrics snapshot, or null when detection cannot run safely.
  detect(video: HTMLVideoElement): EyeMetricsSnapshot | null {
    if (!this.landmarker) return null;
    if (video.readyState < 2) return null;
    if (!video.videoWidth || !video.videoHeight) return null;

    const result = this.landmarker.detectForVideo(video, performance.now());
    const landmarks = result.faceLandmarks?.[0];

    if (!landmarks || landmarks.length === 0) {
      return {
        facePresent: false,
        leftEyeOpen: 0,
        rightEyeOpen: 0,
        eyeOpenAvg: 0,
        blinkLikely: false,
        leftEAR: 0,
        rightEAR: 0,
        earAvg: 0,
        leftIrisX: 0.5,
        leftIrisY: 0.5,
        rightIrisX: 0.5,
        rightIrisY: 0.5,
        irisX: 0.5,
        irisY: 0.5,
        irisAvailable: false,
        headYaw: 0,
        headPitch: 0,
        headRoll: 0,
        headPoseAvailable: false,
        faceCenterX: 0.5,
        faceCenterY: 0.5,
        faceHeight: 0,
      };
    }

    // Head pose — extract Euler angles from the 4x4 transformation matrix if present.
    let headYaw = 0;
    let headPitch = 0;
    let headRoll = 0;
    let headPoseAvailable = false;
    const matrices = result.facialTransformationMatrixes;
    if (matrices && matrices.length > 0 && matrices[0].data) {
      const arr = Array.from(matrices[0].data);
      if (arr.length >= 16) {
        const angles = extractEulerAngles(arr);
        headYaw = angles.yaw;
        headPitch = angles.pitch;
        headRoll = angles.roll;
        headPoseAvailable = true;
      }
    }

    // --- Legacy single-pair measure (kept so existing blink code keeps working) ---
    const leftEyeOpen = Math.abs(
      landmarks[LEFT_EYE_TOP].y - landmarks[LEFT_EYE_BOTTOM].y
    );
    const rightEyeOpen = Math.abs(
      landmarks[RIGHT_EYE_TOP].y - landmarks[RIGHT_EYE_BOTTOM].y
    );
    const eyeOpenAvg = (leftEyeOpen + rightEyeOpen) / 2;

    const blinkLikely = eyeOpenAvg < 0.0105;

    // --- New robust signals ---
    const pixels = landmarks.map((p) => toPixels(p, video.videoWidth, video.videoHeight));
    const leftEAR = computeEAR(pixels, LEFT_EYE_EAR);
    const rightEAR = computeEAR(pixels, RIGHT_EYE_EAR);
    const earAvg = (leftEAR + rightEAR) / 2;

    const leftIris = computeIrisPosition(pixels, LEFT_IRIS_CENTER, 33, 133);
    const rightIris = computeIrisPosition(pixels, RIGHT_IRIS_CENTER, 263, 362);

    const irisAvailable = leftIris.available && rightIris.available;
    const irisX = (leftIris.x + rightIris.x) / 2;
    const irisY = (leftIris.y + rightIris.y) / 2;

    let minX = 1, maxX = 0, minY = 1, maxY = 0;
    for (const p of landmarks) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }

    return {
      facePresent: true,
      leftEyeOpen,
      rightEyeOpen,
      eyeOpenAvg,
      blinkLikely,
      leftEAR,
      rightEAR,
      earAvg,
      leftIrisX: leftIris.x,
      leftIrisY: leftIris.y,
      rightIrisX: rightIris.x,
      rightIrisY: rightIris.y,
      irisX,
      irisY,
      irisAvailable,
      headYaw,
      headPitch,
      headRoll,
      headPoseAvailable,
      faceCenterX: (minX + maxX) / 2,
      faceCenterY: (minY + maxY) / 2,
      faceHeight: maxY - minY,
    };
  }

  // Releases MediaPipe resources.
  close() {
    this.landmarker?.close();
    this.landmarker = null;
  }
}
