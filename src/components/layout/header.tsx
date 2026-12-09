"use client";

import { LoaderCircle, Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { isWorkspacePath } from "@/lib/auth/role-resolution";
import { cn } from "@/lib/utils";

const logoDimensions = { width: 195, height: 60 } as const;

export function Header() {
  const pathname = usePathname();
  const mobileMenu = useRef<HTMLDetailsElement>(null);
  const [loginPending, setLoginPending] = useState(false);

  function closeMobileMenu() {
    mobileMenu.current?.removeAttribute("open");
    setLoginPending(false);
  }

  function beginLoginNavigation() {
    setLoginPending(true);
    mobileMenu.current?.removeAttribute("open");
  }

  useEffect(() => {
    mobileMenu.current?.removeAttribute("open");
    const timer = window.setTimeout(() => setLoginPending(false), 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || !mobileMenu.current?.hasAttribute("open")) return;
      mobileMenu.current.removeAttribute("open");
      mobileMenu.current.querySelector("summary")?.focus();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  if (isWorkspacePath(pathname)) return null;

  return <>
    <header data-public-site-chrome className="sticky top-0 z-50 border-b border-navy/8 bg-white/92 backdrop-blur-xl">
      <div className="container flex h-20 items-center justify-between gap-6">
        <Link href="/" aria-label="Dovid Logistics home">
          <Image className="h-auto w-[150px] sm:w-[180px]" src="/brand/dovid-primary.svg" alt="Dovid Logistics" {...logoDimensions} priority />
        </Link>
        <nav className="hidden items-center gap-6 lg:flex" aria-label="Main navigation">
          {siteConfig.navigation.map((item) => <Link key={item.href} href={item.href} className={cn("text-sm font-semibold text-slate transition hover:text-orange", pathname === item.href && "text-orange")}>{item.label}</Link>)}
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          <Button href="/login" variant="ghost">Log in</Button>
          <Button href="/book">Book delivery</Button>
        </div>
        <details ref={mobileMenu} id="mobile-site-navigation" className="group lg:hidden">
          <summary
            className="relative z-[120] grid size-12 shrink-0 cursor-pointer touch-manipulation list-none place-items-center rounded-full border border-navy/10 bg-white text-navy transition marker:content-none active:scale-95 group-open:fixed group-open:right-5 group-open:top-4"
            aria-label="Site navigation"
            aria-controls="mobile-site-menu"
          >
            <Menu className="group-open:hidden" aria-hidden="true" />
            <X className="hidden group-open:block" aria-hidden="true" />
          </summary>
          <div id="mobile-site-menu" className="fixed inset-0 z-[100] hidden h-dvh w-screen bg-white group-open:block" role="dialog" aria-label="Site menu">
            <div className="flex h-full min-w-0 flex-col overflow-hidden bg-white">
              <div className="flex min-h-20 items-center border-b border-navy/8 px-5 py-3 pr-20">
                <Image className="h-auto w-[150px]" src="/brand/dovid-primary.svg" alt="Dovid Logistics" {...logoDimensions} />
              </div>
              <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-5">
                <p className="px-4 text-xs font-extrabold uppercase tracking-[0.18em] text-orange">Menu</p>
                <nav className="mt-3 grid gap-1" aria-label="Mobile navigation">
                  <Link onClick={closeMobileMenu} className={cn("min-h-12 touch-manipulation rounded-2xl px-4 py-3 font-bold text-navy transition active:bg-cloud", pathname === "/" ? "bg-cloud text-orange" : "hover:bg-cloud")} aria-current={pathname === "/" ? "page" : undefined} href="/">Home</Link>
                  {siteConfig.navigation.map((item) => <Link onClick={closeMobileMenu} className={cn("min-h-12 touch-manipulation rounded-2xl px-4 py-3 font-bold text-navy transition active:bg-cloud", pathname === item.href ? "bg-cloud text-orange" : "hover:bg-cloud")} aria-current={pathname === item.href ? "page" : undefined} key={item.href} href={item.href}>{item.label}</Link>)}
                  <Link onClick={closeMobileMenu} className={cn("min-h-12 touch-manipulation rounded-2xl px-4 py-3 font-bold text-navy transition active:bg-cloud", pathname === "/contact" ? "bg-cloud text-orange" : "hover:bg-cloud")} aria-current={pathname === "/contact" ? "page" : undefined} href="/contact">Help & contact</Link>
                </nav>
                <div className="mt-auto grid gap-3 pt-6">
                  <Button
                    className="gap-2"
                    href="/login"
                    variant="outline"
                    aria-busy={loginPending}
                    onPointerDown={() => setLoginPending(true)}
                    onPointerCancel={() => setLoginPending(false)}
                    onClick={beginLoginNavigation}
                  >
                    {loginPending ? <><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />Opening login…</> : "Log in"}
                  </Button>
                  <Button href="/book" onClick={closeMobileMenu}>Book delivery</Button>
                </div>
              </div>
            </div>
          </div>
        </details>
      </div>
    </header>
  </>;
}
