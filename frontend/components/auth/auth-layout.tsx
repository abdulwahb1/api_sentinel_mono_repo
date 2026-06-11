import { AuthFooter } from "@/components/auth/auth-footer";
import { AuthLogo } from "@/components/auth/auth-logo";
import { AuthMarketingPanel } from "@/components/auth/auth-marketing-panel";

type AuthLayoutProps = {
  variant: "login" | "signup";
  children: React.ReactNode;
  showLogo?: boolean;
};

export function AuthLayout({
  variant,
  children,
  showLogo = false,
}: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen bg-white">
      <div className="flex w-full flex-col lg:w-1/2">
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 sm:px-10 lg:px-16">
          <div className="w-full max-w-md">
            {showLogo ? (
              <div className="mb-8 flex justify-center">
                <AuthLogo />
              </div>
            ) : null}
            {children}
          </div>
        </div>
        <AuthFooter />
      </div>

      <div className="hidden w-1/2 p-6 lg:block">
        <AuthMarketingPanel variant={variant} />
      </div>
    </div>
  );
}
