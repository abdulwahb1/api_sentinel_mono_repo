import Link from "next/link";

export function AuthFooter() {
  return (
    <footer className="mt-auto flex w-full flex-col gap-3 px-8 pb-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between lg:px-12">
      <p>Copyright © 2026 API Sentinel Ltd.</p>
      <div className="flex gap-4">
        <Link href="#" className="hover:text-foreground">
          Privacy Policy
        </Link>
        <Link href="#" className="hover:text-foreground">
          Terms of Service
        </Link>
      </div>
    </footer>
  );
}
