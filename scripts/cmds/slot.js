module.exports = {
  config: {
    name: "slot",
    version: "5.2.0",
    author: "0xMr_King x ┃ Tanin Islam",
    countDown: 8,
    role: 0,
    shortDescription: { en: "Slots with hidden counter, Big/Small Jackpots and win/loss stats" },
    category: "Game",
    guide: { en: "{pn} <amount> | reply or mention someone to track their stats\n{pn} stats — view your stats\n{pn} stats @user / reply — view another user's stats" }
  },

  onStart: async function ({ args, api, event, usersData, message }) {
    const { senderID } = event;
    if (usersData && typeof usersData.get === "function") global.dailyUsersData = usersData;

    const userData = await usersData.get(senderID);
    const money = userData.money || 0;
    const name = await usersData.getName(senderID);

    const targetID = resolveTargetID(event, senderID);
    const targetName = String(targetID) === String(senderID) ? name : await usersData.getName(targetID);

    // Stats-only mode
    if (/^(stats|info|record|history)$/i.test(args[0] || "")) {
      const targetData = String(targetID) === String(senderID) ? userData : await usersData.get(targetID);
      return message.reply({ body: statsMessage(targetName, targetData.slotStats) });
    }

    // 1. Economy Parsing
    const betInput = findBetInput(args);
    if (!betInput) return message.reply({ body: ">🎀 ( 𝐒𝐥𝐨𝐭 𝐌𝐚𝐜𝐡𝐢𝐧𝐞 )\n━━━━━━━━━━━━━━━━━━\n⚠️ | 𝐁𝐚𝐛𝐲, 𝐞𝐧𝐭𝐞𝐫 𝐚𝐧 𝐚𝐦𝐨𝐮𝐧𝐭! (𝐄𝐱: 𝟏𝐌)" });

    const betAmount = parseSmartAmount(betInput);

    // 2. Bet Limit Check
    const maxBet = 30000000;
    if (isNaN(betAmount) || betAmount <= 0) return message.reply({ body: "⚠️ | 𝐁𝐚𝐛𝐲, 𝐞𝐧𝐭𝐞𝐫 𝐚 𝐯𝐚𝐥𝐢𝐝 𝐚𝐦𝐨𝐮𝐧𝐭!" });
    if (betAmount > maxBet) return message.reply({ body: `❌ | 𝐁𝐚𝐛𝐲, 𝐭𝐡𝐞 𝐦𝐚𝐱𝐢𝐦𝐮𝐦 𝐬𝐥𝐨𝐭 𝐥𝐢𝐦𝐢𝐭 𝐢𝐬 $${formatNumber(maxBet)}!` });
    if (betAmount > money) return message.reply({ body: `❌ | 𝐁𝐚𝐛𝐲, 𝐲𝐨𝐮 𝐨𝐧𝐥𝐲 𝐡𝐚𝐯𝐞 $${formatNumber(money)}!` });

    // 3. Per-user quota: 40 spins, refreshed 5 hours after the first spin of the window.
    const quota = global.utils.playQuotaStatus(userData.slotLimit);
    if (!quota.allowed) {
      const wait = global.utils.formatDuration(Math.ceil((quota.resetAt - Date.now()) / 1000));
      return message.reply({ body: ">🎀 ( 𝐋𝐢𝐦𝐢𝐭 𝐑𝐞𝐚𝐜𝐡𝐞𝐝 )\n━━━━━━━━━━━━━━━━━━\n🚫 | 𝐁𝐚𝐛𝐲, 𝐲𝐨𝐮 𝐡𝐚𝐯𝐞 𝐟𝐢𝐧𝐢𝐬𝐡𝐞𝐝 𝐲𝐨𝐮𝐫 𝟒𝟎 𝐬𝐩𝐢𝐧𝐬!\n⏳ | 𝐂𝐨𝐦𝐞 𝐛𝐚𝐜𝐤 𝐚𝐟𝐭𝐞𝐫 " + wait + "." });
    }

    // 4. Advanced Slot Logic (Win 23%, Loss 77%)
    const rng = Math.random();
    const slots = ["🍒", "💎", "⭐", "💰", "🍀"];
    let s1, s2, s3;
    let gameResult = "loss";
    let multiplier = 0;

    if (rng < 0.01) {
      gameResult = "big_jackpot";
      s1 = s2 = s3 = "👑";
      multiplier = 5;
    }
    else if (rng < 0.23) {
      gameResult = "small_jackpot";
      const winSymbol = slots[Math.floor(Math.random() * slots.length)];
      s1 = s2 = s3 = winSymbol;
      multiplier = 3;
    }
    else {
      gameResult = "loss";
      s1 = slots[Math.floor(Math.random() * slots.length)];
      s2 = slots[Math.floor(Math.random() * slots.length)];
      s3 = slots[Math.floor(Math.random() * slots.length)];
      if (s1 === s2 && s2 === s3) s3 = "💔";
    }

    // 5. Balance calculation
    const won = gameResult !== "loss";
    const balanceChange = won ? betAmount * (multiplier - 1) : -betAmount;

    // 6. Update balance and per-user stats for the tracked target
    const targetData = String(targetID) === String(senderID) ? userData : await usersData.get(targetID);
    const stats = updateStats(targetData.slotStats, won, won ? balanceChange : 0, won ? 0 : betAmount);

    if (String(targetID) === String(senderID)) {
      await usersData.set(senderID, {
        money: money + balanceChange,
        slotLimit: quota.nextQuota,
        slotStats: stats
      });
    }
    else {
      await usersData.set(senderID, { money: money + balanceChange, slotLimit: quota.nextQuota });
      await usersData.set(targetID, { slotStats: stats });
    }

    const header = `>🎀 (  ${name} )\n━━━━━━━━━━━━━━━━━━\n`;
    const footer = `\n━━━━━━━━━━━━━━━━━━\n🎟️ | 𝐒𝐩𝐢𝐧𝐬: ${quota.nextQuota.count}/𝟒𝟎\n${statsLine(targetName, stats)}\n• 𝐄𝐧𝐣𝐨𝐲 𝐛𝐛𝐲🐉 [ 💛 | 💛 | 💛 ]`;

    if (gameResult === "big_jackpot") {
      return message.reply({ body: `${header}🔥 | 𝐁𝐈𝐆 𝐉𝐀𝐂𝐊𝐏𝐎𝐓!!! 🎉\n💰 | 𝐘𝐨𝐮 𝐰𝐨𝐧: $${formatNumber(betAmount * multiplier)} (5x)\n🎰 | [ ${s1} | ${s2} | ${s3} ]${footer}` });
    } else if (gameResult === "small_jackpot") {
      return message.reply({ body: `${header}🏆 | 𝐒𝐌𝐀𝐋𝐋 𝐉𝐀𝐂𝐊𝐏𝐎𝐓! ✨\n💰 | 𝐘𝐨𝐮 𝐰𝐨𝐧: $${formatNumber(betAmount * multiplier)} (3x)\n🎰 | [ ${s1} | ${s2} | ${s3} ]${footer}` });
    } else {
      return message.reply({ body: `${header}💀 | 𝐘𝐨𝐮 𝐛𝐞𝐭: $${formatNumber(betAmount)}\n❌ | 𝐘𝐨𝐮 𝐥𝐨𝐬𝐭 everything!${footer}\n🎰 | [ ${s1} | ${s2} | ${s3} ]` });
    }
  }
};

function resolveTargetID(event, senderID) {
  const mentions = event && event.mentions && typeof event.mentions === "object" ? event.mentions : {};
  const mentionID = Object.keys(mentions)[0];
  const replyID = event && event.messageReply && event.messageReply.senderID;
  return String(replyID || mentionID || senderID);
}

function findBetInput(args) {
  if (!Array.isArray(args)) return null;
  const bet = args.find(arg => /^\d+(?:\.\d+)?[kmbt]?$/i.test(String(arg).replace(/,/g, "")));
  return bet || args[0];
}

function updateStats(previous, won, wonAmount, lostAmount) {
  const stats = {
    wins: Number(previous && previous.wins) || 0,
    losses: Number(previous && previous.losses) || 0,
    totalWon: Number(previous && previous.totalWon) || 0,
    totalLost: Number(previous && previous.totalLost) || 0
  };
  if (won) {
    stats.wins += 1;
    stats.totalWon += wonAmount;
  }
  else {
    stats.losses += 1;
    stats.totalLost += lostAmount;
  }
  return stats;
}

function statsLine(name, stats) {
  const s = stats || {};
  return `📊 | 𝐒𝐭𝐚𝐭𝐬 (${name}): 𝐖𝐢𝐧𝐬 ${Number(s.wins) || 0} | 𝐋𝐨𝐬𝐬𝐞𝐬 ${Number(s.losses) || 0}\n💰 | 𝐓𝐨𝐭𝐚𝐥 𝐖𝐨𝐧: $${formatNumber(Number(s.totalWon) || 0)} | 𝐓𝐨𝐭𝐚𝐥 𝐋𝐨𝐬𝐭: $${formatNumber(Number(s.totalLost) || 0)}`;
}

function statsMessage(name, stats) {
  const s = stats || {};
  return `>🎀 ( 𝐒𝐥𝐨𝐭 𝐒𝐭𝐚𝐭𝐬 )\n━━━━━━━━━━━━━━━━━━\n👤 | 𝐔𝐬𝐞𝐫: ${name}\n🏆 | 𝐖𝐢𝐧𝐬: ${Number(s.wins) || 0}\n💀 | 𝐋𝐨𝐬𝐬𝐞𝐬: ${Number(s.losses) || 0}\n💰 | 𝐓𝐨𝐭𝐚𝐥 𝐖𝐨𝐧: $${formatNumber(Number(s.totalWon) || 0)}\n💸 | 𝐓𝐨𝐭𝐚𝐥 𝐋𝐨𝐬𝐭: $${formatNumber(Number(s.totalLost) || 0)}\n━━━━━━━━━━━━━━━━━━`;
}

function parseSmartAmount(str) {
  if (typeof str !== "string") return parseFloat(str);
  const units = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 };
  const match = str.toLowerCase().replace(/,/g, "").match(/^(\d+(?:\.\d+)?)([kmbt]?)$/);
  if (!match) return parseFloat(str);
  return parseFloat(match[1]) * (units[match[2]] || 1);
}

function formatNumber(num) {
  num = Number(num) || 0;
  if (num >= 1e12) return (num / 1e12).toFixed(2) + "T";
  if (num >= 1e9) return (num / 1e9).toFixed(2) + "B";
  if (num >= 1e6) return (num / 1e6).toFixed(2) + "M";
  if (num >= 1e3) return (num / 1e3).toFixed(2) + "K";
  return num.toLocaleString();
}
