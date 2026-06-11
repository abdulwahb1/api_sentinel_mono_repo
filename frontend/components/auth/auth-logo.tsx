import Link from "next/link";

export function AuthLogo() {
  return (
    <Link href="/" className="text-2xl font-bold tracking-tight">
      <span className="text-primary/80">API</span>
      <span className="text-primary">Sentinel</span>
    </Link>
  );
}
