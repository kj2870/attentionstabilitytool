# Development

## Run locally

Use Node.js 22.12+ and a fresh Supabase project.

1. Run [the schema](../scripts/supabase-schema-v4.sql) in the Supabase SQL editor. **It drops and recreates the sessions and profiles tables.**
2. Enable Google sign-in in Supabase and allow redirects to `http://localhost:5173/`.
3. Copy [`config/.env.example`](../config/.env.example) to `.env.local` in the project root and fill in your Supabase URL and anon key.

```sh
npm ci
npm run dev
```

Run `npm test` for session timing and streak tests, `npm run lint` for linting and `npm run build` for a production build.

## License

All rights reserved for the application code. Mukta uses the [SIL Open Font License](../app/src/assets/fonts/Mukta-OFL.txt). Samarkan is shareware from Titivillus Foundry. The $7.50 registration for continued use is unpaid.
