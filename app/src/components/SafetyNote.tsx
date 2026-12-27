/** Shown on the instructions page and before every sit. */
export default function SafetyNote({ className }: { className?: string }) {
  return (
    <p className={className}>
      Stop if your eyes hurt or you feel unwell. If you have an eye condition or
      epilepsy, check with a doctor first.
    </p>
  );
}
