import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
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
      <h1 id="privacy-title">Privacy</h1>
      <p>Drishti is operated by Kshitij Jain. See also the <Link to="/terms">Terms</Link>.</p>

      <section className="privacy-section">
        <h2>Account and practice history</h2>
        <p>
          Google provides sign-in. Supabase stores the account information Google
          shares at sign-in, including your email and basic profile. Drishti uses
          your account ID to keep your practice separate from other accounts and
          sync your history across devices.
        </p>
        <p>
          Your history includes when you sat, for how long, any gaze and blink
          measurements, and any notes you save. The operator can access saved
          records to maintain the app and respond to requests.
        </p>
      </section>

      <section className="privacy-section">
        <h2>Camera</h2>
        <p>
          The camera is optional. If you turn it on, Drishti checks that you are
          in view before the sit and measures your gaze during it. Both happen
          in the browser, and video stays on your device. Measurements from a regular sit can be
          saved to your account.
        </p>
      </section>

      <section className="privacy-section">
        <h2>Where your data is stored</h2>
        <p>
          Vercel hosts the site, and Supabase stores your account and synced
          history. Google serves the site’s fonts. If you enable the camera,
          Google and jsDelivr serve the tracking files. Drishti does not sell
          your data or send usage analytics or crash reports.
        </p>
        <p>
          Your browser keeps a copy of your history and retries pending uploads
          when you reconnect. Clearing Drishti’s site data may erase unsynced
          sessions. Synced records stay in your account until they are deleted.
        </p>
      </section>

      <section className="privacy-section">
        <h2>Request a copy, correction, or deletion</h2>
        <p>
          Email <a href="mailto:drishti.email.support@gmail.com">drishti.email.support@gmail.com</a>
          {" "}from the address you use to sign in. Say whether you want a copy
          of your data, a correction, or deletion of your account and practice
          history. We may ask you to confirm your identity before acting.
        </p>
        <p>
          If you delete your account, clear Drishti’s site data on any devices
          you used to remove the copies stored in those browsers.
        </p>
      </section>

      {signedIn && (
        <div className="privacy-account">
          <p>Signing out keeps your saved history. A copy stays in this browser.</p>
          <button type="button" onClick={() => void handleSignOut()} disabled={isSigningOut} className="button-outline">
            {isSigningOut ? "Signing out…" : "Sign out"}
          </button>
          {signOutError && <p role="status">Couldn’t sign out. Please try again.</p>}
        </div>
      )}
    </article>
  );
}
