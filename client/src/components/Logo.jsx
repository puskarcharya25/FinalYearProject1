export default function Logo({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 text-2xl font-extrabold tracking-tight ${className}`}>
      <img src="/favicon.svg" alt="" className="size-9" />
      Optimus
    </span>
  );
}
