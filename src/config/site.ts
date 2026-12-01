export type SocialPlatform = "instagram" | "tiktok" | "x" | "facebook";

type SocialProfile = {
  platform: SocialPlatform;
  label: string;
  url: string | null;
};

export const siteConfig = {
  name: "Dovid Logistics",
  registeredBusinessName: "Dovid Lastmile Enterprises",
  tagline: "Delivering Trust. Moving Forward.",
  description: "Technology-enabled parcel, motorcycle dispatch, last-mile and business delivery services in Ibadan.",
  url: "https://dovidlogistics.com",
  market: "Ibadan, Oyo State, Nigeria",
  support: {
    email: "hello@dovidlogistics.com",
    phone: "+2347072232323",
    phoneDisplay: "07072232323",
    whatsapp: "2347072232323"
  },
  address: {
    street: "City Plaza, Opposite Feedwell Supermarket, Adetokun, Ologuneru",
    locality: "Ibadan",
    region: "Oyo State",
    country: "Nigeria",
    countryCode: "NG",
    full: "City Plaza, Opposite Feedwell Supermarket, Adetokun, Ologuneru, Ibadan, Oyo State, Nigeria."
  },
  googleMapsUrl: "https://maps.app.goo.gl/FGtw15Hmhii2nMf58?g_st=ic",
  socialProfiles: [
    { platform: "instagram", label: "Instagram", url: "https://www.instagram.com/dovid_logistics_/" },
    { platform: "tiktok", label: "TikTok", url: "https://www.tiktok.com/@dovid.logistics" },
    { platform: "x", label: "X", url: "https://x.com/dovidlogistics" },
    { platform: "facebook", label: "Facebook", url: null }
  ] satisfies readonly SocialProfile[],
  navigation: [
    { href: "/services", label: "Services" },
    { href: "/how-it-works", label: "How it works" },
    { href: "/pricing", label: "Pricing" },
    { href: "/track", label: "Track delivery" },
    { href: "/business", label: "For business" },
    { href: "/about", label: "About" }
  ]
} as const;

export function getOfficialSocialProfiles() {
  return siteConfig.socialProfiles.flatMap((profile) => profile.url ? [{ ...profile, url: profile.url }] : []);
}

export function getOfficialSocialProfileUrls() {
  return getOfficialSocialProfiles().map(({ url }) => url);
}
