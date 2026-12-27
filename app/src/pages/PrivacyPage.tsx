import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { signOut } from "../lib/auth";
import { getActiveProfile } from "../lib/storage";

export default function PrivacyPage() {
  const navigate = useNavigate();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const signedIn = !!getActiveProfile();

  const handleSignOut = async () => {
    setSignOutError(false);
    setIsSigningOut(true);
    try {
      await signOut();
      navigate("/onboarding", { replace: true });
    } catch {
      setSignOutError(true);
      setIsSigningOut(false);
    }
  };

  return (
    <article className="reading-page" aria-labelledby="privacy-title">
      <h1 id="privacy-title">Privacy and terms</h1>

      <section className="privacy-section">
        <h2>Privacy</h2>
        <p>
          Drishti saves your Google name, email and photo, when you sat and for
          how long, and any notes you write. The developer can read these.
          Your data is never sold.
        </p>
        <p>
          The camera is optional. Video never leaves your device. Only your gaze
          and blink numbers are saved.
        </p>
        <p>
          Your data is stored with Supabase, and a copy stays in your browser.
          Vercel, Google and jsDelivr deliver parts of the app.
        </p>
        <p>
          To get, correct or delete your data, email{" "}
          <a href="mailto:drishti.email.support@gmail.com">drishti.email.support@gmail.com</a>{" "}
          from the address you sign in with.
        </p>
      </section>

      <section className="privacy-section">
        <h2>Terms</h2>
        <p>
          Drishti is a meditation practice, not medical care. The gaze and blink
          numbers are estimates, not health measurements.
        </p>
        <p>
          Stop if your eyes hurt or you feel unwell. Check with a doctor first
          if you have an eye condition, epilepsy, recent eye surgery or a
          serious mental health condition.
        </p>
        <p>
          Don’t use it while driving. Never leave a real flame unattended.
        </p>
        <p>You must be 18 or older, or have a parent’s permission.</p>
        <p>
          Drishti is free and comes with no guarantees. You use it at your own
          risk. As far as the law allows, its operator, Kshitij Jain, is not
          liable for any injury or loss from using it.
        </p>
        <p>By using Drishti, you agree to these terms. Updated December 27, 2026.</p>
      </section>

      {signedIn && (
        <div className="privacy-account">
          <button type="button" onClick={() => void handleSignOut()} disabled={isSigningOut} className="button-outline">
            {isSigningOut ? "Signing out…" : "Sign out"}
          </button>
          {signOutError && <p role="status">Couldn’t sign out. Please try again.</p>}
        </div>
      )}
    </article>
  );
}
