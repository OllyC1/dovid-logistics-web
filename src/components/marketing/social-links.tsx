import { Facebook, Instagram } from "lucide-react";
import { getOfficialSocialProfiles, type SocialPlatform } from "@/config/site";

function PlatformIcon({ platform }: { platform: SocialPlatform }) {
  if (platform === "instagram") return <Instagram aria-hidden="true" className="size-5" strokeWidth={2.2} />;
  if (platform === "facebook") return <Facebook aria-hidden="true" className="size-5" strokeWidth={2.2} />;
  if (platform === "tiktok") return <svg aria-hidden="true" className="size-5" viewBox="0 0 24 24" fill="currentColor"><path d="M15.25 3c.35 2.04 1.56 3.62 3.75 4.12v3.12a8.7 8.7 0 0 1-3.7-1.08v6.02a6.18 6.18 0 1 1-5.34-6.12v3.2a3.04 3.04 0 1 0 2.14 2.92V3h3.15Z" /></svg>;
  return <svg aria-hidden="true" className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round"><path d="m5 4 14 16M19 4 5 20" /></svg>;
}

export function SocialLinks({ theme = "light", showLabels = false }: { theme?: "light" | "dark"; showLabels?: boolean }) {
  const profiles = getOfficialSocialProfiles();
  const colorClass = theme === "dark"
    ? "border-white/20 text-white/80 hover:border-orange-light hover:text-orange-light focus-visible:outline-orange-light"
    : "border-navy/15 bg-white text-navy hover:border-orange hover:text-orange focus-visible:outline-orange";

  if (!profiles.length) return null;

  return <ul className="flex flex-wrap gap-2" aria-label="Official social media profiles">
    {profiles.map((profile) => <li key={profile.platform}>
      <a
        className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full border px-3 text-sm font-extrabold transition focus-visible:outline-2 focus-visible:outline-offset-2 ${showLabels ? "min-w-11" : "w-11 px-0"} ${colorClass}`}
        href={profile.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Follow Dovid Logistics on ${profile.label} (opens in a new tab)`}
        title={showLabels ? undefined : profile.label}
      >
        <PlatformIcon platform={profile.platform} />
        {showLabels ? <span>{profile.label}</span> : null}
      </a>
    </li>)}
  </ul>;
}
