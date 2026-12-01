import { execFileSync } from "node:child_process";
import {
  getCanonicalPublicUrls,
  getChangedPublicPaths,
  indexNowConfigPath,
  loadIndexNowConfig,
  parseGitNameStatus,
  submitIndexNow,
  verifyIndexNowKey,
} from "../../../scripts/indexnow/indexnow.mjs";

function git(...arguments_) {
  return execFileSync("git", arguments_, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function deploymentChanges(baseCommit, headCommit) {
  try {
    return parseGitNameStatus(git("diff", "--name-status", "--find-renames", baseCommit, headCommit));
  } catch {
    return parseGitNameStatus(git("show", "--name-status", "--format=", headCommit));
  }
}

function previousPublicPaths(baseCommit) {
  try {
    const previousConfig = JSON.parse(git("show", `${baseCommit}:${indexNowConfigPath}`));
    return Array.isArray(previousConfig.publicPaths) ? previousConfig.publicPaths : [];
  } catch {
    return [];
  }
}

export async function onSuccess({ constants }) {
  try {
    const config = loadIndexNowConfig();
    const deploymentOrigin = process.env.URL ? new URL(process.env.URL).origin : null;
    if (constants.IS_LOCAL || process.env.CONTEXT !== "production" || deploymentOrigin !== config.origin) {
      console.log("IndexNow skipped: this is not the canonical production deployment.");
      return;
    }
    const headCommit = process.env.COMMIT_REF;
    const baseCommit = process.env.CACHED_COMMIT_REF;
    if (!headCommit || !baseCommit || headCommit === baseCommit) {
      console.log("IndexNow skipped: no production content change range is available.");
      return;
    }
    const changes = deploymentChanges(baseCommit, headCommit);
    const previousPaths = previousPublicPaths(baseCommit);
    const firstInstallation = previousPaths.length === 0 && changes.some(({ status, path }) => status === "A" && path === indexNowConfigPath);
    if (firstInstallation) {
      console.log("IndexNow initial deployment complete; verify the key file before the one-time initial submission.");
      return;
    }
    const changedPaths = getChangedPublicPaths({ changes, currentPaths: config.publicPaths, previousPaths });
    const urls = getCanonicalPublicUrls(changedPaths, { ...config, publicPaths: [...new Set([...config.publicPaths, ...previousPaths])] });
    if (urls.length === 0) {
      console.log("IndexNow skipped: no eligible public canonical URLs changed.");
      return;
    }
    const verification = await verifyIndexNowKey(config);
    if (!verification.ok) {
      console.warn("IndexNow skipped: key verification failed.", verification);
      return;
    }
    const result = await submitIndexNow({ urls, config, eligiblePaths: [...new Set([...config.publicPaths, ...previousPaths])] });
    if (result.ok) console.log(`IndexNow accepted ${result.submittedUrls.length} URL(s) with HTTP ${result.status}.`);
    else console.warn("IndexNow submission failed without affecting the deployment.", result);
  } catch (error) {
    console.warn("IndexNow integration failed without affecting the deployment.", error instanceof Error ? error.message : error);
  }
}
