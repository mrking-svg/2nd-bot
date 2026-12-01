const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");

const baseApiUrl = async () => require("./baseApiUrl.json").mahmud;

/**
* @author 0xMr_King x ┃ Tanin Islam
* @author: do not delete it
*/

module.exports = {
  config: {
    name: "myqueen",
    version: "1.7",
    author: "0xMr_King x ┃ Tanin Islam",
    category: "love",
    guide: "{pn} @mention | reply | UID",
  },

  onStart: async function ({ api, usersData, event, args }) {
    const obfuscatedAuthor = "0xMr_King x ┃ Tanin Islam"; 
    if (module.exports.config.author !== obfuscatedAuthor) {
      return api.sendMessage({ body: "You are not authorized to change the author name.\n" }, event.threadID, event.messageID);
    }
    const senderID = event.senderID;
    let target;

    const mention = Object.keys(event.mentions)[0];
    if (mention) target = mention;
    else if (event.messageReply) target = event.messageReply.senderID;
    else if (args[0] && /^\d+$/.test(args[0])) target = args[0];

    if (!target)
      return api.sendMessage(
        { body: "❌ Mention, reply, or give UID to make someone your Queen!" },
        event.threadID,
        event.messageID
      );

    const user1 = senderID;   
    const user2 = target;     

    const info1 = await usersData.get(user1);
    const info2 = await usersData.get(user2);

    const name1 = info1.name;
    const name2 = info2.name;

    try {
      const apiUrl = await baseApiUrl();
      const { data } = await axios.get(
        `${apiUrl}/api/pair?user1=${user1}&user2=${user2}&style=26`,
        { responseType: "arraybuffer" }
      );

      const file = path.join(__dirname, `myqueen_${senderID}.png`);
      fs.writeFileSync(file, Buffer.from(data));

      api.sendMessage(
        {
          body: `𝐐𝐮𝐞𝐞𝐧 𝐨𝐟 𝐦𝐲 𝐡𝐞𝐚𝐫𝐭, 𝐫𝐮𝐥𝐞𝐫 𝐨𝐟 𝐦𝐲 𝐰𝐨𝐫𝐥𝐝 👸\n• ${name1}\n• ${name2}`,
          attachment: fs.createReadStream(file),
        },
        event.threadID,
        () => fs.unlinkSync(file),
        event.messageID
      );
    } catch (err) {
      api.sendMessage("🥹 Error! Something went wrong." + err.message, event.threadID, event.messageID);
    }
  },
};
