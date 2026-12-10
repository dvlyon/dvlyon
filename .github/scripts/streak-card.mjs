// Renders profile/streak.svg from GitHub's contribution calendar.
// No dependencies: needs Node 20+ and a GITHUB_TOKEN that can read public data.
//
// Usage: node .github/scripts/streak-card.mjs <username> <output.svg>

import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";

const COLORS = {
  background: "#14101c",
  divider: "#2a2238",
  ring: "#d9c8f2",
  fire: "#e05a6b",
  numbers: "#f2eaff",
  currentLabel: "#d9c8f2",
  sideLabels: "#b8a9cc",
  dates: "#8a7a9e",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

async function graphql(query, variables, token) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "user-agent": "profile-streak-card",
    },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.errors) {
    throw new Error(`GitHub GraphQL request failed (${res.status}): ${JSON.stringify(body.errors ?? body)}`);
  }
  return body.data;
}

// Returns [{ date: "YYYY-MM-DD", count }] sorted by date, from the account's first year to today.
export async function fetchDays(login, token, now = new Date()) {
  const { user } = await graphql("query($login: String!) { user(login: $login) { createdAt } }", { login }, token);
  if (!user) throw new Error(`GitHub user not found: ${login}`);

  const firstYear = new Date(user.createdAt).getUTCFullYear();
  const lastYear = now.getUTCFullYear();
  const years = [];
  for (let y = firstYear; y <= lastYear; y++) years.push(y);

  const fields = years
    .map((y) => {
      const to = y === lastYear ? now.toISOString() : `${y}-12-31T23:59:59Z`;
      return `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${to}") {
        contributionCalendar { weeks { contributionDays { date contributionCount } } }
      }`;
    })
    .join("\n");
  const data = await graphql(`query($login: String!) { user(login: $login) { ${fields} } }`, { login }, token);

  const today = now.toISOString().slice(0, 10);
  const byDate = new Map();
  for (const y of years) {
    for (const week of data.user[`y${y}`].contributionCalendar.weeks) {
      for (const day of week.contributionDays) {
        if (day.date <= today) byDate.set(day.date, day.contributionCount);
      }
    }
  }
  return [...byDate].map(([date, count]) => ({ date, count })).sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function computeStats(days) {
  let total = 0;
  let first = null;
  let longest = { length: 0, start: null, end: null };
  let run = { length: 0, start: null, end: null };

  for (const { date, count } of days) {
    total += count;
    if (count > 0) {
      first ??= date;
      run = run.length ? { ...run, length: run.length + 1, end: date } : { length: 1, start: date, end: date };
      if (run.length > longest.length) longest = run;
    } else {
      run = { length: 0, start: null, end: null };
    }
  }

  // The current streak survives a still-empty today: it only breaks once a full day is missed.
  const last = days.at(-1);
  let i = days.length - 1;
  if (last && last.count === 0) i--;
  let current = { length: 0, start: last?.date ?? null, end: last?.date ?? null };
  for (let end = i; i >= 0 && days[i].count > 0; i--) {
    current = { length: end - i + 1, start: days[i].date, end: days[end].date };
  }

  return { total, first, last: last?.date ?? null, current, longest };
}

function formatDate(date, currentYear) {
  const [y, m, d] = date.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}${y === currentYear ? "" : `, ${y}`}`;
}

function formatRange(range, currentYear) {
  if (!range.start) return "";
  const start = formatDate(range.start, currentYear);
  return range.start === range.end ? start : `${start} - ${formatDate(range.end, currentYear)}`;
}

export function renderCard(stats, colors = COLORS) {
  const year = Number((stats.last ?? "0").slice(0, 4));
  const font = `font-family='"Segoe UI", Ubuntu, sans-serif' text-anchor='middle'`;
  const text = (x, y, size, weight, fill, value) =>
    `<text x='${x}' y='${y}' ${font} font-size='${size}px' font-weight='${weight}' fill='${fill}'>${value}</text>`;
  const number = (n) => n.toLocaleString("en-US");
  const totalRange = stats.first ? `${formatDate(stats.first, -1)} - Present` : "";

  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 495 195' width='495' height='195' role='img' aria-label='GitHub streak: ${number(stats.total)} total contributions, current streak ${stats.current.length} days, longest streak ${stats.longest.length} days'>
  <defs>
    <mask id='ring-gap'>
      <rect width='495' height='195' fill='white'/>
      <ellipse cx='247.5' cy='32' rx='13' ry='18' fill='black'/>
    </mask>
  </defs>
  <rect width='495' height='195' rx='4.5' fill='${colors.background}'/>
  <line x1='165' y1='28' x2='165' y2='170' stroke='${colors.divider}'/>
  <line x1='330' y1='28' x2='330' y2='170' stroke='${colors.divider}'/>

  ${text(82.5, 80, 28, 700, colors.numbers, number(stats.total))}
  ${text(82.5, 116, 14, 400, colors.sideLabels, "Total Contributions")}
  ${text(82.5, 146, 12, 400, colors.dates, totalRange)}

  <circle cx='247.5' cy='71' r='40' fill='none' stroke='${colors.ring}' stroke-width='5' mask='url(#ring-gap)'/>
  <path transform='translate(247.5, 19.5)' fill='${colors.fire}' d='M 1.5 0.67 C 1.5 0.67 2.24 3.32 2.24 5.47 C 2.24 7.53 0.89 9.2 -1.17 9.2 C -3.23 9.2 -4.79 7.53 -4.79 5.47 L -4.76 5.11 C -6.78 7.51 -8 10.62 -8 13.99 C -8 18.41 -4.42 22 0 22 C 4.42 22 8 18.41 8 13.99 C 8 8.6 5.41 3.79 1.5 0.67 Z M -0.29 19 C -2.07 19 -3.51 17.6 -3.51 15.86 C -3.51 14.24 -2.46 13.1 -0.7 12.74 C 1.07 12.38 2.9 11.53 3.92 10.16 C 4.31 11.45 4.51 12.81 4.51 14.2 C 4.51 16.85 2.36 19 -0.29 19 Z'/>
  ${text(247.5, 80, 28, 700, colors.numbers, number(stats.current.length))}
  ${text(247.5, 140, 14, 700, colors.currentLabel, "Current Streak")}
  ${text(247.5, 166, 12, 400, colors.dates, formatRange(stats.current, year))}

  ${text(412.5, 80, 28, 700, colors.numbers, number(stats.longest.length))}
  ${text(412.5, 116, 14, 400, colors.sideLabels, "Longest Streak")}
  ${text(412.5, 146, 12, 400, colors.dates, formatRange(stats.longest, year))}
</svg>
`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [login, output = "profile/streak.svg"] = process.argv.slice(2);
  const token = process.env.GITHUB_TOKEN;
  if (!login || !token) {
    console.error("Usage: GITHUB_TOKEN=... node streak-card.mjs <username> [output.svg]");
    process.exit(1);
  }
  const stats = computeStats(await fetchDays(login, token));
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, renderCard(stats));
  console.log(`Wrote ${output}:`, JSON.stringify(stats));
}
