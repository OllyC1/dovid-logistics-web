import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export const indexNowConfigPath = "src/config/indexnow.json";
export const indexNowKeyPattern = /^[A-Za-z0-9-]{8,128}$/;

const sharedPublicContentPaths = [
  "public/brand/",
  "src/app/globals.css",
  "src/app/layout.tsx",
  "src/app/opengraph-image.tsx",
  "src/components/layout/",
  "src/components/marketing/",
  "src/components/seo/",
  "src/config/integrations.ts",
  "src/config/site.ts",
  "src/lib/seo.ts",
];

function normalizeOrigin(value) {
  return new URL(value).origin;
}

export function loadIndexNowConfig(rootDirectory = process.cwd()) {
  const config = JSON.parse(readFileSync(resolve(rootDirectory, indexNowConfigPath), "utf8"));
  if (normalizeOrigin(config.origin) !== config.origin || !config.origin.startsWith("https://")) throw new Error("IndexNow origin must be a canonical HTTPS origin");
  if (config.endpoint !== "https://api.indexnow.org/indexnow") throw new Error("IndexNow endpoint must use the official global API");
  if (!indexNowKeyPattern.test(config.key)) throw new Error("IndexNow key must contain 8-128 allowed characters");
  if (!Array.isArray(config.publicPaths) || config.publicPaths.length === 0) throw new Error("IndexNow publicPaths must not be empty");
  if (new Set(config.publicPaths).size !== config.publicPaths.length) throw new Error("IndexNow publicPaths must be unique");
  for (const publicPath of config.publicPaths) {
    if (typeof publicPath !== "string" || !publicPath.startsWith("/") || publicPath.includes("?") || publicPath.includes("#")) {
      throw new Error(`Invalid IndexNow public path: ${String(publicPath)}`);
    }
  }
  return config;
}

export function getIndexNowKeyLocation(config) {
  return `${config.origin}/${config.key}.txt`;
}

export function getCanonicalPublicUrls(paths, config) {
  const allowedPaths = new Set(config.publicPaths);
  return [...new Set(paths)].flatMap((publicPath) => {
    if (!allowedPaths.has(publicPath)) return [];
    const url = new URL(publicPath, `${config.origin}/`);
    if (url.origin !== config.origin || url.search || url.hash) return [];
    return [url.toString()];
  });
}

export function filterEligiblePublicUrls(urls, config, eligiblePaths = config.publicPaths) {
  const allowedPaths = new Set(eligiblePaths);
  return [...new Set(urls)].flatMap((value) => {
    try {
      const url = new URL(value);
      if (url.origin !== config.origin || url.search || url.hash || !allowedPaths.has(url.pathname)) return [];
      return [url.toString()];
    } catch {
      return [];
    }
  });
}

export function parseGitNameStatus(output) {
  return output.split(/\r?\n/).flatMap((line) => {
    if (!line.trim()) return [];
    const [status, ...paths] = line.split("\t");
    return paths.map((path) => ({ status, path: path.replaceAll("\\", "/") }));
  });
}

function isSharedPublicContent(path) {
  return sharedPublicContentPaths.some((candidate) => candidate.endsWith("/") ? path.startsWith(candidate) : path === candidate);
}

function routeForAppFile(path, eligiblePaths) {
  if (path === "src/app/page.tsx") return "/";
  const candidates = [...eligiblePaths].filter((publicPath) => publicPath !== "/").sort((left, right) => right.length - left.length);
  return candidates.find((publicPath) => path.startsWith(`src/app${publicPath}/`));
}

export function getChangedPublicPaths({ changes, currentPaths, previousPaths = [] }) {
  const eligiblePaths = [...new Set([...currentPaths, ...previousPaths])];
  const changed = new Set();
  if (changes.some(({ path }) => path === indexNowConfigPath)) {
    const current = new Set(currentPaths);
    const previous = new Set(previousPaths);
    eligiblePaths.filter((publicPath) => current.has(publicPath) !== previous.has(publicPath)).forEach((publicPath) => changed.add(publicPath));
  }
  for (const change of changes) {
    if (isSharedPublicContent(change.path)) {
      currentPaths.forEach((publicPath) => changed.add(publicPath));
      continue;
    }
    const route = routeForAppFile(change.path, eligiblePaths);
    if (route) changed.add(route);
  }
  return eligiblePaths.filter((publicPath) => changed.has(publicPath));
}

function retryAfterMilliseconds(response, fallbackMilliseconds) {
  const value = response.headers.get("retry-after");
  if (!value) return fallbackMilliseconds;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : fallbackMilliseconds;
}

export async function verifyIndexNowKey(config, { fetchImpl = fetch, timeoutMilliseconds = 15_000 } = {}) {
  try {
    const response = await fetchImpl(getIndexNowKeyLocation(config), {
      headers: { accept: "text/plain" },
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMilliseconds),
    });
    const content = response.ok ? (await response.text()).trim() : "";
    return { ok: response.ok && content === config.key, status: response.status };
  } catch (error) {
    return { ok: false, status: 0, error: error instanceof Error ? error.message : "Key verification failed" };
  }
}

export async function submitIndexNow({
  urls,
  config,
  eligiblePaths = config.publicPaths,
  fetchImpl = fetch,
  sleep = (milliseconds) => new Promise((resolveSleep) => setTimeout(resolveSleep, milliseconds)),
  maxAttempts = 3,
  maxRetryDelayMilliseconds = 30_000,
  timeoutMilliseconds = 15_000,
}) {
  const eligibleUrls = filterEligiblePublicUrls(urls, config, eligiblePaths).slice(0, 10_000);
  if (eligibleUrls.length === 0) return { ok: true, status: null, attempts: 0, submittedUrls: [] };
  const request = {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: new URL(config.origin).hostname,
      key: config.key,
      keyLocation: getIndexNowKeyLocation(config),
      urlList: eligibleUrls,
    }),
  };
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await fetchImpl(config.endpoint, { ...request, signal: AbortSignal.timeout(timeoutMilliseconds) });
      const responseBody = (await response.text()).slice(0, 500);
      if (response.status === 200 || response.status === 202) {
        return { ok: true, status: response.status, attempts: attempt, submittedUrls: eligibleUrls, responseBody };
      }
      const retryable = response.status === 429 || response.status >= 500;
      const fallback = Math.min(1000 * (2 ** (attempt - 1)), 5000);
      const retryDelay = response.status === 429 ? retryAfterMilliseconds(response, fallback) : fallback;
      if (!retryable || attempt === maxAttempts || retryDelay > maxRetryDelayMilliseconds) {
        return { ok: false, status: response.status, attempts: attempt, submittedUrls: eligibleUrls, responseBody, retryAfterMilliseconds: retryDelay };
      }
      await sleep(retryDelay);
    } catch (error) {
      lastError = error instanceof Error ? error.message : "IndexNow request failed";
      if (attempt < maxAttempts) await sleep(Math.min(1000 * (2 ** (attempt - 1)), 5000));
    }
  }
  return { ok: false, status: 0, attempts: maxAttempts, submittedUrls: eligibleUrls, error: lastError };
}
