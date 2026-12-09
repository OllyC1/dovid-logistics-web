import type { Metadata } from "next";
import Image from "next/image";
export const metadata: Metadata = { robots: { index: false, follow: false } };
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <section data-auth-shell className="container grid min-h-[70vh] place-items-center py-10 sm:py-16">
    <div data-auth-card className="w-full max-w-md rounded-[2rem] border border-navy/10 bg-white p-6 shadow-xl sm:p-7 md:p-9">
      <div className="mb-7 flex justify-center">
        <Image src="/brand/dovid-primary.svg" alt="Dovid Logistics" width={195} height={60} className="h-auto w-[165px]" priority />
      </div>
      {children}
    </div>
  </section>;
}
