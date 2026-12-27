import { Link } from "react-router-dom";

/** Shown under every sign-in button. */
export default function TermsNote() {
  return (
    <p className="terms-note">
      By continuing, you agree to the <Link to="/terms">Terms</Link> and{" "}
      <Link to="/privacy">Privacy</Link>.
    </p>
  );
}
