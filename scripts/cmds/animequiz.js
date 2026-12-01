const axios = require('axios');

// The handler passes { api, event, message, ... } but NEVER a `reply` function.
// Never rely on a `reply` parameter. Send via `message.reply` when available,
// otherwise fall back to `api.sendMessage` directly.
function sendMessage(api, event, message, text) {
  const content = String(text == null ? "" : text);
  if (message && typeof message.reply === "function") {
    return message.reply(content);
  }
  if (message && typeof message.send === "function") {
    return message.send(content);
  }
  if (api && typeof api.sendMessage === "function") {
    return api.sendMessage(content, event.threadID, event.messageID);
  }
  return Promise.resolve();
}

module.exports = {
  config: {
    name: "animequiz",
    aliases: ["aniqz"],
    version: "2.1.0",
    author: "0xMr_King x ┃ Tanin Islam",
    countDown: 7,
    role: 0,
    shortDescription: "Play Anime Quiz to earn rewards",
    longDescription: "Fetch anime quiz from Vercel API and answer to win 10k coins",
    category: "game",
    guide: "{pn}"
  },

  onStart: async function ({ api, event, message }) {
    const reply = (text) => sendMessage(api, event, message, text);
    try {
      const res = await axios.get('https://aliya-game.vercel.app/api/game/animequiz/random');

      if (!res.data || !res.data.success || !res.data.data) {
        return reply("⚠️ Could not fetch a quiz right now. Try another game!");
      }

      const quiz = res.data.data;
      const mediaUrl = quiz.activeMedia || (quiz.media && (quiz.media.imgur || quiz.media.drive));

      let msg = "✨ ─── [ ANIME QUIZ ] ─── ✨\n\n";
      msg += `❓ Question: ${quiz.title}\n\n`;

      const labels = ["A", "B", "C", "D"];
      (quiz.options || []).forEach((opt, idx) => {
        msg += `[ ${labels[idx] || idx} ] ${opt}\n`;
      });

      const rewardText = global.utils && global.utils.formatCompact ? global.utils.formatCompact(10000) : "10,000";
      msg += `\n🎁 Reward: $${rewardText}\n`;
      msg += "⏱️ Reply with option (A/B/C/D or 1/2/3/4)";

      const replyData = {
        commandName: this.config.name,
        messageID: null,
        author: event.senderID,
        correctIndex: quiz.correctIndex,
        options: quiz.options || [],
        answered: false
      };

      if (mediaUrl) {
        try {
          const stream = (await axios.get(mediaUrl, { responseType: 'stream', timeout: 5000 })).data;
          const info = await api.sendMessage({ body: msg, attachment: stream }, event.threadID, event.messageID);
          replyData.messageID = info.messageID;
          global.GoatBot.onReply.set(info.messageID, replyData);
          return;
        } catch (e) {
          if (quiz.media && quiz.media.drive && mediaUrl !== quiz.media.drive) {
            try {
              const driveStream = (await axios.get(quiz.media.drive, { responseType: 'stream', timeout: 5000 })).data;
              const info = await api.sendMessage({ body: msg, attachment: driveStream }, event.threadID, event.messageID);
              replyData.messageID = info.messageID;
              global.GoatBot.onReply.set(info.messageID, replyData);
              return;
            } catch (err) { /* fall through to plain message */ }
          }
        }
      }

      const info = await api.sendMessage(msg, event.threadID, event.messageID);
      replyData.messageID = info.messageID;
      global.GoatBot.onReply.set(info.messageID, replyData);

    } catch (err) {
      return reply("❌ Game server offline or connection error!");
    }
  },

  onReply: async function ({ api, event, Reply, Users, message }) {
    const reply = (text) => sendMessage(api, event, message, text);
    if (!Reply || event.senderID !== Reply.author) return;

    if (Reply.answered) {
      return reply("⚠️ You already answered this one!");
    }

    const input = String(event.body || "").trim().toUpperCase();
    let userAns = -1;

    if (["A", "1"].includes(input)) userAns = 0;
    else if (["B", "2"].includes(input)) userAns = 1;
    else if (["C", "3"].includes(input)) userAns = 2;
    else if (["D", "4"].includes(input)) userAns = 3;

    if (userAns === -1) {
      return reply("⚠️ Valid option choose koro: A, B, C, D ba 1, 2, 3, 4");
    }

    Reply.answered = true;
    if (global.GoatBot && global.GoatBot.onReply) global.GoatBot.onReply.delete(Reply.messageID);

    const labels = ["A", "B", "C", "D"];
    const options = Reply.options || [];
    const correctAnsText = options[Reply.correctIndex] || "N/A";
    const correctLabel = labels[Reply.correctIndex] || String(Reply.correctIndex);

    if (userAns === Reply.correctIndex) {
      const reward = 10000;
      if (Users && typeof Users.increaseMoney === "function") await Users.increaseMoney(event.senderID, reward);
      const prizeText = global.utils && global.utils.formatCompact ? global.utils.formatCompact(reward) : reward.toLocaleString();
      return reply(`🎉 CONGRATULATIONS!\n\nYour answer is correct!\n💰 Prize Received: $${prizeText}`);
    } else {
      const stylishAns = `❮ ${correctLabel} ❯  ❯❯ ${correctAnsText.toUpperCase()} ❮❮`;
      return reply(`❌ WRONG ANSWER!\n\n💰 Added Balance: $0\n\n📌 Correct Answer: ${stylishAns}`);
    }
  }
};
