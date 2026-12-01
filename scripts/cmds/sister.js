const fs = require("fs");
const axios = require("axios");
const path = require("path");

const baseApiUrl = async () => require("./baseApiUrl.json").mahmud;

module.exports = {
        config: {
                name: "sister",
                aliases: ["sis", "বোন"],
                version: "1.7",
                author: "0xMr_King x ┃ Tanin Islam",
                countDown: 5,
                role: 0,
                description: {
                        bn: "বোন-ভাইয়ের মিষ্টি সম্পর্কের একটি ছবি তৈরি করুন",
                        en: "Create a sweet sister-brother relationship image",
                        vi: "Tạo hình ảnh tình cảm chị em ngọt ngào"
                },
                category: "love",
                guide: {
                        bn: '   {pn} <@tag/reply>: কাউকে ট্যাগ অথবা রিপ্লাই দিন',
                        en: '   {pn} <@tag/reply>: Tag or reply to someone',
                        vi: '   {pn} <@tag/reply>: Gắn thẻ hoặc phản hồi ai đó'
                }
        },

        langs: {
                bn: {
                        noTarget: "× বেবি, একজনকে ট্যাগ করো অথবা রিপ্লাই দাও! 🎀",
                        wait: "⌛ তোমার ছবিটি তৈরি করছি... একটু অপেক্ষা করো বেবি! <😘",
                        success: "𝐋𝐢𝐟𝐞'𝐬 𝐛𝐞𝐭𝐭𝐞𝐫 𝐰𝐢𝐭𝐡 𝐚 𝐒𝐢𝐬𝐭𝐞𝐫 𝐛𝐲 𝐲𝐨𝐮𝐫 𝐬𝐢𝐝𝐞 🎀",
                        error: "× Error: %1."
                },
                en: {
                        noTarget: "× Baby, please tag or reply to someone! 🎀",
                        wait: "⌛ Generating your image... Please wait a moment baby! <😘",
                        success: "𝐋𝐢𝐟𝐞'𝐬 𝐛𝐞𝐭𝐭𝐞𝐫 𝐰𝐢𝐭𝐡 𝐚 𝐒𝐢𝐬𝐭𝐞𝐫 𝐛𝐲 𝐲𝐨𝐮𝐫 𝐬𝐢𝐝𝐞 🎀",
                        error: "× API error: %1."
                },
                vi: {
                        noTarget: "× Cưng ơi, hãy gắn thẻ hoặc phản hồi ai đó! 🎀",
                        wait: "⌛ Đang tạo hình ảnh cho cưng... Chờ chút nhé! <😘",
                        success: "𝐂𝐮𝐨̣̂𝐜 𝐬𝐨̂́𝐧𝐠 𝐭𝐨̂́𝐭 đ𝐞̣𝐩 𝐡𝐨̛𝐧 𝐤𝐡𝐢 𝐜𝐨́ 𝐜𝐡𝐢̣ 𝐞𝐦 𝐛𝐞̂𝐧 𝐜𝐚̣𝐧𝐡 🎀",
                        error: "× Error: %1."
                }
        },

        onStart: async function ({ api, event, args, message, getLang }) {
                const authorName = "0xMr_King x ┃ Tanin Islam";
                if (this.config.author !== authorName) {
                        return api.sendMessage({ body: "You are not authorized to change the author name." }, event.threadID, event.messageID);
                }

                const mention = Object.keys(event.mentions)[0] || (event.messageReply && event.messageReply.senderID);
                if (!mention) return message.reply(getLang("noTarget"));

                const user1 = event.senderID;
                const user2 = mention;
                const cacheDir = path.join(__dirname, "cache");
                if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir);
                const imgPath = path.join(cacheDir, `sister_${user1}_${user2}.png`);

                try {
                        api.setMessageReaction("🎀", event.messageID, () => {}, true);
                        const waitMsg = await message.reply(getLang("wait"));

                        const baseUrl = await baseApiUrl();
                        const apiUrl = `${baseUrl}/api/bro&sis?user1=${user1}&user2=${user2}&style=1`;

                        const response = await axios.get(apiUrl, { responseType: "arraybuffer" });
                        fs.writeFileSync(imgPath, Buffer.from(response.data));

                        if (waitMsg?.messageID) api.unsendMessage(waitMsg.messageID);

                        return message.reply({
                                body: getLang("success"),
                                attachment: fs.createReadStream(imgPath)
                        }, () => {
                                api.setMessageReaction("✅", event.messageID, () => {}, true);
                                if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
                        });

                } catch (err) {
                        console.error("Sister Error:", err);
                        api.setMessageReaction("❌", event.messageID, () => {}, true);
                        if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
                        return message.reply(getLang("error", err.message));
                }
        }
};
