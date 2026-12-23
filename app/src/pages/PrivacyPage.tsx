import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { signOut } from "../lib/auth";

export default function PrivacyPage() {
  const navigate = useNavigate();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await signOut();
      navigate("/onboarding", { replace: true });
    } catch {
      setIsSigningOut(false);
    }
  };

  return (
    <article className="reading-page" aria-labelledby="privacy-title">
      <h1 id="privacy-title">Privacy</h1>
      <p>
        The camera is optional. If you use it, Drishti measures your gaze in
        your browser. Video stays on your device.
      </p>
      <p>
        Google handles sign-in. Drishti saves your practice history in this
        browser and syncs it to your account through Supabase. It includes
        session duration, gaze and blink measurements, and any feeling or note
        you add. The developer can read these records to improve the app.
        Drishti does not sell them.
      </p>
      <p>
        When analytics are enabled, PostHog receives events linked to your
        account ID, including when you start or finish a session, camera use,
        and your longest steady gaze. It receives no video or note text.
        When error reporting is enabled, Sentry receives technical diagnostics.
      </p>
      <div className="privacy-account">
        <p>Signing out keeps your saved history. A copy stays in this browser.</p>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          disabled={isSigningOut}
          className="button-outline"
        >
          {isSigningOut ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </article>
  );
}
