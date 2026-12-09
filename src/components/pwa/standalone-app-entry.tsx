"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

type NavigatorWithStandalone = Navigator & { standalone?: boolean };

export function StandaloneAppEntry() {
  const router = useRouter();

  useEffect(() => {
    const installed = window.matchMedia("(display-mode: standalone)").matches
      || (window.navigator as NavigatorWithStandalone).standalone === true;
    if (installed) router.replace("/login");
  }, [router]);

  return null;
}
