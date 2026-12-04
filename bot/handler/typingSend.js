'use strict';

// Wrap api.sendMessage so EVERY response - text, image, video, audio/mp3,
// sticker, file - shows the typing indicator until the send actually finishes.
// This also covers commands that call api.sendMessage directly instead of the
// message.reply() helper.

const typing = require("./typingIndicator.js");

function withStop(promise, stop) {
	if (!promise || typeof promise.then !== "function") {
		stop();
		return promise;
	}
	return promise.then(
		value => { stop(); return value; },
		err => { stop(); throw err; }
	);
}

function wrap(api) {
	if (!api || typeof api.sendMessage !== "function" || api.__typingSendWrapped) return api;
	const original = api.sendMessage.bind(api);
	api.__typingSendWrapped = true;

	// A burst of replies is what triggers Facebook's 1357001 rate limit.
	// Reserve a slot for every outgoing message so concurrent commands cannot
	// fire at the same second. The queue is in-process and only delays sends.
	const SEND_GAP_MS = Math.max(1000, Number(process.env.ALIYA_SEND_GAP_MS) || 3000);
	// Do not let a busy group build an unlimited reply queue. A 60s backlog is
	// already 30 messages; beyond that the reply is dropped so the account is
	// not hammered and the process cannot run out of memory.
	const MAX_BACKLOG_MS = 60000;
	function reserveSendSlot() {
		const now = Date.now();
		const at = Math.max(now, Number(global.__aliyaNextSendAt) || 0);
		if (at - now > MAX_BACKLOG_MS) return -1;
		global.__aliyaNextSendAt = at + SEND_GAP_MS;
		return at - now;
	}

	api.sendMessage = function (form, threadID, ...rest) {
		// Facebook answered 1357001 ("temporarily blocked from sending").
		// Keep the listener and the bot online, but do not keep hitting
		// the send endpoint until the pause expires.
		const blockedUntil = Number(global.__aliyaSendBlockedUntil || 0);
		if (blockedUntil > Date.now()) {
			const err = new Error(`Facebook temporarily blocked sending. Paused for another ${Math.ceil((blockedUntil - Date.now()) / 60000)} min.`);
			err.code = "ALIYA_SEND_BLOCKED";
			if (global.__aliyaSendBlockWarnedUntil !== blockedUntil) {
				global.__aliyaSendBlockWarnedUntil = blockedUntil;
				console.warn("[ALIYA] Outgoing message suppressed: " + err.message);
			}
			if (typeof rest[0] === "function") {
				try { rest[0](err); } catch (_e) { /* caller callback must not break the bot */ }
				return;
			}
			return Promise.reject(err);
		}

		const delay = reserveSendSlot();
		if (delay < 0) {
			const err = new Error("Send queue is full; dropping this reply to protect the account from a Facebook block.");
			err.code = "ALIYA_SEND_QUEUE_FULL";
			console.warn("[ALIYA] " + err.message);
			if (typeof rest[0] === "function") {
				try { rest[0](err); } catch (_e) { /* ignore */ }
				return;
			}
			return Promise.reject(err);
		}

		// Keep the exact original argument shape so reply IDs and isGroup still work.
		if (!typing.isEnabled("send") || !threadID || typeof threadID === "function") {
			if (delay <= 0) return original(form, threadID, ...rest);
			if (typeof rest[0] === "function") {
				const callback = rest[0];
				setTimeout(() => {
					try { original(form, threadID, callback, ...rest.slice(1)); }
					catch (err) { try { callback(err); } catch (_e) { /* ignore */ } }
				}, delay);
				return;
			}
			return new Promise((resolve, reject) => {
				setTimeout(() => {
					try { Promise.resolve(original(form, threadID, ...rest)).then(resolve, reject); }
					catch (err) { reject(err); }
				}, delay);
			});
		}

		const handle = typing.start(api, threadID, "send");
		let stopped = false;
		function stop() {
			if (stopped) return;
			stopped = true;
			try { typing.stopThread(threadID); } catch (_e) { /* ignore */ }
			try { handle.stop(); } catch (_e) { /* ignore */ }
		}

		if (typeof rest[0] === "function") {
			const callback = rest[0];
			const done = (err, info) => {
				stop();
				try { callback(err, info); } catch (_e) { /* caller callback must not break send */ }
			};
			const run = () => original(form, threadID, done, ...rest.slice(1));
			if (delay > 0) {
				setTimeout(() => {
					try { run(); }
					catch (err) { stop(); try { callback(err); } catch (_e) { /* ignore */ } }
				}, delay);
				return;
			}
			try { return run(); }
			catch (err) { stop(); throw err; }
		}

		const run = () => withStop(original(form, threadID, ...rest), stop);
		if (delay > 0) {
			return new Promise((resolve, reject) => {
				setTimeout(() => {
					try { run().then(resolve, reject); }
					catch (err) { stop(); reject(err); }
				}, delay);
			});
		}
		try { return run(); }
		catch (err) { stop(); throw err; }
	};

	// Reactions are a second GraphQL send. Commands react on nearly every
	// message, so leaving them unthrottled doubled the request rate that
	// triggers 1357001. Gate them with the same block and a light gap.
	if (typeof api.setMessageReaction === "function" && !api.__aliyaReactionWrapped) {
		const originalReact = api.setMessageReaction.bind(api);
		api.__aliyaReactionWrapped = true;
		const REACTION_GAP_MS = Math.max(300, Number(process.env.ALIYA_REACTION_GAP_MS) || 1200);
		api.setMessageReaction = function (emoji, messageID, callback, forceCustom) {
			const blockedUntil = Number(global.__aliyaSendBlockedUntil || 0);
			if (blockedUntil > Date.now()) {
				if (typeof callback === "function") {
					try { callback(new Error("Facebook temporarily blocked sending.")); } catch (_e) { /* ignore */ }
				}
				return;
			}
			const now = Date.now();
			const at = Math.max(now, Number(global.__aliyaNextReactionAt) || 0);
			global.__aliyaNextReactionAt = at + REACTION_GAP_MS;
			const delay = at - now;
			if (delay <= 0) return originalReact(emoji, messageID, callback, forceCustom);
			if (typeof callback === "function") {
				setTimeout(() => {
					try { originalReact(emoji, messageID, callback, forceCustom); }
					catch (err) { try { callback(err); } catch (_e) { /* ignore */ } }
				}, delay);
				return;
			}
			return new Promise((resolve, reject) => {
				setTimeout(() => {
					try { Promise.resolve(originalReact(emoji, messageID, undefined, forceCustom)).then(resolve, reject); }
					catch (err) { reject(err); }
				}, delay);
			});
		};
	}

	return api;
}

module.exports = { wrap };
