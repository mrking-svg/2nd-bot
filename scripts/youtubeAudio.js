'use strict';

// Local YouTube audio search + download for Bot1.
// No API server, no redirect, no third-party key. yt-dlp resolves the real
// googlevideo URL and writes the audio straight to a temp file.

const { execFile, spawn, spawnSync } = require('child_process');
const fs = require('fs-extra');
const os = require('os');
const path = require('path');
const { promisify } = require('util');
const { resolveFfmpeg } = require('../pinVideo.js');

const execFileAsync = promisify(execFile);
const ROOT = path.join(os.tmpdir(), 'bot1-ytmusic');
const MAX_SIZE = 25 * 1024 * 1024;
let YTDLP = "";

function usableBin(bin) {
	try {
		return spawnSync(bin, ['--version'], { timeout: 8000, stdio: 'ignore' }).status === 0;
	} catch (_) {
		return false;
	}
}

function ytDlpBin() {
	if (YTDLP) return YTDLP;
	const candidates = [
		process.env.YTDLP_BIN,
		'yt-dlp',
		'/data/data/com.termux/files/usr/bin/yt-dlp',
		'/usr/local/bin/yt-dlp',
		'/usr/bin/yt-dlp',
		path.join(os.homedir(), '.local/bin/yt-dlp'),
		path.join(__dirname, '..', 'node_modules', '.bin', 'yt-dlp')
	].filter(Boolean);
	for (const bin of candidates) {
		if (usableBin(bin)) {
			YTDLP = bin;
			return bin;
		}
	}
	throw new Error('yt-dlp binary pawa jay ni. Set YTDLP_BIN or install yt-dlp.');
}

function run(args, timeout = 90000) {
	const bin = ytDlpBin();
	return new Promise((resolve, reject) => {
		const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
		let stdout = '';
		let stderr = '';
		const timer = setTimeout(() => {
			try { child.kill('SIGKILL'); } catch (_) {}
			reject(new Error('yt-dlp timeout'));
		}, timeout);

		child.stdout.on('data', (c) => { stdout += c.toString(); });
		child.stderr.on('data', (c) => { stderr += c.toString(); });
		child.on('error', (err) => {
			clearTimeout(timer);
			reject(new Error(`Could not start yt-dlp (${bin}): ${err.message}`));
		});
		child.on('close', (code) => {
			clearTimeout(timer);
			if (code !== 0) {
				return reject(new Error(stderr.trim().split(/\r?\n/).filter(Boolean).slice(-2).join(' ') || `yt-dlp exited ${code}`));
			}
			resolve(stdout.trim());
		});
	});
}

async function tempDir() {
	const dir = path.join(ROOT, `${Date.now()}_${Math.random().toString(36).slice(2)}`);
	await fs.ensureDir(dir);
	return dir;
}

function compact(entry, index) {
	return {
		index: index || 0,
		id: entry.id || '',
		title: String(entry.title || '(untitled)'),
		channel: String(entry.channel || entry.uploader || 'YouTube').trim() || 'YouTube',
		duration: Number(entry.duration) || 0,
		url: entry.url || entry.webpage_url || `https://www.youtube.com/watch?v=${entry.id}`
	};
}

async function search(query, limit = 3) {
	const q = String(query || '').trim();
	if (!q) throw new Error('Search query dimu.');
	const raw = await run(['--flat-playlist', '--dump-single-json', '--no-warnings', `ytsearch${Math.min(5, Math.max(1, limit))}:${q}`]);
	let data;
	try {
		data = JSON.parse(raw);
	} catch (_) {
		throw new Error('YouTube search result parse hoy ni.');
	}
	return (data.entries || []).filter(Boolean).map(compact);
}

async function info(url) {
	const raw = await run(['--dump-single-json', '--no-playlist', '--skip-download', '--no-warnings', String(url)]);
	const data = JSON.parse(raw);
	return compact(data, 0);
}

async function downloadAudio(url) {
	const dir = await tempDir();
	const output = path.join(dir, 'audio.%(ext)s');
	try {
		await run([
			'--no-playlist',
			'-f', 'bestaudio[ext=m4a]/bestaudio/best',
			'--no-warnings',
			'--retries', '2',
			'--socket-timeout', '20',
			'-o', output,
			String(url)
		]);
	} catch (err) {
		await fs.remove(dir).catch(() => {});
		throw err;
	}

	const files = (await fs.readdir(dir)).filter((f) => /^audio\./i.test(f));
	if (!files.length) {
		await fs.remove(dir).catch(() => {});
		throw new Error('Kono audio file pawa jay ni.');
	}

	let file = path.join(dir, files[0]);
	let stat = await fs.stat(file);
	if (!stat.size) {
		await fs.remove(dir).catch(() => {});
		throw new Error('Downloaded audio empty.');
	}
	if (stat.size > MAX_SIZE) {
		await fs.remove(dir).catch(() => {});
		throw new Error('Audio file too large (25MB+)');
	}

	try {
		if (!/\.(m4a|mp3|aac|mp4)$/i.test(file)) {
			const converted = path.join(dir, 'audio.m4a');
			await execFileAsync(
				resolveFfmpeg(),
				['-y', '-loglevel', 'error', '-i', file, '-vn', '-c:a', 'aac', '-b:a', '128k', converted],
				{ timeout: 120000, maxBuffer: 1024 * 1024 }
			);
			await fs.remove(file).catch(() => {});
			file = converted;
			stat = await fs.stat(file);
			if (stat.size > MAX_SIZE) throw new Error('Audio file too large (25MB+)');
		}

		const finalFile = path.join(dir, `ytmusic_${Date.now()}.m4a`);
		if (path.resolve(file) !== path.resolve(finalFile)) {
			await fs.move(file, finalFile, { overwrite: true });
		}
		file = finalFile;

		const stream = fs.createReadStream(file);
		const cleanup = () => fs.remove(dir).catch(() => {});
		stream.once('close', cleanup);
		stream.once('error', cleanup);
		return stream;
	} catch (err) {
		await fs.remove(dir).catch(() => {});
		throw err;
	}
}

module.exports = { search, info, downloadAudio };
