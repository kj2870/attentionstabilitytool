import { Link } from "react-router-dom";

export default function TermsPage() {
  return (
    <article className="reading-page" aria-labelledby="terms-title">
      <h1 id="terms-title">Terms</h1>
      <p>
        Drishti is a free meditation app operated by Kshitij Jain. By signing in
        or using it, you agree to these terms. Last updated December 27, 2026.
      </p>

      <section className="privacy-section">
        <h2>Not medical care</h2>
        <p>
          Drishti is a meditation practice. It does not diagnose, treat or
          prevent any condition, and it does not replace advice from a doctor.
          The gaze and blink numbers are rough estimates of your practice. They
          are not health measurements.
        </p>
      </section>

      <section className="privacy-section">
        <h2>Your safety</h2>
        <p>
          Stop if your eyes hurt, your vision changes, or you feel dizzy,
          distressed or unwell. Get medical help if it doesn’t pass.
        </p>
        <p>
          Check with a doctor first if you have an eye condition, epilepsy or a
          history of seizures, recent eye surgery or a serious mental health
          condition.
        </p>
        <p>
          Sit somewhere safe. Never use Drishti while driving or doing anything
          else that needs your attention. If you practise with a real flame,
          keep it away from anything that can burn and never leave it
          unattended.
        </p>
      </section>

      <section className="privacy-section">
        <h2>Age</h2>
        <p>
          You must be 18 or older, or have permission from a parent or guardian
          who agrees to these terms.
        </p>
      </section>

      <section className="privacy-section">
        <h2>No guarantees</h2>
        <p>
          Drishti is provided as it is. It may have mistakes, stop working or
          lose saved history, and we don’t promise any particular result from
          the practice.
        </p>
        <p>
          You choose whether and how to practise. As far as the law allows,
          Kshitij Jain is not liable for injury, loss or damage that comes from
          using Drishti. Nothing here removes rights or responsibilities that
          the law does not allow to be limited.
        </p>
      </section>

      <section className="privacy-section">
        <h2>Changes and contact</h2>
        <p>
          We may update these terms, and the date above will change when we do.
          Our <Link to="/privacy">Privacy page</Link> explains what data Drishti
          keeps. Questions? Email{" "}
          <a href="mailto:drishti.email.support@gmail.com">drishti.email.support@gmail.com</a>.
        </p>
      </section>
    </article>
  );
}
