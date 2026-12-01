const axios = require("axios");

const mahmud = async () => require("./baseApiUrl.json").mahmud;

module.exports = {
        config: {
                name: "animeinfo",
                aliases: ["aniinfo-base"],
                version: "1.7",
                author: "0xMr_King x ┃ Tanin Islam",
                countDown: 5,
                role: 0,
                description: {
                        bn: "যেকোনো এনিমে সম্পর্কে বিস্তারিত তথ্য জানুন",
                        en: "Get detailed information about any anime",
                        vi: "Lấy thông tin chi tiết về bất kỳ bộ anime nào"
                },
                category: "anime",
                guide: {
                        bn: '   {pn} <এনিমে নাম>: বিস্তারিত জানতে নাম লিখুন',
                        en: '   {pn} <anime name>: Provide the anime name to get details',
                        vi: '   {pn} <tên anime>: Cung cấp tên anime để lấy chi tiết'
                }
        },

        langs: {
                bn: {
                        noInput: "⚠️ বেবি, একটি এনিমে এর নাম তো দাও!",
                        notFound: "❌ দুঃখিত বেবি, এই এনিমে তথ্য খুঁজে পাওয়া যায়নি।",
                        error: "× Error: %1."
                },
                en: {
                        noInput: "⚠️ Baby, please enter an anime name!",
                        notFound: "❌ Sorry baby, anime info not found.",
                        error: "× API error: %1."
                },
                vi: {
                        noInput: "⚠️ Cưng ơi, vui lòng nhập tên anime!",
                        notFound: "❌ Xin lỗi cưng, không tìm thấy thông tin anime này.",
                        error: "× Error: %1."
                }
        },

        onStart: async function ({ api, event, args, message, getLang }) {
                const authorName = "0xMr_King x ┃ Tanin Islam";
                if (this.config.author !== authorName) {
                        return api.sendMessage({ body: "You are not authorized to change the author name." }, event.threadID, event.messageID);
                }

                if (!args[0]) return message.reply(getLang("noInput"));

                try {
                        const baseUrl = await mahmud();
                        const animeName = args.join(" ");
                        const url = `${baseUrl}/api/animeinfo?animeName=${encodeURIComponent(animeName)}`;
                        
                        const res = await axios.get(url);
                        const { formatted_message, data } = res.data;

                        if (!res.data || !data) return message.reply(getLang("notFound"));

                        const attachment = await global.utils.getStreamFromURL(data.image_url);

                        return message.reply({
                                body: formatted_message,
                                attachment: attachment
                        });

                } catch (err) {
                        console.error("Anime Info Error:", err);
                        return message.reply(getLang("error", err.message));
                }
        }
};
