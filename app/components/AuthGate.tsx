"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { authStore } from "../lib/auth";

/**
 * Every page except the login page needs a signed-in user. Without one the
 * visitor is sent to the login page (they used to see the portal as COE).
 */
export default function AuthGate() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const check = () => {
      if (pathname && pathname !== "/" && !authStore.hasSession()) router.replace("/");
    };
    check();
    window.addEventListener("exam-cell-auth-update", check);
    return () => window.removeEventListener("exam-cell-auth-update", check);
  }, [pathname, router]);

  return null;
}
