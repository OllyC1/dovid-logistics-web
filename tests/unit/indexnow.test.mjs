import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  filterEligiblePublicUrls,
  getCanonicalPublicUrls,
  getChangedPublicPaths,
  getIndexNowKeyLocation,
  loadIndexNowConfig,
  parseGitNameStatus,
  submitIndexNow,
} from "../../scripts/indexnow/indexnow.mjs";

const config = loadIndexNowConfig();

describe("IndexNow production integration", () => {
  it("uses one persistent valid key and serves the matching root verification file", () => {
    expect(config.key).toMatch(/^[A-Za-z0-9-]{8,128}$/);
    expect(config.origin).toBe("https://dovidlogistics.com");
    expect(config.endpoint).toBe("https://api.indexnow.org/indexnow");
    expect(readFileSync(`public/${config.key}.txt`, "utf8").trim()).toBe(config.key);
    expect(getIndexNowKeyLocation(config)).toBe(`${config.origin}/${config.key}.txt`);
  });

  it("shares the public canonical allowlist with the sitemap", () => {
    const sitemapSource = readFileSync("src/app/sitemap.ts", "utf8");
    expect(sitemapSource).toContain('import indexNowConfig from "@/config/indexnow.json"');
    expect(getCanonicalPublicUrls(config.publicPaths, config)).toHaveLength(config.publicPaths.length);
  });

  it("rejects private, preview, query-string and off-domain URLs", () => {
    expect(filterEligiblePublicUrls([
      "https://dovidlogistics.com/contact",
      "https://dovidlogistics.com/admin",
      "https://dovidlogistics.com/account/orders/private",
      "https://dovidlogistics.com/track/private",
      "https://dovidlogistics.com/contact?token=private",
      "https://preview.example/contact",
    ], config)).toEqual(["https://dovidlogistics.com/contact"]);
  });

  it("maps only changed public content and deduplicates shared changes", () => {
    const changes = parseGitNameStatus("M\tsrc/app/contact/page.tsx\nM\tsrc/app/admin/page.tsx\nM\tsrc/components/layout/footer.tsx");
    expect(getChangedPublicPaths({ changes, currentPaths: config.publicPaths })).toEqual(config.publicPaths);
    expect(getChangedPublicPaths({
      changes: parseGitNameStatus("M\tsrc/app/contact/page.tsx\nM\tsrc/app/admin/page.tsx"),
      currentPaths: config.publicPaths,
    })).toEqual(["/contact"]);
  });

  it("retains removed public paths for deletion notifications", () => {
    expect(getChangedPublicPaths({
      changes: [{ status: "M", path: "src/config/indexnow.json" }],
      currentPaths: ["/", "/contact"],
      previousPaths: ["/", "/retired-page"],
    })).toEqual(["/contact", "/retired-page"]);
  });

  it("submits the official bulk payload, retries a short rate limit and accepts 202", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response("rate limited", { status: 429, headers: { "retry-after": "1" } }))
      .mockResolvedValueOnce(new Response("accepted", { status: 202 }));
    const sleep = vi.fn().mockResolvedValue(undefined);
    const result = await submitIndexNow({
      urls: ["https://dovidlogistics.com/contact", "https://dovidlogistics.com/contact", "https://dovidlogistics.com/admin"],
      config,
      fetchImpl,
      sleep,
    });
    expect(result).toMatchObject({ ok: true, status: 202, attempts: 2, submittedUrls: ["https://dovidlogistics.com/contact"] });
    expect(sleep).toHaveBeenCalledWith(1000);
    const request = fetchImpl.mock.calls[0][1];
    expect(JSON.parse(request.body)).toEqual({
      host: "dovidlogistics.com",
      key: config.key,
      keyLocation: getIndexNowKeyLocation(config),
      urlList: ["https://dovidlogistics.com/contact"],
    });
  });

  it("keeps deployment failures non-fatal and production-only", () => {
    const plugin = readFileSync("netlify/plugins/indexnow/index.js", "utf8");
    expect(plugin).toContain('process.env.CONTEXT !== "production"');
    expect(plugin).toContain("deploymentOrigin !== config.origin");
    expect(plugin).toContain("catch (error)");
    expect(plugin).toContain("failed without affecting the deployment");
  });
});
