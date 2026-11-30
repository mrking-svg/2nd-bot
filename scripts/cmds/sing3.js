const axios = require("axios");
const fs = require("fs");
const path = require("path");

const BASE_API = "https://api.rafix4x.cyou/api/yt-song";

function react(api, emoji, messageID) {
  try {
    if (api && typeof api.setMessageReaction === "function")
      api.setMessageReaction(emoji, messageID, () => {}, true);
  } catch (_) {}
}

function extractItems(payload, depth = 0) {
  if (!payload || depth > 4) return [];
  if (Array.isArray(payload)) return payload;
  if (typeof payload !== "object") return [];
  const keys = ["data", "results", "songs", "items", "tracks", "list", "search", "result"];
  for (const k of keys) {
    const value = payload[k];
    if (Array.isArray(value)) return value;
    if (value && typeof value === "object") {
      const nested = extractItems(value, depth + 1);
      if (nested.length) return nested;
    }
  }
  return [];
}

function deepFindAudioUrl(obj, depth = 0) {
  if (!obj || depth > 4) return "";
  if (typeof obj === "string") {
    if (
      /^https?:\/\/.+/i.test(obj) &&
      (obj.includes("mp3") ||
        obj.includes("audio") ||
        obj.includes("download") ||
        obj.includes("stream") ||
        obj.includes("googlevideo") ||
        obj.includes("rafix4x"))
    ) {
      return obj;
    }
    return "";
  }
  if (Array.isArray(obj)) {
    for (const el of obj) {
      const found = deepFindAudioUrl(el, depth + 1);
      if (found) return found;
    }
    return "";
  }
  if (typeof obj === "object") {
    const priorityKeys = [
      "downloadUrl",
      "download_url",
      "mp3Url",
      "mp3_url",
      "mp3",
      "audioUrl",
      "audio_url",
      "audio",
      "streamUrl",
      "stream_url",
      "stream",
      "dlink",
      "link",
      "url"
    ];
    for (const k of priorityKeys) {
      if (typeof obj[k] === "string" && /^https?:\/\/.+/i.test(obj[k])) {
        return obj[k];
      }
    }
    for (const val of Object.values(obj)) {
      const found = deepFindAudioUrl(val, depth + 1);
      if (found) return found;
    }
  }
  return "";
}

function pickTitle(item) {
  if (!item || typeof item !== "object") return "song";
  return (
    item.title ||
    item.name ||
    item.songTitle ||
    item.song_title ||
    item.trackName ||
    "song"
  );
}

function pickIdOrUrl(item) {
  if (!item || typeof item !== "object") return { id: "", ytUrl: "" };
  const id =
    item.id ||
    item.videoId ||
    item.video_id ||
    item.ytId ||
    item.yt_id ||
    "";
  const ytUrl =
    item.watchUrl ||
    item.watch_url ||
    item.youtubeUrl ||
    item.youtube_url ||
    (typeof item.url === "string" && item.url.includes("youtu") ? item.url : "") ||
    (id ? `https://www.youtube.com/watch?v=${id}` : "");
  return { id, ytUrl };
}

async function fetchJson(url) {
  const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(15000) });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch (_) {
    return null;
  }
}

async function resolveFirstSongMp3(query) {
  const searchUrl = `${BASE_API}?action=search&q=${encodeURIComponent(query)}&limit=10&bitrate=192`;
  const searchJson = await fetchJson(searchUrl);
  const items = extractItems(searchJson);
  const first =
    items[0] ||
    (searchJson && typeof searchJson === "object" && !Array.isArray(searchJson)
      ? searchJson
      : null);

  if (!first) return null;

  const title = pickTitle(first);
  let audioUrl = deepFindAudioUrl(first);

  if (!audioUrl) {
    const { id, ytUrl } = pickIdOrUrl(first);
    const candidates = [];
    if (id) {
      candidates.push(
        `${BASE_API}?action=song&id=${encodeURIComponent(id)}&bitrate=192`,
        `${BASE_API}?action=mp3&id=${encodeURIComponent(id)}&bitrate=192`,
        `${BASE_API}?id=${encodeURIComponent(id)}&bitrate=192`
      );
    }
    if (ytUrl) {
      candidates.push(
        `${BASE_API}?action=song&url=${encodeURIComponent(ytUrl)}&bitrate=192`,
        `${BASE_API}?action=mp3&url=${encodeURIComponent(ytUrl)}&bitrate=192`,
        `${BASE_API}?url=${encodeURIComponent(ytUrl)}&bitrate=192`
      );
    }
    candidates.push(
      `${BASE_API}?action=song&q=${encodeURIComponent(title)}&bitrate=192`,
      `${BASE_API}?action=mp3&q=${encodeURIComponent(title)}&bitrate=192`
    );

    for (const candidateUrl of candidates) {
      const detailJson = await fetchJson(candidateUrl);
      audioUrl = deepFindAudioUrl(detailJson);
      if (audioUrl) break;
    }
  }

  if (!audioUrl) return null;
  return { title, audioUrl };
}

module.exports = {
  config: {
    name: "sing3",
    aliases: ["s3"],
    version: "1.1.0",
    author: "🤍 Mr.King",
    countDown: 5,
    role: 0,
    shortDescription: {
      en: "Search and send MP3 of the first song result"
    },
    longDescription: {
      en: "Search YouTube song via Rafix4x API and directly send the first result MP3"
    },
    category: "media",
    guide: {
      en: "{pn} <song name>"
    }
  },

  onStart: async function ({ api, event, args, message }) {
    const query = args.join(" ").trim();
    if (!query) {
      return message.reply("Please provide a song name! Example: .sing3 ore buira nana");
    }

    const cacheDir = path.join(__dirname, "cache");
    if (!fs.existsSync(cacheDir)) {
      fs.mkdirSync(cacheDir, { recursive: true });
    }

    const filePath = path.join(cacheDir, `sing3_${Date.now()}.mp3`);

    try {
      react(api, "🎵", event.messageID);

      const songData = await resolveFirstSongMp3(query);
      if (!songData || !songData.audioUrl) {
        react(api, "❌", event.messageID);
        return message.reply("Could not find an MP3 link for the first song.");
      }

      const safeName =
        songData.title.replace(/[\\/:*?"<>|]/g, "").slice(0, 50) || "audio";

      let sent = false;
      if (global.utils && typeof global.utils.getStreamFromURL === "function") {
        try {
          const stream = await global.utils.getStreamFromURL(
            songData.audioUrl,
            `${safeName}.mp3`
          );
          await api.sendMessage(
            {
              body: `🎵 ${songData.title}\n🤍 By: Mr.King`,
              attachment: stream
            },
            event.threadID,
            event.messageID
          );
          sent = true;
        } catch (_) {
          sent = false;
        }
      }

      if (!sent) {
        const dl = await axios.get(songData.audioUrl, {
          responseType: "arraybuffer",
          timeout: 60000
        });
        fs.writeFileSync(filePath, Buffer.from(dl.data));

        await api.sendMessage(
          {
            body: `🎵 ${songData.title}\n🤍 By: Mr.King`,
            attachment: fs.createReadStream(filePath)
          },
          event.threadID,
          event.messageID
        );

        setTimeout(() => {
          if (fs.existsSync(filePath)) {
            fs.unlink(filePath, () => {});
          }
        }, 5000);
      }

      react(api, "✅", event.messageID);
    } catch (err) {
      console.error("sing3.js error:", err);
      react(api, "❌", event.messageID);
      if (fs.existsSync(filePath)) {
        fs.unlink(filePath, () => {});
      }
      return message.reply("Could not download the MP3. Please try again in a moment.");
    }
  }
};
