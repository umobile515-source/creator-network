import Link from "next/link";
import { Suspense } from "react";
import Logo from "@/components/Logo";
import Flash from "@/components/Flash";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="authwrap">
      <div className="authbox" id="authbox">
        <Link className="brand" href="/">
          <Logo /> Creator Network
        </Link>
        <Suspense>
          <Flash />
        </Suspense>
        {children}
      </div>
    </div>
  );
}
