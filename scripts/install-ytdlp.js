#!/usr/bin/env node
/**
 * Render's native Node runtime already has ffmpeg, but not yt-dlp.
 * This postinstall helper downloads the standalone Linux x64 build into
 * ./bin so sing3/ytmp3 work after a plain `npm install` deploy.
 *
 * It is deliberately non-fatal: the Messenger bot must still start even if
 * GitHub is unreachable during a build. Local Termux (linux/arm64) is skipped.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const https = require("https");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const BIN_DIR = path.join(ROOT, "bin");
const TARGET = path.join(BIN_DIR, "yt-dlp");
const URL = process.env.YTDLP_DOWNLOAD_URL ||
	"https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux";

function log(message) {
	console.log("[install-ytdlp] " + message);
}

function executable(file) {
	try {
		fs.accessSync(file, fs.constants.X_OK);
		return true;
	}
	catch (_e) {
		return false;
	}
}

function alreadyInstalled() {
	if (process.env.YTDLP_BIN && executable(process.env.YTDLP_BIN)) return process.env.YTDLP_BIN;
	if (executable(TARGET)) return TARGET;
	try {
		const found = execFileSync(process.platform === "win32" ? "where" : "which", ["yt-dlp"], {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
			timeout: 5000
		}).trim().split(/\r?\n/)[0];
		if (found) return found;
	}
	catch (_e) { /* not installed */ }
	return "";
}

function download(url, redirects = 0) {
	return new Promise((resolve, reject) => {
		if (redirects > 8) return reject(new Error("too many redirects"));
		const req = https.get(url, {
			headers: {
				"User-Agent": "AliyaBot/4.0 (+https://render.com)",
				"Accept": "application/octet-stream"
			},
			timeout: 120000
		}, res => {
			if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
				res.resume();
				const next = new URL(res.headers.location, url).toString();
				return download(next, redirects + 1).then(resolve, reject);
			}
			if (res.statusCode !== 200) {
				res.resume();
				return reject(new Error(`HTTP ${res.statusCode} from ${url}`));
			}
			const temp = TARGET + ".part";
			const out = fs.createWriteStream(temp, { mode: 0o755 });
			res.pipe(out);
			out.on("finish", () => out.close(() => {
				try {
					fs.renameSync(temp, TARGET);
					fs.chmodSync(TARGET, 0o755);
					resolve(TARGET);
				}
				catch (err) { reject(err); }
			}));
			out.on("error", reject);
		});
		req.on("timeout", () => req.destroy(new Error("download timed out")));
		req.on("error", reject);
	});
}

(async () => {
	const existing = alreadyInstalled();
	if (existing) {
		log("already available: " + existing);
		return;
	}
	// Only the standalone Linux x64 build is a single file. Other platforms
	// either have yt-dlp in PATH or must install it themselves.
	if (process.platform !== "linux" || process.arch !== "x64") {
		log(`skipped on ${process.platform}/${process.arch}; install yt-dlp separately if needed`);
		return;
	}
	try {
		fs.mkdirSync(BIN_DIR, { recursive: true });
		log("downloading yt-dlp ...");
		await download(URL);
		const version = execFileSync(TARGET, ["--version"], {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
			timeout: 30000
		}).trim();
		log("installed " + TARGET + " (" + version + ")");
	}
	catch (err) {
		// Never fail the whole deploy because an optional media helper failed.
		log("could not install yt-dlp: " + (err && err.message ? err.message : err));
	}
})();
