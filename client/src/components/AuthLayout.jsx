import Logo from './Logo.jsx';

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <main className="bg-wash grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center"><Logo /></div>
        <div className="rounded-3xl border border-line bg-white px-6 py-8 sm:px-9">
          <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
          <p className="mt-1 mb-6 text-muted">{subtitle}</p>
          {children}
        </div>
      </div>
    </main>
  );
}
