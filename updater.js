"strict";

/*
 * Aliya Official V4 update checker.
 *
 * Intentionally READ-ONLY. The old updater pulled files from another repo and
 * overwrote local config/source files. This version only reports what is
 * available upstream. Raw GitHub + the commits Atom feed are used because the
 * GitHub REST API is frequently rate-limited (403) on shared IPs.
 */

const axios = require("axios");
const path = require("path");
const { execFileSync } = require("child_process");

const REPO = "mrking-svg/Aliya-Official-v4";
const BRANCH = "main";
const RAW_URL = `https://raw.githubusercontent.com/${REPO}/${BRANCH}`;
const COMMITS_URL = `https://github.com/${REPO}/commits/${BRANCH}.atom`;
const REQUEST_CONFIG = {
	timeout: 12000,
	headers: { "User-Agent": "Aliya-Official-v4-update-check" }
};

function getLocalVersion() {
	try {
		return require("./package.json").version || "unknown";
	}
	catch (e) {
		return "unknown";
	}
}

function getLocalCommit() {
	try {
		return execFileSync("git", ["rev-parse", "--short", "HEAD"], {
			cwd: path.resolve(__dirname, ".."),
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"]
		}).trim();
	}
	catch (e) {
		return null;
	}
}

function firstLine(message) {
	return String(message || "").split(/\r?\n|\r/)[0] || "";
}

function decodeEntities(value) {
	return String(value || "")
		.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, "\"")
		.replace(/&#0?39;|&apos;/g, "'")
		.replace(/&amp;/g, "&")
		.trim();
}

function parseAtom(xml) {
	const entry = String(xml || "").match(/<entry>[\s\S]*?<\/entry>/)?.[0] || "";
	const sha = entry.match(/Grit::Commit\/([0-9a-f]{7,40})/i)?.[1] || entry.match(/\/commit\/([0-9a-f]{7,40})/i)?.[1] || "";
	const title = entry.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "";
	const date = entry.match(/<updated>([\s\S]*?)<\/updated>/i)?.[1] || "";
	return {
		remoteCommit: sha.slice(0, 7) || "unknown",
		remoteCommitDate: decodeEntities(date) || "unknown",
		remoteCommitMessage: firstLine(decodeEntities(title)) || "no message"
	};
}

function describeManifest(versions, localVersion) {
	if (!versions || !Array.isArray(versions))
		return "versions.json unavailable";
	if (versions.length === 0)
		return "remote versions.json is empty";

	const latest = versions[versions.length - 1]?.version || "unknown";
	const index = versions.findIndex(entry => entry && entry.version === localVersion);

	if (index === -1)
		return `local version ${localVersion} is not listed (manifest latest: ${latest})`;
	if (index === versions.length - 1)
		return `local version is latest in manifest (${latest})`;

	return `${versions.length - 1 - index} newer version(s) listed (latest: ${latest})`;
}

async function getRaw(url) {
	const res = await axios.get(url, REQUEST_CONFIG);
	return res.data;
}

async function checkForUpdates() {
	const localVersion = getLocalVersion();
	const [versionsResult, packageResult, commitsResult] = await Promise.allSettled([
		getRaw(`${RAW_URL}/versions.json`),
		getRaw(`${RAW_URL}/package.json`),
		getRaw(COMMITS_URL)
	]);

	const sources = [versionsResult, packageResult, commitsResult].filter(r => r.status === "fulfilled");
	if (!sources.length) {
		const first = [versionsResult, packageResult, commitsResult].find(r => r.status === "rejected");
		throw first?.reason || new Error("Could not reach GitHub");
	}

	const versions = versionsResult.status === "fulfilled" ? versionsResult.value : null;
	const remoteVersion = packageResult.status === "fulfilled"
		? (packageResult.value?.version || "unknown")
		: "unknown";
	const commit = commitsResult.status === "fulfilled"
		? parseAtom(commitsResult.value)
		: { remoteCommit: "unknown", remoteCommitDate: "unknown", remoteCommitMessage: "commit feed unavailable" };

	return {
		ok: true,
		repo: REPO,
		localVersion,
		remoteVersion,
		versionStatus: remoteVersion === "unknown" ? "unknown" : (remoteVersion === localVersion ? "same" : "different"),
		manifest: describeManifest(versions, localVersion),
		localCommit: getLocalCommit(),
		...commit,
		applied: false,
		note: "Read-only check. No files were changed."
	};
}

function formatResult(result) {
	if (!result.ok)
		return `❌ Update check failed: ${result.error}`;

	const lines = [
		"🔄 Aliya V4 update check (read-only)",
		`Repo: ${result.repo}`,
		`Version: local ${result.localVersion} | remote ${result.remoteVersion} (${result.versionStatus})`,
		`Manifest: ${result.manifest}`,
		`Latest commit: ${result.remoteCommit} — ${result.remoteCommitMessage || "no message"}`
	];

	if (result.localCommit)
		lines.push(`Local commit: ${result.localCommit}`);

	lines.push(result.note);
	return lines.join("\n");
}

module.exports = { checkForUpdates, formatResult, REPO, BRANCH };

if (require.main === module) {
	checkForUpdates()
		.then(result => console.log(formatResult(result)))
		.catch(err => console.error(formatResult({ ok: false, error: err.message || String(err) })));
}
