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
      <h1 id="privacy-title">Privacy</h1>
      <p>
        The camera is optional. If you use it, Drishti measures your gaze in
        your browser. Video stays on your device.
      </p>
      <p>
        Google provides sign-in. Supabase stores the account information
        Google shares at sign-in, including your email and basic profile.
        Drishti uses your account ID to keep your practice separate from other
        accounts and sync your history across devices.
      </p>
      <p>
        Your history includes session duration, any gaze and blink measurements,
        and any notes you choose to save. The developer can read saved records.
        Camera test results stay in the tab. Drishti does not sell your data or
        send usage analytics or crash reports.
      </p>
      <p>
        This browser keeps a local copy of your practice and retries pending
        uploads when you reconnect. Clearing browser data can erase unsynced
        sessions. It does not delete sessions already saved to your account.
      </p>
      <p>
        Vercel hosts the site. Fonts load from Google. Turning on the camera
        downloads the face-tracking model from Google and jsDelivr.
      </p>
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
