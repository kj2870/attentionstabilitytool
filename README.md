# Drishti

Drishti is a browser app for practicing sustained attention. You start with muscle relaxation and paced breathing, then look at a flame on the screen for five one-minute rounds. The [full session](src/lib/sessionScript.ts) takes 11 minutes.

[Try Drishti](https://attentionstabilitytool.vercel.app/) with a Google account. The webcam is optional.

<p>
  <img src="docs/screens/home.png" width="48%" alt="Home screen showing the week's sessions">
  <img src="docs/screens/gaze.png" width="48%" alt="The on-screen flame during a gaze round">
</p>

## What it measures

With the camera on, Drishti estimates how long you held your gaze steady. You can compare your longest stretch and total steady time across sessions.

A blink breaks a streak even if you're concentrating. You can also keep your eyes still while your mind wanders. Gaze alone can't tell us how focused you were.

[MediaPipe](src/lib/faceLandmarks.ts) processes video in your browser. Once a second during each round, the [tracking code](src/pages/SessionPage.tsx) uses detected blinks and changes in eye and head position to estimate steadiness.

Video stays on your device. [Session records](src/lib/storage.ts), including gaze measurements and any notes you add, sync to Supabase and are visible to the developer.

## Run locally

Use Node.js 22.12+ and a fresh Supabase project.

1. Run [the schema](supabase-schema-v4.sql) in the Supabase SQL editor. **It drops and recreates the sessions and profiles tables.**
2. Enable Google sign-in in Supabase and allow redirects to `http://localhost:5173/`.
3. Copy [`.env.example`](.env.example) to `.env.local` and fill in your Supabase URL and anon key.

```sh
npm ci
npm run dev
```

Run `npm test` for session timing and streak tests, `npm run lint` for linting and `npm run build` for a production build.

## License

All rights reserved for the application code. Mukta uses the [SIL Open Font License](src/assets/fonts/Mukta-OFL.txt). Samarkan is shareware from Titivillus Foundry. The $7.50 registration for continued use is unpaid.
