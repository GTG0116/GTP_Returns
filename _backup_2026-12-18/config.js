// ===== SITE SETTINGS — edit these to change the site without touching anything else =====
window.SITE = {
  shortName: "GTP",                       // shown next to the logo in the top bar
  title: "GAMES TO PLAY: THE RETURN",     // big headline on the home page
  welcome: "WELCOME TO THE OFFICIAL SITE OF GTP (GAMES TO PLAY), WITH LOADS OF GAMES TO HELP CURE BOREDOM AT SCHOOL/WORK.",
  heroImage: "",                          // optional: e.g. "assets/hero.jpg" to use your own header picture
  message: "Progress saves automatically in your browser. Fullscreen won't reset your game, and about:blank keeps your saves too. Open the ☰ menu for every game.",

  // The home page shows just these (one row of 6). Use game ids from js/games.js.
  featured: ["retrobowl", "slope", "snowrider", "subwaysurferslondon", "minecraft188", "escaperoad"],
  contactEmail: "gtp25promo@gmail.com",
  contactNote: "IF YOU HAVE ANY COMPLAINTS (WILL BE IGNORED 99% OF THE TIME SINCE IM LAZY)",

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

  // Tab cloak presets (title + icon shown on the browser tab)
  cloaks: [
    { name: "None (GTP)",       title: "",                      icon: "" },
    { name: "Google Classroom", title: "Classes",               icon: "https://ssl.gstatic.com/classroom/favicon.png" },
    { name: "Google Docs",      title: "Untitled document - Google Docs", icon: "https://ssl.gstatic.com/docs/documents/images/kix-favicon7.ico" },
    { name: "Google Drive",     title: "My Drive - Google Drive", icon: "https://ssl.gstatic.com/images/branding/product/1x/drive_2020q4_32dp.png" },
    { name: "Google",           title: "Google",                icon: "https://www.google.com/favicon.ico" },
    { name: "Canvas",           title: "Dashboard",             icon: "https://du11hjcvx0uqb.cloudfront.net/dist/images/favicon-e10d657a73.ico" },
    { name: "Khan Academy",     title: "Dashboard | Khan Academy", icon: "https://www.khanacademy.org/favicon.ico" },
    { name: "IXL",              title: "IXL | Dashboard",       icon: "https://www.ixl.com/favicon.ico" }
  ]
};
