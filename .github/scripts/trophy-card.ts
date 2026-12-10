// Renders profile/trophies.svg with the github-profile-trophy project's own renderer.
// The workflow checks that project out (pinned) and passes its path in TROPHY_SRC.
//
// Usage: TROPHY_SRC=<checkout> GITHUB_TOKEN1=... deno run -A trophy-card.ts <username> <output.svg>

// Which trophies to show (empty = every earned trophy). Prefix a title with "-" to exclude it.
const TITLES = ["LongTimeUser", "Commits"];

// Colours matching the other profile cards. Swap for a built-in theme with
// `COLORS.matrix` (or any name from the trophy project's theme list) below.
const THEME = {
  BACKGROUND: "#14101c",
  TITLE: "#d9c8f2",
  ICON_CIRCLE: "#2a2238",
  TEXT: "#b8a9cc",
  LAUREL: "#8a7a9e",
  SECRET_RANK_1: "#e05a6b",
  SECRET_RANK_2: "#d9c8f2",
  SECRET_RANK_3: "#9d7fe0",
  SECRET_RANK_TEXT: "#e05a6b",
  NEXT_RANK_BAR: "#e05a6b",
  S_RANK_BASE: "#ffd700",
  S_RANK_SHADOW: "#b8860b",
  S_RANK_TEXT: "#ffd700",
  A_RANK_BASE: "#d9c8f2",
  A_RANK_SHADOW: "#8a7a9e",
  A_RANK_TEXT: "#d9c8f2",
  B_RANK_BASE: "#b08d57",
  B_RANK_SHADOW: "#7a5f35",
  B_RANK_TEXT: "#d9a66a",
  DEFAULT_RANK_BASE: "#8a7a9e",
  DEFAULT_RANK_SHADOW: "#4a3f5c",
  DEFAULT_RANK_TEXT: "#b8a9cc",
};

const [username, outputPath = "profile/trophies.svg"] = Deno.args;
const src = Deno.env.get("TROPHY_SRC");
if (!username || !src) {
  console.error("Usage: TROPHY_SRC=<checkout> deno run -A trophy-card.ts <username> [output.svg]");
  Deno.exit(1);
}

const base = new URL(`file://${Deno.realPathSync(src)}/`);
const { GithubApiService } = await import(new URL("src/Services/GithubApiService.ts", base).href);
const { Card } = await import(new URL("src/card.ts", base).href);

const userInfo = await new GithubApiService().requestUserInfo(username);
if (!userInfo || userInfo.totalCommits === undefined) {
  console.error("Failed to fetch user info:", userInfo);
  Deno.exit(2);
}

// titles, ranks, maxColumn (-1 = auto), maxRow, panelSize, marginW, marginH, noBackground, noFrame
const card = new Card(TITLES, [], -1, 10, 115, 10, 10, false, true);
const svg = card.render(userInfo, THEME).trim() + "\n";
if (!svg.includes("<svg") || svg.length < 500) {
  console.error("Renderer produced no trophies");
  Deno.exit(3);
}

const dir = outputPath.replace(/\/?[^/]+$/, "");
if (dir) await Deno.mkdir(dir, { recursive: true });
await Deno.writeTextFile(outputPath, svg);
console.log(`Wrote ${outputPath}`);
