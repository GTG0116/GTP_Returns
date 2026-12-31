// ===== SITE SETTINGS — edit these to change the site without touching anything else =====
window.SITE = {
  shortName: "GTP",                       // shown next to the logo in the top bar
  title: "GAMES TO PLAY: THE RETURN",     // big headline on the home page
  welcome: "WELCOME TO THE OFFICIAL SITE OF GTP (GAMES TO PLAY), WITH LOADS OF GAMES TO HELP CURE BOREDOM AT SCHOOL/WORK.",
  heroImage: "",                          // optional: e.g. "assets/hero.jpg" to use your own header picture
  message: "Merry Christmas everyone! I added accounts and leaderboards for stats, so now stats and themes save on your account. Make sure to sign up",

  // The home page shows just these (one row of 6). Use game ids from js/games.js.
  featured: ["retrobowl", "slope", "snowrider", "subwaysurferslondon", "minecraftparkour", "escaperoad"],
  contactEmail: "gtp25promo@gmail.com",
  contactNote: "IF YOU HAVE ANY COMPLAINTS",

  // Limited-edition Christmas theme. The "claim it" popup only shows between these dates (visitor's local time;
  // claimUntil is the first day it's NO LONGER claimable). Anyone who claims it keeps it forever, even after this ends.
  christmas: { claimFrom: "2026-12-01", claimUntil: "2027-01-01" },

  // Redeem codes (Settings → Redeem a code). Typed codes ignore upper/lower case and spaces.
  // Each code gives a reward that stays unlocked in that browser forever. Reward types:
  // "theme" (a key from THEMES in js/common.js) or "page" (a key from PAGES in js/common.js). Note: anyone who reads this file's source can see these codes.
  codes: {
    LEGACY27: { theme: "legacy" },
    NEWYEARS2027: { theme: "newyears" },
    WINTER27: { theme: "winter" },
    WORLDJUNIOR27: { theme: "worldjuniors" },   // players pick a country in Settings (COUNTRIES in js/common.js)
    RETRO: { theme: "retro" },
    WEATHERCHANNEL: { page: "weather" },
    CALCULATOR: { page: "calculator" },
    LOCALNEWS: { page: "news" }   // needs the NEWS_KEY secret, see the README
  },

  // The single PANIC button (and the ` key) goes to one of these — pick which one in Settings.
  panic: [
    { label: "Khan Academy (Math)", url: "https://www.khanacademy.org/math" },
    { label: "Khan Academy (ELA)", url: "https://www.khanacademy.org/ela" },
    { label: "Khan Academy (Science)", url: "https://www.khanacademy.org/science" },
    { label: "Khan Academy (History)", url: "https://www.khanacademy.org/humanities/world-history" },
    { label: "Google Classroom", url: "https://classroom.google.com" },
    { label: "Google Docs", url: "https://docs.google.com" }
  ],
  panicKey: "`",

  // Tab cloak presets (title + icon shown on the browser tab), grouped in the Settings dropdown.
  // Add new ones at the END: saved settings remember a cloak by its position in this list.
  cloaks: [
    { name: "None (GTP)", title: "", icon: "" },
    { name: "Google Classroom", title: "Classes", icon: "https://ssl.gstatic.com/classroom/favicon.png", group: "Google" },
    { name: "Google Docs", title: "Untitled document - Google Docs", icon: "https://ssl.gstatic.com/docs/documents/images/kix-favicon7.ico", group: "Google" },
    { name: "Google Drive", title: "My Drive - Google Drive", icon: "https://ssl.gstatic.com/images/branding/product/1x/drive_2020q4_32dp.png", group: "Google" },
    { name: "Google", title: "Google", icon: "https://www.google.com/favicon.ico", group: "Google" },
    { name: "Canvas", title: "Dashboard", icon: "https://du11hjcvx0uqb.cloudfront.net/dist/images/favicon-e10d657a73.ico", group: "School portals" },
    { name: "Khan Academy", title: "Dashboard | Khan Academy", icon: "https://www.khanacademy.org/favicon.ico", group: "Classwork sites" },
    { name: "IXL", title: "IXL | Dashboard", icon: "https://www.ixl.com/favicon.ico", group: "Classwork sites" },
    { name: "Gmail", title: "Inbox - Gmail", icon: "https://ssl.gstatic.com/ui/v1/icons/mail/rfr/gmail.ico", group: "Google" },
    { name: "Google Slides", title: "Untitled presentation - Google Slides", icon: "https://ssl.gstatic.com/docs/presentations/images/favicon5.ico", group: "Google" },
    { name: "Google Sheets", title: "Untitled spreadsheet - Google Sheets", icon: "https://ssl.gstatic.com/docs/spreadsheets/favicon3.ico", group: "Google" },
    { name: "Google Forms", title: "Untitled form - Google Forms", icon: "https://ssl.gstatic.com/docs/spreadsheets/forms/favicon_qp2.png", group: "Google" },
    { name: "Google Calendar", title: "Google Calendar", icon: "https://ssl.gstatic.com/calendar/images/dynamiclogo_2020q4/calendar_31_2x.png", group: "Google" },
    { name: "Google Meet", title: "Google Meet", icon: "https://fonts.gstatic.com/s/i/productlogos/meet_2020q4/v1/web-96dp/logo_meet_2020q4_color_1x_web_96dp.png", group: "Google" },
    { name: "Google Search", title: "how to study for a test - Google Search", icon: "https://www.google.com/s2/favicons?domain=google.com&sz=64", group: "Google" },
    { name: "Schoology", title: "Home | Schoology", icon: "https://www.google.com/s2/favicons?domain=schoology.com&sz=64", group: "School portals" },
    { name: "Clever", title: "Clever | Portal", icon: "https://www.google.com/s2/favicons?domain=clever.com&sz=64", group: "School portals" },
    { name: "ClassLink", title: "ClassLink LaunchPad", icon: "https://www.google.com/s2/favicons?domain=classlink.com&sz=64", group: "School portals" },
    { name: "PowerSchool", title: "Grades and Attendance", icon: "https://www.google.com/s2/favicons?domain=powerschool.com&sz=64", group: "School portals" },
    { name: "Blackboard", title: "Courses – Blackboard Learn", icon: "https://www.google.com/s2/favicons?domain=blackboard.com&sz=64", group: "School portals" },
    { name: "Seesaw", title: "Seesaw", icon: "https://www.google.com/s2/favicons?domain=seesaw.me&sz=64", group: "School portals" },
    { name: "Microsoft Teams", title: "Microsoft Teams", icon: "https://www.google.com/s2/favicons?domain=teams.microsoft.com&sz=64", group: "Microsoft" },
    { name: "Outlook", title: "Mail - Outlook", icon: "https://www.google.com/s2/favicons?domain=outlook.office.com&sz=64", group: "Microsoft" },
    { name: "OneDrive", title: "My files - OneDrive", icon: "https://www.google.com/s2/favicons?domain=onedrive.live.com&sz=64", group: "Microsoft" },
    { name: "Microsoft 365", title: "Home | Microsoft 365", icon: "https://www.google.com/s2/favicons?domain=office.com&sz=64", group: "Microsoft" },
    { name: "Quizlet", title: "Your library | Quizlet", icon: "https://www.google.com/s2/favicons?domain=quizlet.com&sz=64", group: "Classwork sites" },
    { name: "Edpuzzle", title: "Edpuzzle", icon: "https://www.google.com/s2/favicons?domain=edpuzzle.com&sz=64", group: "Classwork sites" },
    { name: "Desmos", title: "Desmos | Graphing Calculator", icon: "https://www.google.com/s2/favicons?domain=desmos.com&sz=64", group: "Classwork sites" },
    { name: "DeltaMath", title: "DeltaMath", icon: "https://www.google.com/s2/favicons?domain=deltamath.com&sz=64", group: "Classwork sites" },
    { name: "Zearn", title: "Zearn", icon: "https://www.google.com/s2/favicons?domain=zearn.org&sz=64", group: "Classwork sites" },
    { name: "i-Ready", title: "i-Ready", icon: "https://www.google.com/s2/favicons?domain=i-ready.com&sz=64", group: "Classwork sites" },
    { name: "Big Ideas Math", title: "Big Ideas Math", icon: "https://www.google.com/s2/favicons?domain=bigideasmath.com&sz=64", group: "Classwork sites" },
    { name: "Savvas Realize", title: "Savvas Realize", icon: "https://www.google.com/s2/favicons?domain=savvasrealize.com&sz=64", group: "Classwork sites" },
    { name: "CommonLit", title: "CommonLit", icon: "https://www.google.com/s2/favicons?domain=commonlit.org&sz=64", group: "Classwork sites" },
    { name: "Newsela", title: "Newsela", icon: "https://www.google.com/s2/favicons?domain=newsela.com&sz=64", group: "Classwork sites" },
    { name: "ReadWorks", title: "ReadWorks", icon: "https://www.google.com/s2/favicons?domain=readworks.org&sz=64", group: "Classwork sites" },
    { name: "NoRedInk", title: "NoRedInk", icon: "https://www.google.com/s2/favicons?domain=noredink.com&sz=64", group: "Classwork sites" },
    { name: "BrainPOP", title: "BrainPOP", icon: "https://www.google.com/s2/favicons?domain=brainpop.com&sz=64", group: "Classwork sites" },
    { name: "Nearpod", title: "Nearpod", icon: "https://www.google.com/s2/favicons?domain=nearpod.com&sz=64", group: "Classwork sites" },
    { name: "Pear Deck", title: "Pear Deck", icon: "https://www.google.com/s2/favicons?domain=peardeck.com&sz=64", group: "Classwork sites" },
    { name: "Duolingo", title: "Duolingo - The world's best way to learn a language", icon: "https://www.google.com/s2/favicons?domain=duolingo.com&sz=64", group: "Classwork sites" },
    { name: "Typing.com", title: "Typing.com", icon: "https://www.google.com/s2/favicons?domain=typing.com&sz=64", group: "Classwork sites" },
    { name: "Code.org", title: "Code.org", icon: "https://www.google.com/s2/favicons?domain=code.org&sz=64", group: "Classwork sites" },
    { name: "CodeHS", title: "CodeHS", icon: "https://www.google.com/s2/favicons?domain=codehs.com&sz=64", group: "Classwork sites" },
    { name: "Kahoot!", title: "Kahoot!", icon: "https://www.google.com/s2/favicons?domain=kahoot.it&sz=64", group: "Review games" },
    { name: "Blooket", title: "Blooket", icon: "https://www.google.com/s2/favicons?domain=blooket.com&sz=64", group: "Review games" },
    { name: "Gimkit", title: "Gimkit", icon: "https://www.google.com/s2/favicons?domain=gimkit.com&sz=64", group: "Review games" },
    { name: "Quizizz / Wayground", title: "Wayground", icon: "https://www.google.com/s2/favicons?domain=wayground.com&sz=64", group: "Review games" },
    { name: "Prodigy", title: "Prodigy", icon: "https://www.google.com/s2/favicons?domain=prodigygame.com&sz=64", group: "Review games" },
    { name: "Wikipedia", title: "Wikipedia, the free encyclopedia", icon: "https://www.google.com/s2/favicons?domain=wikipedia.org&sz=64", group: "Other" },
    { name: "Britannica", title: "Encyclopedia Britannica | Britannica", icon: "https://www.google.com/s2/favicons?domain=britannica.com&sz=64", group: "Other" },
    { name: "Grammarly", title: "Grammarly", icon: "https://www.google.com/s2/favicons?domain=grammarly.com&sz=64", group: "Other" },
    { name: "Canva", title: "Home - Canva", icon: "https://www.google.com/s2/favicons?domain=canva.com&sz=64", group: "Other" },
    { name: "Mathway", title: "Mathway | Algebra Problem Solver", icon: "https://www.google.com/s2/favicons?domain=mathway.com&sz=64", group: "Other" }
  ]
};

