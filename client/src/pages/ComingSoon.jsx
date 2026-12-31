import { Link } from 'react-router-dom';

export default function ComingSoon({ section }) {
  const Icon = section.icon;
  return (
    <div className="mx-auto grid min-h-[65dvh] max-w-md place-content-center justify-items-center text-center">
      <span className="grid size-16 place-items-center rounded-full bg-rose-soft"><Icon size={26} strokeWidth={1.7} aria-hidden="true" /></span>
      <h1 className="mt-5 text-2xl font-extrabold tracking-tight">The {section.label} page is coming soon</h1>
      <p className="mt-2 text-balance text-muted">{section.soon}</p>
      <Link to="/" className="mt-6 rounded-full bg-brand px-6 py-2.5 font-bold text-white hover:bg-brand-deep">Back to home</Link>
    </div>
  );
}
