const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");
const { resolveFfmpeg } = require("../../pinVideo.js");

const execFileAsync = promisify(execFile);
const API_BASE = process.env.YTMUSIC_API_BASE || "https://0x-mr-king-api-server-i73g.vercel.app";
const CHROME_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const HTTP = { timeout: 30000, headers: { "User-Agent": CHROME_UA } };
const MAX_SIZE = 25 * 1024 * 1024;
const YT_URL_RE = /^https?:\/\/(?:www\.)?(?:youtube\.com\/|youtu\.be\/)/i;

const react = (api, event, emoji) => {
	try {
		if (api && typeof api.setMessageReaction === "function")
			api.setMessageReaction(emoji, event.messageID, () => {}, true);
	} catch (_) {}
};

const why = (err) =>
	err?.response ? `HTTP ${err.response.status}` : (err?.code === "ECONNABORTED" ? "timeout" : (err?.code || err?.message || "unknown"));

function clip(text, max) {
	const s = String(text || "");
	return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

function clock(seconds) {
	const n = Number(seconds) || 0;
	const m = Math.floor(n / 60);
	const s = String(n % 60).padStart(2, "0");
	return `${m}:${s}`;
}

async function apiGet(params) {
	const res = await axios.get(`${API_BASE}/api/ytmusic`, { ...HTTP, params });
	if (!res?.data?.success) throw new Error(res?.data?.error || "API error");
	return res.data.data;
}

async function findSongs(query) {
	if (YT_URL_RE.test(query)) {
		const info = await apiGet({ url: query });
		return [{
			title: info.title || "YouTube Audio",
			channel: info.channel || "YouTube",
			duration: info.duration || 0,
			url: query
		}];
	}

	const data = await apiGet({ query, limit: 3 });
	return (data.results || []).map((r) => ({
		title: r.title,
		channel: r.channel,
		duration: r.duration,
		url: r.url
	}));
}

async function collectStream(stream, outPath) {
	await fs.ensureDir(path.dirname(outPath));
	await new Promise((resolve, reject) => {
		const writer = fs.createWriteStream(outPath);
		let size = 0;
		let done = false;
		const fail = (err) => {
			if (done) return;
			done = true;
			try { stream.destroy(); } catch (_) {}
			try { writer.destroy(); } catch (_) {}
			reject(err);
		};
		stream.on("data", (chunk) => {
			size += chunk.length;
			if (size > MAX_SIZE) fail(new Error("Audio file too large (25MB+)"));
		});
		stream.on("error", fail);
		writer.on("error", fail);
		writer.on("finish", () => { if (!done) { done = true; resolve(); } });
		stream.pipe(writer);
	});
	const stat = await fs.stat(outPath).catch(() => null);
	if (!stat || !stat.size) throw new Error("Downloaded audio is empty");
	if (stat.size > MAX_SIZE) throw new Error("Audio file too large (25MB+)");
}

async function prepareAttachment(song) {
	const res = await axios.get(`${API_BASE}/api/ytmusic`, {
		...HTTP,
		params: { url: song.url, download: 1 },
		responseType: "stream",
		maxRedirects: 5,
		validateStatus: (status) => status >= 200 && status < 400
	});

	const type = String(res.headers["content-type"] || "").toLowerCase();
	if (/json|html|text\/plain/.test(type)) throw new Error(`API returned ${type} instead of audio`);

	if (/audio\/(mp4|mpeg|x-m4a|m4a)/.test(type) || /^audio\//.test(type) && !/webm|opus/.test(type)) {
		const stream = res.data;
		stream.path = `ytmusic_${Date.now()}.m4a`;
		return stream;
	}

	// Rare fallback: YouTube only offers opus/webm. Convert locally with ffmpeg.
	const stamp = Date.now();
	const input = path.join(__dirname, "cache", `ytmusic_${stamp}.webm`);
	const output = path.join(__dirname, "cache", `ytmusic_${stamp}.m4a`);
	await collectStream(res.data, input);
	try {
		await execFileAsync(
			resolveFfmpeg(),
			["-y", "-loglevel", "error", "-i", input, "-vn", "-c:a", "aac", "-b:a", "128k", output],
			{ timeout: 120000, maxBuffer: 1024 * 1024 }
		);
	} catch (err) {
		await fs.remove(input).catch(() => {});
		await fs.remove(output).catch(() => {});
		throw err;
	}
	await fs.remove(input).catch(() => {});
	const stream = fs.createReadStream(output);
	stream.path = `ytmusic_${stamp}.m4a`;
	stream.on("close", () => fs.remove(output).catch(() => {}));
	return stream;
}

module.exports = {
	config: {
		name: "sing3",
		aliases: ["ytmusic", "ytmp3"],
		version: "1.0.0",
		author: "0xMr_King x ┃ Tanin Islam",
		countDown: 10,
		role: 0,
		shortDescription: "Fast YouTube MP3/M4A downloader",
		category: "music",
		guide: { en: "{p}sing3 <song name or YouTube link>" }
	},

	onStart: async function ({ message, args, api, event }) {
		const query = args.join(" ").trim();
		if (!query) {
			const prefix = global.GoatBot?.config?.prefix || "/";
			return message.reply(`❌ | Song name daw.\n\nExample:\n${prefix}sing3 kalyani\n${prefix}sing3 https://www.youtube.com/watch?v=...`);
		}

		react(api, event, "⌛️");
		try {
			const songs = await findSongs(query);
			if (!songs.length) {
				react(api, event, "❌️");
				return message.reply(`❌ | YouTube-e "${clip(query, 60)}" er kono result pawa jayni.`);
			}

			let lastError;
			for (const song of songs.slice(0, 2)) {
				try {
					const attachment = await prepareAttachment(song);
					react(api, event, "✅️");
					const body =
						`🎧 𝐘𝐓 𝐌𝐔𝐒𝐈𝐂\n` +
						`📌 𝐓𝐢𝐭𝐥𝐞: ${clip(song.title, 90)}\n` +
						`🎤 𝐂𝐡𝐚𝐧𝐧𝐞𝐥: ${clip(song.channel, 50)}\n` +
						`⏱ 𝐃𝐮𝐫𝐚𝐭𝐢𝐨𝐧: ${clock(song.duration)}\n\n` +
						`╭─────────────────────────────────⬣\n│ Made by 0xMr_King x ┃ Tanin Islam\n╰─────────────────────────────────⬣`;
					return message.reply({ body, attachment });
				} catch (err) {
					lastError = err;
					console.error("[sing3] stream failed:", why(err), err?.message);
				}
			}
			throw lastError || new Error("No stream available");
		} catch (err) {
			console.error("[sing3] failed:", why(err), err?.message);
			react(api, event, "❌️");
			const tooBig = /too large|25MB/i.test(err?.message || "");
			if (tooBig) return message.reply("❌ | Audio ta 25MB er beshi, onno song try koro!");
			return message.reply(`❌ | Audio ante somossa hoyeche. (${why(err)})`);
		}
	}
};
