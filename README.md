# Drishti

Drishti is an 11-minute attention exercise built around candle gazing (*trataka*). You watch a flame on screen for five one-minute rounds. With a webcam, you can see how long you held your gaze steady and how that changed across sessions.

[Try Drishti](https://attentionstabilitytool.vercel.app/) · Google sign-in · Uses your camera

<p>
  <img src="docs/screens/home.png" width="48%" alt="Home screen showing the week's sessions">
  <img src="docs/screens/gaze.png" width="48%" alt="The on-screen flame during a gaze round">
</p>

## The session

You relax eight muscle groups, then take ten paced breaths (four seconds in, eight out). The [session](app/src/lib/sessionScript.ts) includes five minutes of flame gazing. Your streak pauses during the 12-second breaks between rounds.

![The session starts with 30 seconds to settle, 96 seconds of muscle relaxation and two minutes of breathing. Five 60-second gaze rounds with 12-second breaks start at 4:06. The final rest lasts 66 seconds.](docs/charts/session.svg)

## How gaze tracking works

[MediaPipe Face Landmarker](app/src/lib/faceLandmarks.ts) runs in your browser. Setup has two steps. First a mirror view helps you [get into position](app/src/lib/framing.ts). Then the mirror fades, the flame appears, and Drishti takes the median iris position and head angle from three steady seconds as your baseline. Begin stays locked until your whole face is in view, unless the device has no working camera or the tracker can’t load. The two steps never overlap, because people look at themselves when they can see themselves.

Early in each round, Drishti looks for another steady hold and re-centers on it if you have shifted only a little. This is also how it gets a baseline if you skip setup.

[Drishti scores](app/src/lib/gazeRecorder.ts) each second of gazing from every camera frame in it.

| Signal | What counts as steady |
| --- | --- |
| Eyes | Open, compared with how open your own eyes usually are, with no blink that second. |
| Iris position | At least 80% of frames keep the iris center within 8% of an eye width of the baseline, in both directions. |
| Head rotation | In those same frames, turning, nodding and tilting each stay within 8.6° of the baseline. |
| Tracking | Drishti could read your face in at least half of that second's frames. |

Eyelid closures lasting 40–500 milliseconds count as blinks. Up to three seconds at the start of a round are left out while your eyes open and find the flame. If the camera could read less than half of your gazing time, the session is saved without gaze results rather than with a zero.

## Reading the results

A steady second adds one to both the current streak and the total. A missed second resets only the streak.

![Example of a 15-second gaze trace. A blink at second 5 and a head turn at second 13 split the trace into runs of 4, 7 and 2 seconds.](docs/charts/streak.svg)

In this example, the longest streak is **7 seconds** and total steady time is **13 of 15 seconds**. A blink can break a streak while you’re concentrating, and your mind can wander while your eyes stay still. Gaze alone can’t tell you how focused you were.

Video stays on your device. Drishti [saves session records](app/src/lib/storage.ts) locally and syncs them to Supabase. The developer can see those records, including the per-second gaze samples and any notes you add.
