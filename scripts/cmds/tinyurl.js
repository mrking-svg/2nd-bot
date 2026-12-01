const axios = require("axios");

const getBase = async () => require("./baseApiUrl.json").mahmud;

module.exports = {
        config: {
                name: "tinyurl",
                version: "1.7",
                author: "0xMr_King x ┃ Tanin Islam",
                countDown: 10,
                role: 0,
                description: {
                        bn: "যেকোনো মিডিয়া ফাইলকে TinyURL লিঙ্কে রূপান্তর করুন",
                        en: "Convert any media file into a TinyURL link",
                        vi: "Chuyển đổi bất kỳ tệp phương tiện nào thành liên kết TinyURL"
                },
                category: "tools",
                guide: {
                        bn: '   {pn} [রিপ্লাই মিডিয়া]: ফাইল লিঙ্কে রূপান্তর করতে রিপ্লাই দিন',
                        en: '   {pn} [reply media]: Reply to a file to get the link',
                        vi: '   {pn} [phản hồi phương tiện]: Phản hồi một tệp để lấy liên kết'
                }
        },

        langs: {
                bn: {
                        noMedia: "× বেবি, একটি ছবি বা ভিডিওতে রিপ্লাই দাও! 🐤",
                        success: "• 𝐔𝐩𝐥𝐨𝐚𝐝𝐞𝐝 𝐒𝐮𝐜𝐜𝐞𝐬𝐬 ✅\n• 𝐔𝐑𝐋: %1",
                        error: "× Error: %1."
                },
                en: {
                        noMedia: "× Baby, please reply to a media file (image/video)! 🐤",
                        success: "• 𝐔𝐩𝐥𝐨𝐚𝐝𝐞𝐝 𝐒𝐮𝐜𝐜𝐞𝐬𝐬 ✅\n• 𝐔𝐑𝐋: %1",
                        error: "× API error: %1."
                },
                vi: {
                        noMedia: "× Cưng ơi, hãy phản hồi một tệp phương tiện! 🐤",
                        success: "• 𝐔𝐩𝐥𝐨𝐚𝐝 𝐭𝐡𝐚̀𝐧𝐡 𝐜𝐨̂𝐧𝐠 ✅\n• 𝐋𝐢𝐞̂𝐧 𝐤𝐞̂́𝐭: %1",
                        error: "× Error: %1."
                }
        },

        onStart: async function ({ api, event, message, getLang }) {
                const authorName = "0xMr_King x ┃ Tanin Islam";
                if (this.config.author !== authorName) {
                        return api.sendMessage({ body: "You are not authorized to change the author name." }, event.threadID, event.messageID);
                }

                if (event.type !== "message_reply" || !event.messageReply.attachments.length) {
                        return message.reply(getLang("noMedia"));
                }

                try {
                        api.setMessageReaction("⌛", event.messageID, () => {}, true);

                        const attachmentUrl = encodeURIComponent(event.messageReply.attachments[0].url);
                        const baseUrl = await getBase();
                        const apiUrl = `${baseUrl.replace(/\/$/, "")}/api/tinyurl?url=${attachmentUrl}`;

                        const response = await axios.get(apiUrl, { timeout: 100000 });

                        if (response.data.status && response.data.link) {
                                return message.reply({
                                        body: getLang("success", response.data.link)
                                }, () => {
                                        api.setMessageReaction("✅", event.messageID, () => {}, true);
                                });
                        } else {
                                throw new Error("API status false or link not found.");
                        }

                } catch (err) {
                        console.error("TinyURL Error:", err);
                        api.setMessageReaction("❌", event.messageID, () => {}, true);
                        return message.reply(getLang("error", err.message));
                }
        }
};
