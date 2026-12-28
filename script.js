const API = "https://api.github.com/users/";
const COLORS = ["#3b82f6", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#94a3b8"];
const $ = (id) => document.getElementById(id);

async function getJSON(url) {
  const res = await fetch(url);
  if (res.status === 404) throw new Error("No GitHub user has that username. Check the spelling.");
  if (res.status === 403 || res.status === 429) {
    const reset = res.headers.get("x-ratelimit-reset");
    const when = reset ? ` after ${new Date(reset * 1000).toLocaleTimeString()}` : " in a while";
    throw new Error(`GitHub's request limit is reached. Try again${when}.`);
  }
  if (!res.ok) throw new Error(`GitHub returned an error (${res.status}). Try again.`);
  return res.json();
}

// GitHub sends at most 100 repos per page; read up to 3 pages
async function getRepos(user) {
  const all = [];
  for (let page = 1; page <= 3; page++) {
    const batch = await getJSON(`${API}${user}/repos?per_page=100&sort=pushed&page=${page}`);
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function showProfile(u) {
  $("avatar").src = u.avatar_url;
  $("avatar").alt = `${u.login}'s avatar`;
  $("name").textContent = u.name || u.login;
  $("login").textContent = `@${u.login}`;
  $("login").href = u.html_url;
  $("bio").textContent = u.bio || "No bio added.";
  $("followers").textContent = u.followers.toLocaleString();
  $("following").textContent = u.following.toLocaleString();
  $("repoCount").textContent = u.public_repos.toLocaleString();
}

function showRepos(repos) {
  const top = [...repos].sort((a, b) => b.stargazers_count - a.stargazers_count).slice(0, 6);
  const items = top.map((r) => {
    const li = el("li");
    const link = el("a", r.name);
    link.href = r.html_url;
    link.target = "_blank";
    link.rel = "noopener";
    li.append(
      link,
      el("p", r.description, "desc"),
      el("p", `★ ${r.stargazers_count.toLocaleString()}, ${r.language || "no language detected"}`, "meta")
    );
    return li;
  });
  $("repos").replaceChildren(...(items.length ? items : [el("li", "No public repositories yet.")]));
}

// Share of repos by primary language, forks excluded
function showLanguages(repos) {
  const counts = {};
  repos.filter((r) => !r.fork && r.language)
    .forEach((r) => (counts[r.language] = (counts[r.language] || 0) + 1));
  let data = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (data.length > 6) {
    const other = data.slice(5).reduce((sum, [, n]) => sum + n, 0);
    data = [...data.slice(0, 5), ["Other", other]];
  }
  const total = data.reduce((sum, [, n]) => sum + n, 0);
  let start = 0;
  const slices = [];
  const items = data.map(([lang, n], i) => {
    const pct = (n / total) * 100;
    slices.push(`${COLORS[i]} ${start}% ${(start += pct)}%`);
    const li = el("li");
    const dot = el("span", "", "dot");
    dot.style.background = COLORS[i];
    li.append(dot, `${lang} ${pct.toFixed(1)}%`);
    return li;
  });
  $("donut").hidden = !total;
  $("donut").style.background = total ? `conic-gradient(${slices.join(",")})` : "";
  $("legend").replaceChildren(...(total ? items : [el("li", "No language data available.")]));
}

function setStatus(message, type = "") {
  $("status").textContent = message;
  $("status").className = type;
}

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const user = $("username").value.trim().replace(/^@/, "");
  $("result").hidden = true;
  if (!/^[a-z\d-]{1,39}$/i.test(user)) {
    return setStatus("Enter a valid username: letters, numbers and hyphens only.", "error");
  }
  $("btn").disabled = true;
  setStatus("Fetching profile…", "loading");
  try {
    const [profile, repos] = await Promise.all([getJSON(API + user), getRepos(user)]);
    showProfile(profile);
    showRepos(repos);
    showLanguages(repos);
    $("result").hidden = false;
    setStatus("");
  } catch (err) {
    const offline = err instanceof TypeError;
    setStatus(offline ? "Couldn't reach GitHub. Check your internet connection." : err.message, "error");
  } finally {
    $("btn").disabled = false;
  }
});
