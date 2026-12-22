import Link from "next/link";

import { AuthFrame } from "@/components/auth/auth-frame";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <AuthFrame>
      <h1 className="page-title">This page doesn&apos;t exist</h1>
      <p className="mt-2 text-muted-foreground">
        The link may be old, or the item may have been deleted.
      </p>
      <Link className={buttonVariants({ className: "mt-6" })} href="/dashboard">
        Go to the dashboard
      </Link>
    </AuthFrame>
  );
}
