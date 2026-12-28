// Everything you might want to reword lives here: habits, cheers, quotes, surprises.
// Changes to HABITS reach people who sign up afterwards; use "Edit my habits" in the app for yourself.

// target = number of taps for a full day. per/unit only change how progress is worded.
window.HABITS = [
  { group: "Mind", id: "read",  name: "Read a book", icon: "book", target: 3, per: 10, unit: "min", on: true, low: "One 10 minute block still counts." },
  { group: "Mind", id: "learn", name: "Learn something new", icon: "bulb", target: 1, per: 15, unit: "min", on: true, low: "One short video is a start." },
  { group: "Mind", id: "calm",  name: "Sit quietly or meditate", icon: "calm", target: 1, per: 5, unit: "min", on: false, low: "Ten slow breaths will do." },
  { group: "Mind", id: "thanks", name: "Write one thing you're grateful for", icon: "pen", target: 1, on: false, low: "Three words are enough." },
  { group: "Mind", id: "plan",  name: "Plan tomorrow", icon: "list", target: 1, on: false, low: "Just pick the first task." },
  { group: "Body", id: "water", name: "Drink 4 litres of water", icon: "drop", target: 4, per: 1, unit: "bottles", on: true, low: "One bottle still counts." },
  { group: "Body", id: "walk",  name: "Move your body", icon: "walk", target: 2, per: 10, unit: "min", on: true, low: "Walk, dance, gym. Anything goes." },
  { group: "Body", id: "sleep", name: "In bed on time", icon: "moon", target: 1, on: true, low: "Even 15 minutes earlier helps." },
  { group: "Body", id: "fruit", name: "Eat fruit or vegetables", icon: "apple", target: 2, on: false, low: "One banana counts." },
  { group: "Body", id: "junk",  name: "Skip junk food", icon: "leaf", target: 1, on: false, low: "One better meal is a win." },
  { group: "Body", id: "stretch", name: "Stretch", icon: "star", target: 1, per: 5, unit: "min", on: false, low: "One good stretch is a start." },
  { group: "Life", id: "save",  name: "Save a little money", icon: "coin", target: 1, on: false, low: "Any amount counts." },
  { group: "Life", id: "tidy",  name: "Tidy one spot", icon: "home", target: 1, per: 10, unit: "min", on: false, low: "One drawer, one desk, one shelf." },
  { group: "Life", id: "phone", name: "No phone before bed", icon: "phone", target: 1, on: false, low: "Try the last 10 minutes." },
  { group: "Us", id: "kind", name: "Do one kind thing for each other", icon: "heart", target: 1, on: true, low: "A sweet text is enough." },
  { group: "Us", id: "talk", name: "Talk with no screens", icon: "chat", target: 1, per: 15, unit: "min", on: false, low: "Ask one real question." },
  { group: "Us", id: "family", name: "Call someone in the family", icon: "call", target: 1, on: false, low: "Two minutes makes their day." },
];

// One-tap notes. They arrive on the other phone as a notification.
window.QUICK = ["Proud of you", "You've got this", "Drink some water!", "Thinking of you", "Race you to a full day"];

// {me} and {you} are replaced with your names.
window.CHEERS = {
  first: [
    "Today counts, {me}. That's a step on the path.",
    "You started. That was the hardest part of today.",
    "One step in, {me}. Anything more is a bonus.",
    "Look at you go. Future you just smiled.",
  ],
  more: [
    "Another one done. Nicely going, {me}.",
    "That's you looking after your future.",
    "Steady and strong, {me}.",
    "Small thing, big year.",
    "{you} is going to love seeing this.",
  ],
  full: [
    "Every single one, {me}! What a day.",
    "Full day done. Go and brag to {you}.",
    "You kept every promise you made to yourself today.",
  ],
  both: [
    "Both of you, all of it. The sun is up on your path.",
    "{me} and {you}, a full day side by side. This is how futures get built.",
    "You're both getting ready for the life you talk about.",
  ],
};

window.QUOTES = [
  ["A journey of a thousand miles begins with a single step.", "Lao Tzu"],
  ["Drop by drop is the water pot filled.", "The Dhammapada"],
  ["If you want to go fast, go alone. If you want to go far, go together.", "Proverb"],
  ["Fall seven times, stand up eight.", "Japanese proverb"],
  ["The best time to plant a tree was twenty years ago. The second best time is now.", "Proverb"],
  ["Many hands make light work.", "Proverb"],
  ["Two people, one path, no rush.", ""],
  ["You don't have to be perfect. You have to be back tomorrow.", ""],
  ["Ten pages tonight is a shelf of books by December.", ""],
  ["The future is made of days that looked just like this one.", ""],
  ["Be proud of the small days. They do most of the work.", ""],
  ["Walk at the pace where you can still hold hands.", ""],
];

// Envelopes open when your steps, added together, reach `at`.
// (Spoilers! Let one person edit these to surprise the other.)
window.SURPRISES = [
  { at: 2,   title: "You both showed up", text: "Take a photo together today. You'll want the day one picture in December." },
  { at: 6,   title: "Dessert is on the table", text: "Pick one dessert and share it with two spoons. Phones stay in another room." },
  { at: 14,  title: "Swap playlists", text: "Each of you makes five songs for the other. Listen to them on your next walk." },
  { at: 28,  title: "Breakfast for dinner", text: "Cook it together. Whoever has read less this week does the washing up." },
  { at: 45,  title: "Letter to December", text: "Each write a short letter to the two of you at the end of 2027. Seal it. No peeking." },
  { at: 60,  title: "Bookshop date", text: "Choose a book for each other. Small budget, big opinions." },
  { at: 90,  title: "Sunrise, for real", text: "Set one alarm and go and watch the sun come up together." },
  { at: 130, title: "Yes day", text: "Each of you gets one small wish today, and the other says yes." },
  { at: 180, title: "Learn one thing", text: "Pick a tiny skill neither of you has and be terrible at it together for an hour." },
  { at: 250, title: "Day trip", text: "Choose a place neither of you has been. Pack your water bottles, obviously." },
  { at: 330, title: "Remake your first date", text: "Same place or same food. Better conversation." },
  { at: 430, title: "Something that lasts", text: "Buy one small thing for your future home together." },
  { at: 550, title: "The big one", text: "Plan a weekend away. You have walked far enough to deserve a view." },
  { at: 700, title: "Look back", text: "Open the letters to December. Read them out loud to each other." },
];
