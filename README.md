# Drishti

Drishti is an 11-minute attention exercise built around candle gazing (*trataka*). You watch a flame on screen for five one-minute rounds. With a webcam, you can see how long you held your gaze steady and how that changed across sessions.

[Try Drishti](https://attentionstabilitytool.vercel.app/) · Google sign-in · Camera optional

<p>
  <img src="docs/screens/home.png" width="48%" alt="Home screen showing the week's sessions">
  <img src="docs/screens/gaze.png" width="48%" alt="The on-screen flame during a gaze round">
</p>

## The session

You relax eight muscle groups, then take ten paced breaths (four seconds in, eight out). The [session](src/lib/sessionScript.ts) includes five minutes of flame gazing. Your streak pauses during the 12-second breaks between rounds.

![The session starts with 30 seconds to settle, 96 seconds of muscle relaxation and two minutes of breathing. Five 60-second gaze rounds with 12-second breaks start at 4:06. The final rest lasts 66 seconds.](docs/charts/session.svg)

## How gaze tracking works

[MediaPipe Face Landmarker](src/lib/faceLandmarks.ts) runs in your browser. Before the session, Drishti uses the median iris position and head angle from 90 usable frames as your baseline. If you start sooner, it uses samples from the opening 30 seconds when available.

Once a second during each gaze round, [Drishti checks](src/pages/SessionPage.tsx) whether your gaze is steady.

| Signal | What counts as steady |
| --- | --- |
| Eyes | The average eye aspect ratio (lid gap relative to eye width) exceeds 0.18, with no detected blink that second. |
| Iris position | The iris center stays within 8% of eye width horizontally and 8% of lid opening vertically relative to baseline. |
| Head rotation | Turning, nodding and tilting each stay within 8.6° of the starting angle. |
| Tracking quality | Drishti detected a face within the last 1.5 seconds and hasn’t flagged the signal as poor. |

If iris or head data is missing, Drishti skips that check. It counts eyelid closures lasting 40–500 milliseconds as blinks, with at least 120 milliseconds between detections.

## Reading the results

A steady second adds one to both the current streak and the total. A missed second resets only the streak.

![Example of a 15-second gaze trace. A blink at second 5 and a head turn at second 13 split the trace into runs of 4, 7 and 2 seconds.](docs/charts/streak.svg)

In this example, the longest streak is **7 seconds** and total steady time is **13 of 15 seconds**. A blink can break a streak while you’re concentrating, and your mind can wander while your eyes stay still. Gaze alone can’t tell you how focused you were.

Video stays on your device. Drishti [saves session records](src/lib/storage.ts) locally and syncs them to Supabase. The developer can see those records, including the per-second gaze samples and any notes you add.

<details>
<summary><strong>Run locally</strong></summary>

Use Node.js 22.12+ and a fresh Supabase project.

1. Run [the schema](scripts/supabase-schema-v4.sql) in the Supabase SQL editor. **It drops and recreates the sessions and profiles tables.**
2. Enable Google sign-in in Supabase and allow redirects to `http://localhost:5173/`.
3. Copy [`config/.env.example`](config/.env.example) to `.env.local` in the project root and fill in your Supabase URL and anon key.

```sh
npm ci
npm run dev
```

Run `npm test` for session timing and streak tests, `npm run lint` for linting and `npm run build` for a production build.

</details>

<details>
<summary><strong>License</strong></summary>

All rights reserved for the application code. Mukta uses the [SIL Open Font License](src/assets/fonts/Mukta-OFL.txt). Samarkan is shareware from Titivillus Foundry. The $7.50 registration for continued use is unpaid.

</details>
