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

All rights reserved for the application code. Mukta uses the [SIL Open Font License](../app/src/assets/fonts/Mukta-OFL.txt).

## Public deployment

Verify the live Supabase project has row-level security enabled and account-scoped policies for sessions and profiles. Use only the public Supabase key in frontend environment variables. Keep the Google OAuth redirect allowlist restricted to your actual deployment and local development. [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)

Before promoting the site publicly, publish the operator's identity and monitored privacy contact. Confirm where the data is stored, which providers receive it, how long records and backups are held, and how users can request access, correction, export, or deletion. Set up a process to fulfill those requests. Document permission for redistributed audio, images, and modern quotations. [ICO privacy notice checklist](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-be-informed/) · [EU GDPR scope](https://commission.europa.eu/law/law-topic/data-protection/information-business-and-organisations/application-gdpr_en) · [Saudi PDPL](https://misa.gov.sa/app/uploads/2025/08/PersonalDataProtectionLaw.pdf) · [FTC health app guidance](https://www.ftc.gov/business-guidance/resources/mobile-health-apps-interactive-tool)
