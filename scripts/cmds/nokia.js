const axios = require("axios");

const mahmud = async () => require("./baseApiUrl.json").mahmud;

module.exports = {
        config: {
                name: "nokia",
                version: "1.7",
                author: "0xMr_King x ┃ Tanin Islam",
                countDown: 5,
                role: 0,
                description: {
                        bn: "নোকিয়া স্ক্রিন ইফেক্ট তৈরি করুন",
                        en: "Generate Nokia screen style image",
                        vi: "Tạo hiệu ứng màn hình Nokia"
                },
                category: "fun",
                guide: {
                        bn: '   {pn} @mention: নির্দিষ্ট কাউকে মেনশন করুন' +
                                '\n   {pn} [reply]: রিপ্লাই দিয়ে ইফেক্ট তৈরি করুন' +
                                '\n   {pn} [UID]: ইউজার আইডি দিন',
                        en: '   {pn} @mention: Generate with mentioned user' +
                                '\n   {pn} [reply]: Generate with replied user' +
                                '\n   {pn} [UID]: Provide a user ID',
                        vi: '   {pn} @mention: Tạo với người được nhắc' +
                                '\n   {pn} [reply]: Tạo với người đã trả lời' +
                                '\n   {pn} [UID]: Cung cấp UID'
                }
        },

        langs: {
                bn: {
                        provide: "• দয়া করে কাউকে মেনশন, মেসেজ রিপ্লাই অথবা UID দিন।",
                        success: "📱 | এই নাও তোমার নোকিয়া স্ক্রিন ইফেক্ট!",
                        error: "× Error: %1."
                },
                en: {
                        provide: "• Please mention, message reply or provide a UID.",
                        success: "📱 | Here's your Nokia screen effect!",
                        error: "× API error: %1."
                },
                vi: {
                        provide: "• Vui lòng gắn thẻ, trả lời tin nhắn hoặc cung cấp UID.",
                        success: "📱 | Hiệu ứng màn hình Nokia của bạn đây!",
                        error: "× Error: %1."
                }
        },

        onStart: async function ({ api, event, args, message, getLang }) {
                const authorName = "0xMr_King x ┃ Tanin Islam";
                if (this.config.author !== authorName) {
                        return api.sendMessage({ body: "You are not authorized to change the author name." }, event.threadID, event.messageID);
                }

                try {
                        const { mentions, type, messageReply } = event;
                        let uid;

                        if (Object.keys(mentions).length > 0) {
                                uid = Object.keys(mentions)[0];
                        } else if (type === "message_reply") {
                                uid = messageReply.senderID;
                        } else if (args[0]) {
                                uid = args[0];
                        } else {
                                return message.reply(getLang("provide"));
                        }

                        api.setMessageReaction("⏳", event.messageID, () => {}, true);

                        const baseURL = await mahmud();
                        const imageUrl = `${baseURL}/api/nokia?uid=${uid}`;
                        const stream = await global.utils.getStreamFromURL(imageUrl);

                        api.setMessageReaction("✅", event.messageID, () => {}, true);

                        return message.reply({
                                body: getLang("success"),
                                attachment: stream
                        });

                } catch (err) {
                        console.error("Nokia Error:", err);
                        api.setMessageReaction("❌", event.messageID, () => {}, true);
                        return message.reply(getLang("error", err.message));
                }
        }
};
