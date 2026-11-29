const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");
const { resolveFfmpeg } = require("../../pinVideo.js");

const execFileAsync = promisify(execFile);
const API_BASE = "https://0x-mr-king-api-server-i73g.vercel.app";
const MAX_SIZE = 25 * 1024 * 1024; // Messenger attachment limit
const CHROME_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const HTTP = { timeout: 30000, headers: { "User-Agent": CHROME_UA } };
const DL_CONCURRENCY = 8;

const react = (api, event, emoji) => {
	try {
		if (api && typeof api.setMessageReaction === "function")
			api.setMessageReaction(emoji, event.messageID, () => {}, true);
	} catch (_) {}
};

const why = (err) =>
	err?.response ? `HTTP ${err.response.status}` : (err?.code === "ECONNABORTED" ? "timeout" : (err?.code || err?.message || "unknown"));

async function mapLimit(items, limit, fn) {
	const out = new Array(items.length);
	let i = 0;
	const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
		while (i < items.length) {
			const idx = i++;
			out[idx] = await fn(items[idx], idx);
		}
	});
	await Promise.all(workers);
	return out;
}

async function downloadSegments(segments, outPath) {
	await fs.ensureDir(path.dirname(outPath));
	const urls = segments.map((s) => s?.url || s).filter(Boolean);
	if (!urls.length) throw new Error("No stream segments found");

	const buffers = await mapLimit(urls, DL_CONCURRENCY, async (url) => {
		const res = await axios.get(url, {
			...HTTP,
			timeout: 60000,
			responseType: "arraybuffer",
			maxContentLength: MAX_SIZE,
			maxBodyLength: MAX_SIZE
		});
		return Buffer.from(res.data);
	});

	let total = 0;
	for (const b of buffers) {
		total += b.length;
		if (total > MAX_SIZE) throw new Error("Audio file too large (25MB+)");
	}

	await fs.writeFile(outPath, Buffer.concat(buffers));
	const stat = await fs.stat(outPath).catch(() => null);
	if (!stat || !stat.size) throw new Error("Downloaded audio is empty");
	return { size: stat.size };
}

async function toMp3IfPossible(inputPath) {
	const mp3Path = inputPath.replace(/\.[^.]+$/, ".mp3");
	if (mp3Path === inputPath) return inputPath;
	try {
		// Render has no system ffmpeg; pinVideo's resolver finds the bundled
		// ffmpeg-static/@ffmpeg-installer binary first, then falls back to PATH.
		await execFileAsync(
			resolveFfmpeg(),
			["-y", "-loglevel", "error", "-i", inputPath, "-vn", "-c:a", "libmp3lame", "-b:a", "128k", mp3Path],
			{ timeout: 90000, maxBuffer: 1024 * 1024 }
		);
		const stat = await fs.stat(mp3Path).catch(() => null);
		if (stat?.size) {
			await fs.remove(inputPath).catch(() => {});
			return mp3Path;
		}
	} catch (_) {
		await fs.remove(mp3Path).catch(() => {});
	}
	return inputPath; // fallback to original file
}

async function convertHlsToMp3(hlsUrl, outPath) {
	await fs.ensureDir(path.dirname(outPath));
	// The per-segment URLs returned by the API are signed for a different path
	// and answer 403 from the bot host. The HLS master playlist works, so let
	// ffmpeg read it directly and write a real MP3 in one pass.
	await execFileAsync(
		resolveFfmpeg(),
		["-y", "-hide_banner", "-loglevel", "error", "-i", hlsUrl, "-vn", "-c:a", "libmp3lame", "-b:a", "128k", outPath],
		{ timeout: 180000, maxBuffer: 4 * 1024 * 1024 }
	);
	const stat = await fs.stat(outPath).catch(() => null);
	if (!stat || !stat.size) throw new Error("Converted audio is empty");
	if (stat.size > MAX_SIZE) throw new Error("Audio file too large (25MB+)");
	return { size: stat.size };
}

module.exports = {
	config: {
		name: "sing2",
		aliases: ["gaana", "gsing"],
		version: "2.1.0",
		author: "0xMr_King x ┃ Tanin Islam",
		countDown: 10,
		role: 0,
		shortDescription: "Search and download song from Gaana API",
		category: "music",
		guide: { en: "{p}sing2 <song name>  (example: {p}sing2 Kalyani song)" }
	},

	onStart: async function ({ message, args, api, event }) {
		const query = args.join(" ").trim();
		if (!query) {
			return message.reply("❌ | Please provide a song name\n\nExample: {p}sing2 Kalyani song".replace("{p}", global.GoatBot?.config?.prefix || "/"));
		}

		react(api, event, "⌛️");
		let filePath;

		try {
			// 1) Search song
			const searchRes = await axios.get(`${API_BASE}/api/gaana`, {
				...HTTP,
				params: { query, limit: 5 }
			});
			let searchData = searchRes?.data;
			let results = searchData?.data?.results || [];
			// Gaana often returns nothing for a bare name ("Kalyani") but finds
			// it with "song" appended. Try that once before giving up.
			if ((!results.length || !searchData?.success) && !/\bsong\b/i.test(query)) {
				const retryRes = await axios.get(`${API_BASE}/api/gaana`, {
					...HTTP,
					params: { query: `${query} song`, limit: 5 }
				});
				const retryData = retryRes?.data;
				if (retryData?.success && (retryData?.data?.results || []).length) {
					searchData = retryData;
					results = retryData.data.results;
				}
			}
			if (!searchData?.success || !results.length) {
				react(api, event, "❌️");
				return message.reply(`❌ | No Gaana results found for: ${query}`);
			}

			const song = results[0];
			const trackId = song.track_id;
			if (!trackId) {
				react(api, event, "❌️");
				return message.reply("❌ | Gaana result missing track_id.");
			}

			// 2) Get stream
			const streamRes = await axios.get(`${API_BASE}/api/gaana`, {
				...HTTP,
				params: { track_id: trackId, quality: "high" }
			});
			const streamData = streamRes?.data;
			const stream = streamData?.data;
			if (!streamData?.success || (!stream?.hls_url && !stream?.segments?.length)) {
				react(api, event, "❌️");
				return message.reply("❌ | Could not get Gaana stream for this song.");
			}

			// 3) Prefer the HLS master playlist and convert straight to MP3.
			filePath = path.join(__dirname, "cache", `sing2_${trackId}_${Date.now()}.mp3`);
			let ready = false;
			if (stream.hls_url) {
				try {
					await convertHlsToMp3(stream.hls_url, filePath);
					ready = true;
				} catch (hlsErr) {
					console.error("[sing2] HLS convert failed, trying segments:", why(hlsErr));
					await fs.remove(filePath).catch(() => {});
				}
			}
			// Legacy fallback only if the API ever returns usable segments again.
			if (!ready) {
				const isFmp4 = ["m4a", "mp4", "m4s"].includes(stream.format);
				const ext = isFmp4 ? "m4a" : "ts";
				const segments = [...(stream.segments || [])];
				if (isFmp4 && stream.init_url && !segments.some(s => (s?.url || s) === stream.init_url))
					segments.unshift({ url: stream.init_url });
				filePath = path.join(__dirname, "cache", `sing2_${trackId}_${Date.now()}.${ext}`);
				await downloadSegments(segments, filePath);
				filePath = await toMp3IfPossible(filePath);
			}

			react(api, event, "✅️");

			const caption =
				`🎵 𝐆𝐀𝐀𝐍𝐀 𝐒𝐎𝐍𝐆\n` +
				`📌 𝐓𝐢𝐭𝐥𝐞: ${song.title || query}\n` +
				`🎤 𝐀𝐫𝐭𝐢𝐬𝐭: ${song.artists || "Unknown"}\n` +
				`💿 𝐀𝐥𝐛𝐮𝐦: ${song.album || "Unknown"}\n` +
				`🎚 𝐐𝐮𝐚𝐥𝐢𝐭𝐲: ${stream.quality || "high"} (${stream.bit_rate || "?"}kbps)\n\n` +
				`╭─────────────────────────────────⬣\n│ Made by 0xMr_King x ┃ Tanin Islam\n╰─────────────────────────────────⬣`;

			const file = filePath;
			return message.reply({
				body: caption,
				attachment: fs.createReadStream(file)
			}, () => fs.remove(file).catch(() => {}));
		} catch (err) {
			console.error("[sing2] failed:", why(err), err?.message);
			if (filePath) fs.remove(filePath).catch(() => {});
			react(api, event, "❌️");
			const tooBig = /too large|25MB|maxContentLength|max content length/i.test(err?.message || "");
			if (tooBig) return message.reply("❌ | Audio file ta onek boro (25MB er beshi), onno gan try koro!");
			const notFound = err?.response?.status === 404;
			return message.reply(
				notFound
					? "❌ | Gaana API endpoint pawa jayni. Vercel deploy e /api/gaana add/update kora ache kina check koro."
					: `❌ | Gaana theke gan ante somossa hoyeche, abar chesta koro! (${why(err)})`
			);
		}
	}
};
