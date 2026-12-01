import { getCanonicalPublicUrls, loadIndexNowConfig, submitIndexNow, verifyIndexNowKey } from "./indexnow.mjs";

const arguments_ = new Set(process.argv.slice(2));
if (!arguments_.has("--confirm-production")) {
  console.error("Refusing to notify production without --confirm-production.");
  process.exitCode = 2;
} else {
  const config = loadIndexNowConfig();
  const requestedPaths = arguments_.has("--all")
    ? config.publicPaths
    : [...arguments_].filter((value) => value.startsWith("/"));
  const urls = getCanonicalPublicUrls(requestedPaths, config);
  const verification = await verifyIndexNowKey(config);
  if (!verification.ok) {
    console.error(JSON.stringify({ stage: "key-verification", ...verification }));
    process.exitCode = 1;
  } else {
    const result = await submitIndexNow({ urls, config });
    console.log(JSON.stringify({ stage: "submission", ...result }));
    if (!result.ok) process.exitCode = 1;
  }
}
