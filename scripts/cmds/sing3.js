const { spawn, execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const CACHE_DIR = path.join(__dirname, "cache");
const MAX_RESULTS = 6;
const DOWNLOAD_TIMEOUT_MS = 180000;
const SEARCH_TIMEOUT_MS = 45000;

let resolvedYtdlp = null;
let resolvedFfmpeg = null;

function ensureCacheDir() {
  if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
}

function react(api, emoji, messageID) {
  try {
    if (api && typeof api.setMessageReaction === "function")
      api.setMessageReaction(emoji, messageID, () => {}, true);
  } catch (_) {}
}

function cleanFilePart(text) {
  return String(text || "audio")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 70) || "audio";
}

function formatDuration(seconds) {
  const n = Math.max(0, Math.floor(Number(seconds) || 0));
  if (!n) return "--:--";
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = n % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

function existsExecutable(p) {
  try { return !!p && fs.existsSync(p); } catch (_) { return false; }
}

function which(name) {
  try {
    const cmd = process.platform === "win32" ? `where ${name}` : `command -v ${name}`;
    const out = execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 })
      .trim().split(/\r?\n/).map(s => s.trim()).find(Boolean);
    return out || null;
  } catch (_) {
    return null;
  }
}

function getFfmpegLocation() {
  if (resolvedFfmpeg !== null) return resolvedFfmpeg;
  const env = process.env.FFMPEG_PATH || process.env.FFMPEG_BIN;
  if (env && existsExecutable(env)) return (resolvedFfmpeg = env);
  try {
    const ffmpegStatic = require("ffmpeg-static");
    if (existsExecutable(ffmpegStatic)) return (resolvedFfmpeg = ffmpegStatic);
  } catch (_) {}
  const found = which("ffmpeg");
  if (found) return (resolvedFfmpeg = found);
  const common = [
    "/data/data/com.termux/files/usr/bin/ffmpeg",
    "/usr/bin/ffmpeg",
    "/usr/local/bin/ffmpeg"
  ];
  for (const c of common) if (existsExecutable(c)) return (resolvedFfmpeg = c);
  resolvedFfmpeg = "ffmpeg";
  return resolvedFfmpeg;
}

function getYtdlpCandidates() {
  const candidates = [];
  const add = (cmd, prefix = []) => {
    const key = `${cmd}:::${prefix.join("\u0001")}`;
    if (!candidates.some(c => `${c.cmd}:::${c.prefix.join("\u0001")}` === key))
      candidates.push({ cmd, prefix });
  };
  if (process.env.YTDLP_BIN) add(process.env.YTDLP_BIN);
  add(path.join(process.cwd(), "bin", "yt-dlp"));
  add(path.join(__dirname, "..", "..", "bin", "yt-dlp"));
  add("yt-dlp");
  add("/data/data/com.termux/files/usr/bin/yt-dlp");
  add("/usr/local/bin/yt-dlp");
  add("/usr/bin/yt-dlp");
  const py3 = which("python3") || "python3";
  const py = which("python") || "python";
  add(py3, ["-m", "yt_dlp"]);
  add(py, ["-m", "yt_dlp"]);
  return candidates;
}

function isMissingBinaryError(err) {
  const msg = String(err && err.message || err || "");
  return /ENOENT|not found|Could not start|No such file/i.test(msg);
}

function runProcess(cmd, args, { timeoutMs = 60000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill("SIGKILL"); } catch (_) {}
      reject(new Error(`${path.basename(String(cmd))} timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);

    child.stdout.on("data", chunk => { stdout += chunk.toString(); });
    child.stderr.on("data", chunk => { stderr += chunk.toString(); });
    child.on("error", err => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`Could not start ${cmd}: ${err.message}`));
    });
    child.on("close", code => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        const msg = (stderr || stdout || `${cmd} exited with code ${code}`).trim();
        return reject(new Error(msg.slice(-1200)));
      }
      resolve({ stdout, stderr });
    });
  });
}

async function runYtdlp(args, opts) {
  const candidates = getYtdlpCandidates();
  const ordered = [];
  if (resolvedYtdlp) ordered.push(resolvedYtdlp);
  for (const c of candidates) {
    if (!resolvedYtdlp || c.cmd !== resolvedYtdlp.cmd || c.prefix.join("\u0001") !== resolvedYtdlp.prefix.join("\u0001"))
      ordered.push(c);
  }

  let lastErr;
  for (const c of ordered) {
    try {
      const res = await runProcess(c.cmd, [...c.prefix, ...args], opts);
      resolvedYtdlp = c;
      return res;
    } catch (e) {
      lastErr = e;
      if (isMissingBinaryError(e)) continue;
      throw e;
    }
  }
  throw lastErr || new Error("yt-dlp is not installed or not found in PATH.");
}

async function searchYouTube(query, limit = MAX_RESULTS) {
  const { stdout } = await runYtdlp([
    "--flat-playlist",
    "--dump-single-json",
    "--no-warnings",
    `ytsearch${Math.min(20, Math.max(1, limit))}:${query}`
  ], { timeoutMs: SEARCH_TIMEOUT_MS });

  let data;
  try { data = JSON.parse(stdout); }
  catch (_) { throw new Error("Could not read YouTube search results."); }

  return (data.entries || []).filter(Boolean).map((entry, i) => {
    const id = entry.id || "";
    const url = entry.url || (id ? `https://www.youtube.com/watch?v=${id}` : "");
    return {
      index: i + 1,
      id,
      title: String(entry.title || "Untitled").trim(),
      channel: String(entry.channel || entry.uploader || "Unknown").trim(),
      duration: Number(entry.duration) || 0,
      url
    };
  }).filter(item => item.url);
}

function findDownloadedMp3(dir, startedAt) {
  const files = fs.readdirSync(dir)
    .filter(name => name.toLowerCase().endsWith(".mp3"))
    .map(name => {
      const full = path.join(dir, name);
      const stat = fs.statSync(full);
      return { full, mtimeMs: stat.mtimeMs, size: stat.size };
    })
    .filter(f => f.mtimeMs >= startedAt - 2000 && f.size > 1024)
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  return files[0] ? files[0].full : null;
}

async function downloadMp3(url, titleHint) {
  ensureCacheDir();
  const safeName = cleanFilePart(titleHint);
  const outBase = path.join(CACHE_DIR, `sing3_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const outputTemplate = `${outBase}_%(id)s.%(ext)s`;
  const startedAt = Date.now();
  const ffmpeg = getFfmpegLocation();

  const args = [
    "--no-playlist",
    "-f", "bestaudio[ext=m4a]/bestaudio/best",
    "--extract-audio",
    "--audio-format", "mp3",
    "--audio-quality", "0",
    "--no-warnings",
    "--no-progress",
    "--newline",
    "--retries", "3",
    "--fragment-retries", "3",
    "--socket-timeout", "30",
    "--force-overwrites",
    "-o", outputTemplate,
    url
  ];
  if (ffmpeg && ffmpeg !== "ffmpeg") {
    try {
      if (fs.existsSync(ffmpeg)) {
        // yt-dlp accepts --ffmpeg-location as a directory or executable.
        const ffmpegLoc = fs.statSync(ffmpeg).isFile() ? path.dirname(ffmpeg) : ffmpeg;
        args.splice(args.indexOf(url), 0, "--ffmpeg-location", ffmpegLoc);
      }
    }
    catch (_) { /* fall back to ffmpeg from PATH */ }
  }

  await runYtdlp(args, { timeoutMs: DOWNLOAD_TIMEOUT_MS });

  const filePath = findDownloadedMp3(CACHE_DIR, startedAt);
  if (!filePath) throw new Error("MP3 file was not created.");
  const stat = fs.statSync(filePath);
  if (!stat.size || stat.size < 2048) throw new Error("Downloaded MP3 file is invalid.");
  return { filePath, size: stat.size, safeName };
}

function cleanupFile(filePath) {
  if (!filePath) return;
  setTimeout(() => {
    try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch (_) {}
  }, 15000);
}

module.exports = {
  config: {
    name: "sing3",
    aliases: ["s3", "ytmp3"],
    version: "2.1.0",
    author: "0xMr_King x ┃ Tanin Islam",
    countDown: 5,
    role: 0,
    shortDescription: { en: "Search YouTube and send the first result as MP3" },
    longDescription: { en: "Uses local yt-dlp and ffmpeg to download real MP3 audio from YouTube." },
    category: "media",
    guide: { en: "{pn} <song name | YouTube URL>" }
  },

  onStart: async function ({ api, event, args, message }) {
    const query = args.join(" ").trim();
    if (!query)
      return message.reply("Please provide a song name or YouTube URL. Example: (sing3 Kalyani");

    ensureCacheDir();
    react(api, "🎵", event.messageID);
    let filePath = null;

    try {
      let selected = null;
      const isUrl = /^https?:\/\//i.test(query);

      if (isUrl) {
        selected = { title: "YouTube audio", url: query, channel: "YouTube", duration: 0 };
      } else {
        const results = await searchYouTube(query, MAX_RESULTS);
        if (!results.length) {
          react(api, "❌", event.messageID);
          return message.reply("No YouTube results found. Try a different search.");
        }
        selected = results[0];
      }

      const downloaded = await downloadMp3(selected.url, selected.title || query);
      filePath = downloaded.filePath;

      await api.sendMessage({
        body: `🎵 ${selected.title || downloaded.safeName}\n${selected.channel ? `👤 ${selected.channel}` : ""}${selected.duration ? `\n⏱ ${formatDuration(selected.duration)}` : ""}\n📁 MP3 audio`,
        attachment: fs.createReadStream(filePath)
      }, event.threadID, event.messageID);

      react(api, "✅", event.messageID);
      cleanupFile(filePath);
    } catch (err) {
      console.error("sing3 error:", err && err.stack ? err.stack : err);
      react(api, "❌", event.messageID);
      if (filePath) cleanupFile(filePath);
      const reason = String(err && err.message || err || "Unknown error").slice(0, 300);
      const hint = isMissingBinaryError(err)
        ? "\nyt-dlp/ffmpeg is missing on this host. Install yt-dlp and ffmpeg, or set YTDLP_BIN/FFMPEG_PATH."
        : "";
      return message.reply(`Could not download MP3 audio.\n${reason}${hint}`);
    }
  }
};
