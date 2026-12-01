const axios = require("axios");
const fs = require("fs");
const path = require("path");

const mahmud = async () => require("./baseApiUrl.json").mahmud;

module.exports = {
        config: {
                name: "dog",
                aliases: ["kutta"],
                version: "1.7",
                author: "0xMr_King x ┃ Tanin Islam",
                countDown: 5,
                role: 0,
                description: {
                        bn: "প্রিয়জনের সাথে dog ইমেজ জেনারেট করুন",
                        en: "Generate a image with your dog one",
                        vi: "Tạo hình ảnh ôm nhau trên giường với người yêu"
                },
                category: "fun",
                guide: {
                        bn: '   {pn} @মেনশন: কাউকে মেনশন দিয়ে ব্যবহার করুন',
                        en: '   {pn} @mention: Mention someone to use',
                        vi: '   {pn} @mention: Đề cập đến ai đó để sử dụng'
                }
        },

        langs: {
                bn: {
                        noMention: "× বেবি, কাউকে তো মেনশন দাও",
                        success: "𝐇𝐞𝐫𝐞’𝐬 𝐲𝐨𝐮𝐫 𝐏𝐞𝐫𝐬𝐨𝐧𝐚𝐥 𝐃𝐨𝐠 𝐛𝐚𝐛𝐲 🐸",
                        error: "× Error: %1."
                },
                en: {
                        noMention: "× Baby, please mention someone!",
                        success: "𝐇𝐞𝐫𝐞’𝐬 𝐲𝐨𝐮𝐫 𝐏𝐞𝐫𝐬𝐨𝐧𝐚𝐥 𝐃𝐨𝐠 𝐛𝐚𝐛𝐲 🐸",
                        error: "× API error: %1."
                },
                vi: {
                        noMention: "× Cưng ơi, hãy đề cập đến ai đó",
                        success: "Ảnh của cưng đây",
                        error: "× Error: %1."
                }
        },

        onStart: async function ({ api, event, message, getLang }) {
                const authorName = "0xMr_King x ┃ Tanin Islam";
                if (this.config.author.trim() !== authorName) {
                        return api.sendMessage({ body: "You are not authorized to change the author name." }, event.threadID, event.messageID);
                }

                const mentions = ((Object.keys(event.mentions).length) ? Object.keys(event.mentions) : (event.messageReply && event.messageReply.senderID ? [event.messageReply.senderID] : []));
                if (mentions.length === 0) return message.reply(getLang("noMention"));

                const senderID = event.senderID;
                const targetID = mentions[0];
                const imgPath = path.join(__dirname, "cache", `dog_${senderID}_${targetID}.png`);
                if (!fs.existsSync(path.dirname(imgPath))) fs.mkdirSync(path.dirname(imgPath), { recursive: true });

                try {
                     
                        api.setMessageReaction("⏳", event.messageID, () => {}, true);
                        
                        const base = await mahmud();
                        const response = await axios.post(`${base}/api/dog`, 
                                { senderID, targetID }, 
                                { responseType: "arraybuffer" }
                        );

                        fs.writeFileSync(imgPath, Buffer.from(response.data, "binary"));

                        return message.reply({
                                body: getLang("success"),
                                attachment: fs.createReadStream(imgPath)
                        }, () => {
                                api.setMessageReaction("✅", event.messageID, () => {}, true);
                                if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
                        });

                } catch (err) {
                        console.error("dog Error:", err);
                        api.setMessageReaction("❌", event.messageID, () => {}, true);
                        if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
                        return message.reply(getLang("error", err.message));
                }
        }
};
