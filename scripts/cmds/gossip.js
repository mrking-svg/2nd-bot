"use strict";

const NEWS = [
	"[name] reportedly set a new record by opening the fridge 14 times in one hour and finding nothing to eat every single time.",
	"[name] has officially denied eating the last piece of cake, but the chocolate on their face is refusing to cooperate.",
	"Neighbors say [name] danced to a ringtone for 20 minutes before realizing the phone was not even ringing.",
	"[name] was seen arguing with a self-checkout machine, and sources say the machine won by a narrow margin.",
	"A leaked diary entry reveals [name] once tried to charge their phone by putting it near a candle.",
	"[name] reportedly told everyone they were going to sleep early, then stayed online until 4 AM watching dog videos.",
	"Scientists are confused after [name] managed to lose a pair of socks while wearing them.",
	"[name] has been warned by local authorities for trying to use a pizza box as an umbrella during heavy rain.",
	"Witnesses claim [name] spent 30 minutes looking for their glasses while wearing them on their head.",
	"[name] allegedly asked Google “how to delete the internet” after sending a text to the wrong group.",
	"[name] reportedly ordered a salad and then added six pieces of fried chicken because “vegetables need friends.”",
	"A source close to [name] says their morning routine is 10% exercise and 90% looking for the other sock.",
	"[name] was caught whispering “I’m not hungry” while opening the fridge for the fifth time.",
	"Breaking: [name] has finally found the remote, but only after sitting on it for an hour.",
	"[name] claims they can cook, but their smoke alarm has been nominated for employee of the month.",
	"[name] reportedly walked into a glass door and apologized to it politely.",
	"[name] has been accused of using “I’ll be there in 5 minutes” as a form of creative fiction.",
	"A local cat has filed a complaint after [name] tried to negotiate a peace treaty with it over the last piece of fish.",
	"[name] was seen staring at the microwave like it was a documentary about time travel.",
	"[name] reportedly spent 20 minutes looking for a pen while holding one in their hand.",
	"Sources say [name] tried to take a screenshot of the sunset with the phone facing the wrong way.",
	"[name] has denied being addicted to their phone, then checked it 37 times during the interview.",
	"[name] allegedly bought a gym membership and has been using it as a very expensive bookmark ever since.",
	"[name] was overheard telling a child “when I was your age, Wi-Fi was called hope.”",
	"A neighbor reports [name] watering a fake plant every morning for two years.",
	"[name] reportedly tried to fix the Wi-Fi by glaring at the router. The router did not respond.",
	"[name] has been banned from the kitchen after trying to make tea in the rice cooker.",
	"[name] was seen running after a bus that had already left 10 minutes ago, just to be safe.",
	"[name] claims they are on a diet, but the biscuit crumbs on their shirt tell a different story.",
	"[name] reportedly asked the barber for “just a little trim” and is now wearing a hat for the next month.",
	"[name] was spotted celebrating a “personal best” after walking 300 steps to the kitchen and back.",
	"[name] has reportedly trained their pet to fetch the remote, but the pet now charges a snack fee.",
	"[name] told friends they were “almost ready” while still in bed with one shoe on.",
	"[name] allegedly spent an hour choosing a movie, then fell asleep during the opening credits.",
	"Witnesses say [name] tried to pay for groceries with a library card and acted surprised when it failed.",
	"[name] has been accused of laughing at their own joke before finishing it.",
	"[name] reportedly called customer support to ask why their phone battery dies when it runs out of charge.",
	"[name] was seen carefully applying sunscreen before sitting indoors all day.",
	"[name] claims to be a morning person, but their alarm has been snoozed 14 times.",
	"A local shopkeeper says [name] asked for a discount because “the price looked heavy.”",
	"[name] reportedly tried to unlock their house with a car key and blamed the door for being stubborn.",
	"[name] has been nominated for “Most Creative Excuse” after saying their homework was eaten by the Wi-Fi.",
	"[name] was overheard telling Siri “you just don’t understand me” after a wrong answer.",
	"[name] allegedly spent 15 minutes looking for their phone while using its flashlight.",
	"Neighbors confirm [name] has been practicing their acceptance speech for an award they were not nominated for.",
	"[name] reportedly put a pizza in the oven and then forgot why the kitchen was getting warm.",
	"[name] was seen reading the terms and conditions, which doctors say may be a sign of extreme boredom.",
	"[name] claims they can sing, but local birds have reportedly started migrating early.",
	"[name] tried to recharge their brain with tea, but accidentally recharged the whole neighborhood’s gossip instead.",
	"[name] reportedly told a mosquito “we need to talk about boundaries” at 3 AM.",
	"[name] was caught trying to sneak snacks into a movie theater inside a laptop bag labelled “homework.”",
	"[name] has reportedly started a new fitness trend: walking to the fridge and back 50 times a day.",
	"[name] was overheard saying “I’m not lost, I’m exploring” while walking around the same roundabout.",
	"[name] allegedly tried to use a selfie stick as a back scratcher and called it “multitasking.”",
	"[name] reportedly spent 10 minutes trying to open a door that clearly said “push.”",
	"[name] has been accused of eating the last slice of pizza and then asking who ate the last slice of pizza.",
	"[name] claims to have a green thumb, but their cactus has requested a transfer.",
	"[name] was seen explaining a meme to a mirror and laughing before reaching the punchline.",
	"[name] reportedly tried to solve a Rubik’s cube by staring at it really confidently.",
	"[name] has been spotted wearing sunglasses indoors because “the future is bright.”",
	"[name] allegedly told their phone “I’ll charge you tomorrow” and then acted shocked when it died.",
	"[name] was overheard asking a calculator to “double-check” 2+2.",
	"[name] has been named “Most Likely to Reply ‘Hmm’ to a 500-word message” for the third year in a row.",
	"[name] reportedly tried to cook rice without water and invented a new form of crunchy disaster.",
	"[name] was seen waiting for the elevator to arrive on the ground floor while standing on the ground floor.",
	"[name] claims they are “just five minutes away” and has been saying it for two hours.",
	"[name] allegedly tried to return a half-eaten sandwich because “it didn’t taste like the picture.”",
	"[name] has reportedly started a support group for people who lose their phone while holding it.",
	"[name] was overheard telling a plant “grow faster, I’m running out of patience.”",
	"[name] reportedly asked a friend to send the location of the friend’s location."
];

const recentPicks = new Map();

function pickNews(key) {
	let recent = recentPicks.get(key) || [];
	let available = NEWS.map((_, index) => index).filter(index => !recent.includes(index));

	if (!available.length) {
		recent = [];
		available = NEWS.map((_, index) => index);
	}

	const index = available[Math.floor(Math.random() * available.length)];
	recent.push(index);
	if (recent.length > 12) recent.shift();
	recentPicks.set(key, recent);
	return NEWS[index];
}

module.exports = {
	config: {
		name: "gossip",
		aliases: ["breaking", "news"],
		version: "2.0.0",
		author: "0xMr_King x ┃ Tanin Islam",
		role: 0,
		shortDescription: "Generate a funny fake news story about a group member",
		longDescription: "Creates a short, funny, completely fictional breaking news story without repeating recent picks.",
		category: "fun",
		guide: { en: "{pn} @mention, reply, or use your own profile" }
	},

	onStart: async function ({ api, event, args, usersData }) {
		const { threadID, messageID, senderID, messageReply, mentions } = event;

		let targetID = null;
		if (messageReply && messageReply.senderID)
			targetID = messageReply.senderID;
		else if (mentions && Object.keys(mentions).length > 0)
			targetID = Object.keys(mentions)[0];
		else if (args[0] && /^\d{3,}$/.test(String(args[0])))
			targetID = String(args[0]);
		else
			targetID = senderID;

		try {
			const userData = await usersData.get(targetID);
			const targetName = (userData && userData.name) || "Our Member";
			const key = `${threadID}:${targetID}`;
			const finalNews = pickNews(key).replace(/\[name\]/g, () => targetName);

			const responseMessage =
				`🗞️ BREAKING NEWS\n\n` +
				`${finalNews}\n\n` +
				`— Aliya News 24/7`;

			return api.sendMessage(responseMessage, threadID, messageID);
		}
		catch (error) {
			return api.sendMessage({ body: "× Error: Could not create the news story. Please try again." }, threadID, messageID);
		}
	}
};
