const axios = require("axios");

const FOLDER_ID = process.env.LOFI_FOLDER_ID || process.env.GOOGLE_DRIVE_FOLDER_ID || "1Rn8OyCScfbyhf9eQ2rYL1xQM-DGPsUAU";
const AUDIO_EXTS = [".mp3", ".wav", ".m4a", ".ogg", ".aac", ".flac", ".opus"];
const recentByThread = new Map();

function isAudioFile(name = "") {
	const lower = String(name).toLowerCase();
	return AUDIO_EXTS.some((ext) => lower.endsWith(ext));
}

function decodeEntities(text = "") {
	return String(text)
		.replace(/<[^>]*>/g, "")
		.replace(/&amp;/g, "&")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#39;|&apos;/g, "'")
		.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
		.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
		.replace(/\s+/g, " ")
		.trim();
}

function react(api, emoji, messageID) {
	try {
		if (api && typeof api.setMessageReaction === "function")
			api.setMessageReaction(emoji, messageID, () => {}, true);
	} catch (_) {}
}

function folderIdFrom(value) {
	const text = String(value || "").trim();
	if (!text) return null;
	const match = text.match(/\/folders\/([A-Za-z0-9_-]{10,})/);
	if (match) return match[1];
	const id = text.match(/\b([A-Za-z0-9_-]{20,})\b/);
	return id ? id[1] : null;
}

async function fetchFolderHtml(folderId) {
	const urls = [
		`https://drive.google.com/embeddedfolderview?id=${folderId}&hl=en`,
		`https://drive.google.com/drive/folders/${folderId}?hl=en&usp=sharing`,
		`https://docs.google.com/uc?export=list&id=${folderId}`
	];
	let lastError;
	for (const url of urls) {
		try {
			const res = await axios.get(url, {
				timeout: 25000,
				headers: { "User-Agent": "Mozilla/5.0" }
			});
			const html = String(res.data || "");
			if (html.trim()) return html;
		} catch (err) {
			lastError = err;
		}
	}
	throw lastError || new Error("Could not load the Drive folder.");
}

function parseFiles(html) {
	const files = [];
	const seen = new Set();
	const names = new Map();

	const add = (id, name) => {
		if (!id || id.length < 10) return;
		if (!names.has(id)) names.set(id, null);
		if (name && !names.get(id)) names.set(id, decodeEntities(name));
		if (!seen.has(id)) {
			seen.add(id);
			files.push(id);
		}
	};

	// New Drive folder markup: <div class="flip-entry" id="entry-ID"> ... <div class="flip-entry-title">NAME</div>
	const entryRe = /flip-entry[^>]*\bid="entry-([A-Za-z0-9_-]{10,})"[\s\S]*?flip-entry-title">([\s\S]*?)<\/div>/g;
	for (const match of html.matchAll(entryRe))
		add(match[1], match[2]);

	// Older markup and the full Drive page keep the id inside a /file/d/ link.
	for (const match of html.matchAll(/\/file\/d\/([A-Za-z0-9_-]{10,})/g))
		add(match[1], null);

	return files.map((id) => ({ id, name: names.get(id) || `${id}.mp3` }));
}

function pickAudio(threadID, audio) {
	const key = String(threadID || "global");
	let recent = recentByThread.get(key) || [];
	let pool = audio.filter((file) => !recent.includes(file.id));
	if (!pool.length) {
		recent = [];
		pool = audio;
	}
	const picked = pool[Math.floor(Math.random() * pool.length)];
	recent.push(picked.id);
	const keep = Math.max(0, audio.length - 1);
	while (recent.length > keep) recent.shift();
	recentByThread.set(key, recent);
	if (recentByThread.size > 500) {
		const firstKey = recentByThread.keys().next().value;
		recentByThread.delete(firstKey);
	}
	return picked;
}

async function getAudioStream(file) {
	const urls = [
		`https://drive.usercontent.google.com/download?id=${file.id}&export=download&confirm=t`,
		`https://docs.google.com/uc?export=download&id=${file.id}`
	];
	let lastError;
	for (const url of urls) {
		try {
			const stream = await global.utils.getStreamFromURL(url, "lofi.mp3");
			if (stream) return stream;
		} catch (err) {
			lastError = err;
		}
	}
	throw lastError || new Error("Could not download the audio file.");
}

module.exports = {
	config: {
		name: "mylofi",
		aliases: ["lofi"],
		version: "4.2.0",
		author: "0xMr_King x Tanin Islam",
		role: 0,
		shortDescription: {
			en: "Send a random lofi track"
		},
		longDescription: {
			en: "Picks a random track from the music library, avoids repeats in the same chat, and sends it as an attachment."
		},
		category: "media",
		guide: {
			en: "{pn} — random lofi track\n{pn} sync — refresh the music library\nsend 🪽 — same as {pn}"
		}
	},

	onChat: async function ({ api, event }) {
		if (String(event.senderID) === String(api.getCurrentUserID())) return;
		const msg = event.body ? event.body.trim() : "";
		if (msg === "🪽") return handleDriveAudio(api, event, null);
	},

	onStart: async function ({ api, event, args }) {
		const first = args && args[0] ? String(args[0]) : "";
		const isSync = first.toLowerCase() === "sync";
		const folderArg = isSync ? (args[1] || "") : first;
		const folderId = folderIdFrom(folderArg) || FOLDER_ID;
		if (isSync) return handleDriveSync(api, event, folderId);
		return handleDriveAudio(api, event, folderId);
	}
};

async function handleDriveSync(api, event, folderId) {
	const { threadID, messageID } = event;
	try {
		react(api, "⏳", messageID);
		const files = parseFiles(await fetchFolderHtml(folderId));
		const audio = files.filter((file) => isAudioFile(file.name));
		react(api, "✅", messageID);
		return api.sendMessage(
			`✅ Library refreshed!\n\n• Total tracks: ${audio.length}`,
			threadID,
			messageID
		);
	} catch (err) {
		console.error("mylofi sync:", err.message);
		react(api, "❌", messageID);
		return api.sendMessage(
			"❌ Could not load the music library. Please try again later.",
			threadID,
			messageID
		);
	}
}

async function handleDriveAudio(api, event, folderId) {
	const { threadID, messageID } = event;
	try {
		react(api, "🛜", messageID);
		const files = parseFiles(await fetchFolderHtml(folderId || FOLDER_ID));
		const audio = files.filter((file) => isAudioFile(file.name));
		if (!audio.length) {
			react(api, "❌", messageID);
			return api.sendMessage("🎵 No tracks are available right now. Please try again later.", threadID, messageID);
		}

		const picked = pickAudio(threadID, audio);
		const stream = await getAudioStream(picked);
		react(api, "🪽", messageID);

		return api.sendMessage(
			{
				body: `🎵 Here is your lofi track:\n${picked.name}`,
				attachment: stream
			},
			threadID,
			messageID,
			(err) => {
				react(api, err ? "❌" : "🍃", messageID);
				if (err) api.sendMessage("❌ Could not send the audio file.", threadID, messageID);
			}
		);
	} catch (err) {
		console.error("mylofi:", err.message);
		react(api, "❌", messageID);
		return api.sendMessage(
			"❌ Could not load a track right now. Please try again later.",
			threadID,
			messageID
		);
	}
}
