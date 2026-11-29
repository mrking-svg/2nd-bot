const youtubeAudio = require("../youtubeAudio");

const MAX_SIZE = 25 * 1024 * 1024;
const YT_URL_RE = /^https?:\/\/(?:www\.)?(?:youtube\.com\/|youtu\.be\/)/i;

const react = (api, event, emoji) => {
	try {
		if (api && typeof api.setMessageReaction === "function")
			api.setMessageReaction(emoji, event.messageID, () => {}, true);
	} catch (_) {}
};

const why = (err) =>
	err?.code === "ECONNABORTED" ? "timeout" : (err?.code || err?.message || "unknown");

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

async function findSongs(query) {
	if (YT_URL_RE.test(query)) {
		try {
			const one = await youtubeAudio.info(query);
			return [{
				title: one.title || "YouTube Audio",
				channel: one.channel || "YouTube",
				duration: one.duration || 0,
				url: query
			}];
		} catch (_) {
			return [{ title: "YouTube Audio", channel: "YouTube", duration: 0, url: query }];
		}
	}
	return await youtubeAudio.search(query, 3);
}

async function prepareAttachment(song) {
	return await youtubeAudio.downloadAudio(song.url);
}

module.exports = {
	config: {
		name: "sing3",
		aliases: ["ytmusic", "ytmp3"],
		version: "2.0.0",
		author: "0xMr_King x ┃ Tanin Islam",
		countDown: 10,
		role: 0,
		shortDescription: "Fast local YouTube MP3/M4A downloader",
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
					console.error("[sing3] stream failed:", why(err));
				}
			}
			throw lastError || new Error("No stream available");
		} catch (err) {
			console.error("[sing3] failed:", why(err));
			react(api, event, "❌️");
			const tooBig = /too large|25MB/i.test(err?.message || "");
			if (tooBig) return message.reply("❌ | Audio ta 25MB er beshi, onno song try koro!");
			return message.reply(`❌ | Audio ante somossa hoyeche. (${why(err)})`);
		}
	}
};
