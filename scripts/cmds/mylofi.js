const axios = require("axios");

const FOLDER_ID = process.env.LOFI_FOLDER_ID || process.env.GOOGLE_DRIVE_FOLDER_ID || "1Rn8OyCScfbyhf9eQ2rYL1xQM-DGPsUAU";
const AUDIO_EXTS = [".mp3", ".wav", ".m4a", ".ogg", ".aac", ".flac"];

function isAudioFile(name = "") {
    const lower = String(name).toLowerCase();
    return AUDIO_EXTS.some((ext) => lower.endsWith(ext));
}

function react(api, emoji, messageID) {
    try {
        if (api && typeof api.setMessageReaction === "function")
            api.setMessageReaction(emoji, messageID, () => {}, true);
    } catch (_) {}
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
    const patterns = [
        /"([^"]+)"\s*,\s*\[\s*"([^"]+)"\s*,\s*([0-9]+)\s*,\s*"([^"]+)"/g,
        /\/file\/d\/([a-zA-Z0-9_-]+)\/view/g
    ];
    for (const re of patterns) {
        for (const match of html.matchAll(re)) {
            const id = match[1];
            if (!id || seen.has(id)) continue;
            seen.add(id);
            files.push({ id, name: match[2] || `${id}.mp3` });
        }
    }
    return files;
}

module.exports = {
    config: {
        name: "mylofi",
        aliases: ["lofi"],
        version: "4.1.0",
        author: "0xMr_King x Tanin Islam",
        role: 0,
        shortDescription: {
            en: "Send a random lofi audio from Google Drive"
        },
        longDescription: {
            en: "Fetch audio files from a public Google Drive folder and send a random one. Use sync to check the folder status."
        },
        category: "media",
        guide: {
            en: "{pn} | {pn} sync | send 🪽"
        }
    },

    onChat: async function ({ api, event }) {
        if (String(event.senderID) === String(api.getCurrentUserID())) return;
        const msg = event.body ? event.body.trim() : "";
        if (msg === "🪽") return handleDriveAudio(api, event);
    },

    onStart: async function ({ api, event, args }) {
        if (args && args[0] && args[0].toLowerCase() === "sync")
            return handleDriveSync(api, event);
        return handleDriveAudio(api, event);
    }
};

async function handleDriveSync(api, event) {
    const { threadID, messageID } = event;
    try {
        react(api, "⏳", messageID);
        const files = parseFiles(await fetchFolderHtml(FOLDER_ID));
        const audio = files.filter((file) => isAudioFile(file.name));
        react(api, "✅", messageID);
        return api.sendMessage(
            `📁 Sync Successful!\n\n• Total Files: ${files.length}\n• MP3 / Audio Files: ${audio.length}`,
            threadID,
            messageID
        );
    } catch (err) {
        console.error("mylofi sync:", err.message);
        react(api, "❌", messageID);
        return api.sendMessage(
            `❌ Could not load the Drive folder.\nSet a valid public folder ID with LOFI_FOLDER_ID`,
            threadID,
            messageID
        );
    }
}

async function handleDriveAudio(api, event) {
    const { threadID, messageID } = event;
    try {
        react(api, "🛜", messageID);
        const files = parseFiles(await fetchFolderHtml(FOLDER_ID));
        const audio = files.filter((file) => isAudioFile(file.name));
        if (!audio.length) {
            react(api, "❌", messageID);
            return api.sendMessage("🎵 No MP3/audio files were found in the folder.", threadID, messageID);
        }

        const picked = audio[Math.floor(Math.random() * audio.length)];
        react(api, "🪽", messageID);
        const downloadUrl = `https://docs.google.com/uc?export=download&id=${picked.id}`;
        const stream = await global.utils.getStreamFromURL(downloadUrl, "lofi.mp3");

        return api.sendMessage(
            {
                body: `Here is a lofi audio from Mr.King 🪽\n${picked.name}`,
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
            "❌ Could not load audio from Drive.\nSet a valid public folder ID with LOFI_FOLDER_ID",
            threadID,
            messageID
        );
    }
}
