export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-100">
      <div className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col border-x border-slate-200 bg-white">
        {children}
      </div>
    </div>
  );
}
