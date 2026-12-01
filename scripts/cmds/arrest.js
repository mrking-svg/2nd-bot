const axios = require("axios");

const mahmud = async () => require("./baseApiUrl.json").mahmud;

module.exports = {
        config: {
                name: "arrest",
                aliases: ["arrestuser"],
                version: "3.7",
                author: "0xMr_King x ┃ Tanin Islam",
                countDown: 10,
                role: 0,
                description: {
                        en: "Give someone an arrest effect",
                        vi: "Tạo hiệu ứng arrest cho ai đó"
                },
                category: "fun",
                guide: {
                        en: '   {pn} <@tag>: Give arrest effect by tagging'
                                + '\n   {pn} <uid>: Create effect using UID'
                                + '\n   (Or use by replying to a message)',
                        vi: '   {pn} <@tag>: Tạo hiệu ứng arrest bằng cách gắn thẻ'
                                + '\n   {pn} <uid>: Tạo hiệu ứng bằng UID'
                                + '\n   (Hoặc phản hồi tin nhắn)'
                }
        },

        langs: {
                en: {
                        noTarget: "× Baby, mention, reply, or provide UID of the target.",
                        success: "Baby, it’s just for fun. Don’t take it seriously.\n• 𝐄𝐟𝐟𝐞𝐜𝐭: Arrest\n• 𝐓𝐚𝐫𝐠𝐞𝐭: %1",
                        error: "API error: %1."
                },
                vi: {
                        noTarget: "× Cưng ơi, hãy gắn thẻ, phản hồi hoặc cung cấp UID mục tiêu.",
                        success: "Baby, it’s just for fun. Don’t take it seriously.\n• 𝐄𝐟𝐟𝐞𝐜𝐭: 𝐀𝐫𝐫𝐞𝐬𝐭\n• 𝐓𝐚𝐫𝐠𝐞𝐭: %1",
                        error: "API error: %1."
                }
        },

        onStart: async function ({ api, event, args, message, getLang }) {
                const authorName = "0xMr_King x ┃ Tanin Islam";
                if (this.config.author !== authorName) {
                        return api.sendMessage({ body: "You are not authorized to change the author name." }, event.threadID, event.messageID);
                }

                const { senderID, mentions, messageReply, messageID } = event;
                let id2;
                let targetName = "";

                if (messageReply) {
                        id2 = messageReply.senderID;
                } else if (Object.keys(mentions).length > 0) {
                        id2 = Object.keys(mentions)[0];
                } else if (args[0] && !isNaN(args[0])) {
                        id2 = args[0];
                } else {
                        id2 = null;
                }

                if (!id2) return message.reply(getLang("noTarget"));

                try {
                        const userInfo = await api.getUserInfo(id2);
                        if (userInfo && userInfo[id2]) {
                                targetName = userInfo[id2].name || userInfo[id2].firstName || "User";
                        } else {
                                targetName = "User";
                        }
                } catch (e) {
                        targetName = "User";
                }

                api.setMessageReaction("⏳", messageID, () => { }, true);

                try {
                        const response = await axios.get(`${await mahmud()}/api/fun?type=arrest&user=${senderID}&user2=${id2}`);
                        const stream = await global.utils.getStreamFromURL(response.config.url);

                        api.setMessageReaction("🪽", messageID, () => { }, true);

                        return message.reply({
                                body: getLang("success", targetName),
                                attachment: stream
                        });

                } catch (err) {
                        console.error("error:", err);
                        return message.reply(getLang("error", err.message));
                }
        }
};
