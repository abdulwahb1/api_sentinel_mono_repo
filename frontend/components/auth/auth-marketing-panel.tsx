type Variant = "login" | "signup";

const copy = {
  login: {
    title: "Effortlessly manage your team and operations.",
    description:
      "Log in to access your API testing dashboard and manage your security protocols seamlessly.",
  },
  signup: {
    title: "Effortlessly test your APIs in minutes.",
    description:
      "Sign up to access your QA dashboard and start monitoring your production services in real-time.",
  },
} as const;

export function AuthMarketingPanel({ variant }: { variant: Variant }) {
  const { title, description } = copy[variant];

  return (
    <aside className="relative flex min-h-full flex-1 flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-b from-[#1a4fd6] to-[#2563eb] p-10 text-white">
      <div>
        <h2 className="max-w-md text-3xl leading-tight font-bold tracking-tight xl:text-4xl">
          {title}
        </h2>
        <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/85">
          {description}
        </p>
      </div>

      <div className="mt-10 flex flex-1 items-end justify-center pb-4">
        {variant === "login" ? <LoginIllustration /> : <SignupIllustration />}
      </div>
    </aside>
  );
}

function LoginIllustration() {
  return (
    <div className="relative w-full max-w-md">
      <div className="rounded-2xl border border-white/20 bg-white/10 p-4 shadow-2xl backdrop-blur-sm">
        <div className="mb-4 flex gap-1.5">
          <span className="size-2.5 rounded-full bg-red-400" />
          <span className="size-2.5 rounded-full bg-yellow-400" />
          <span className="size-2.5 rounded-full bg-green-400" />
        </div>
        <div className="h-32 rounded-xl bg-white/20" />
      </div>

      <div className="absolute -right-2 bottom-8 left-8 rounded-xl bg-white p-5 shadow-xl">
        <p className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
          Active Tests
        </p>
        <p className="mt-1 text-2xl font-bold text-foreground">6,248 Units</p>
        <svg
          viewBox="0 0 200 48"
          className="mt-3 h-10 w-full text-primary/30"
          aria-hidden
        >
          <path
            d="M0 40 Q40 10 80 28 T160 18 T200 8"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
          />
          <path
            d="M0 40 Q40 10 80 28 T160 18 T200 8 V48 H0 Z"
            fill="currentColor"
            opacity="0.35"
          />
        </svg>
      </div>
    </div>
  );
}

function SignupIllustration() {
  const bars = [40, 65, 50, 85, 55, 70, 45];

  return (
    <div className="w-full max-w-md rotate-2">
      <div className="rounded-2xl border border-white/20 bg-white p-5 shadow-2xl">
        <div className="mb-4 flex gap-1.5">
          <span className="size-2.5 rounded-full bg-red-400" />
          <span className="size-2.5 rounded-full bg-yellow-400" />
          <span className="size-2.5 rounded-full bg-green-400" />
        </div>
        <div className="mb-4 grid grid-cols-3 gap-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-10 rounded-lg bg-blue-50"
            />
          ))}
        </div>
        <div className="flex h-36 items-end gap-2 rounded-xl bg-blue-50/80 p-3">
          {bars.map((h, i) => (
            <span
              key={i}
              className="flex-1 rounded-md bg-blue-200"
              style={{
                height: `${h}%`,
                backgroundColor: i === 3 ? "#103fd3" : undefined,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
