import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import assert from "node:assert/strict";
import gift from "../src/data/gift.json" with { type: "json" };
import { tickets } from "../src/game.ts";
import { build } from "vite";
import data from "../src/data/game.json" with { type: "json" };
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".json": "application/json",
};
const server = createServer(async (req, res) => {
  try {
    const path = resolve("dist", req.url.slice(6) || "index.html");
    if (
      !req.url.startsWith("/test/") ||
      !path.startsWith(resolve("dist") + "/")
    )
      throw Error();
    const file = await readFile(path);
    res.writeHead(200, { "Content-Type": types[extname(path)] });
    res.end(file);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = "http://127.0.0.1:" + server.address().port + "/test/";
const { ui, final, cell } = data;
const errors = [];
let completed;
async function fixture(ticketsUrl) {
  const result = await build({
    logLevel: "silent",
    plugins: [
      {
        name: "test-tickets",
        enforce: "pre",
        load(id) {
          if (id.endsWith("/src/data/gift.json"))
            return JSON.stringify({
              ticketsUrl,
              date: "Datum testu",
              venue: "Místo testu",
            });
        },
      },
    ],
    build: { write: false },
  });
  return result.output.find((o) => o.type === "chunk" && o.isEntry).code;
}
async function checkTickets() {
  const page = await browser.newPage();
  const context = page.context();
  const link = "https://drive.google.com/file/d/example/view?usp=sharing";
  await context.route("https://drive.google.com/**", (r) =>
    r.fulfill({ body: "Test", contentType: "text/html" }),
  );
  await page.goto(url);
  await page.evaluate(
    (state) => localStorage.setItem("vanocni-utek:v1", state),
    completed,
  );
  for (const value of ["", "https://drive.google.com.example/file", link]) {
    const bundle = await fixture(value);
    await page.route("**/*.js", (r) =>
      r.fulfill({ body: bundle, contentType: "text/javascript" }),
    );
    await page.reload();
    await page.locator("main.gift").waitFor();
    if (value !== link) {
      await page.getByText(final.missing).waitFor();
      assert.equal(await page.locator("a").count(), 0);
    } else {
      const a = page.locator("a");
      assert.equal(await a.getAttribute("href"), link);
      assert.equal(await a.getAttribute("rel"), "noopener noreferrer");
      const tab = context.waitForEvent("page");
      await a.click();
      const other = await tab;
      await other.waitForLoadState();
      assert.equal(other.url(), link);
      await other.close();
      await page.reload();
      await page.locator("main.gift a").waitFor();
    }
    await page.unroute("**/*.js");
  }
  await page.close();
}

async function run(width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width < 800,
    reducedMotion: width === 320 ? "reduce" : "no-preference",
  });
  page.setDefaultTimeout(4500);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  page.on("requestfailed", (r) => {
    if (r.failure().errorText !== "net::ERR_ABORTED") errors.push(r.url());
  });
  const el = (x) => page.locator(x);
  const click = (x) => el(x).click();
  const text = (x) => page.getByText(x, { exact: true }).click();
  const next = () => click(".primary");
  const stage = async (name) => {
    await el("main." + name).waitFor();
    const result = await page.evaluate(
      (details) => [
        document.body.scrollWidth,
        ...details.map((detail) => document.documentElement.outerHTML.includes(detail)),
      ],
      [final.show, gift.date, gift.venue].filter(Boolean),
    );
    assert.equal(result[0], width, name + " " + width);
    assert.ok(result.slice(1).every((present) => present === (name === "gift")), name);
    if (process.env.SHOTS && [360, 390, 430, 320, 1280].includes(width)) {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((i) => i.decode()));
      });
      await page.waitForTimeout(name === "charge" ? 1050 : 360);
      await page.screenshot({
        path: process.env.SHOTS + "/" + name + width + ".png",
        fullPage: true,
      });
    }
  };
  async function reload(name) {
    await page.reload();
    await stage(name);
  }
  await page.goto(url);
  await page.waitForLoadState("networkidle");
  await stage("charge");
  console.log(
    width,
    "první načtení",
    await page.evaluate(
      () =>
        performance
          .getEntriesByType("resource")
          .reduce((n, r) => n + r.encodedBodySize, 0) +
        performance.getEntriesByType("navigation")[0].encodedBodySize,
    ),
  );
  await next();
  await el(".panel button").first().click();
  await reload("appeal");
  await next();
  await next();
  await next();
  await stage("explore");
  for (const size of [
    { width, height },
    { width: height, height: width },
  ]) {
    await page.setViewportSize(size);
    const scene = el(".prison-cell .ground");
    await scene.evaluate((img) => img.decode());
    const box = await scene.boundingBox();
    assert.ok(Math.abs(box.width / box.height - 1.5) < 0.001);
    assert.equal(await el(".spot").count(), 6);
    const targets = await el(".spot").evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().toJSON()),
    );
    for (const [index, a] of targets.entries()) {
      for (const b of targets.slice(index + 1)) {
        assert.ok(
          a.right <= b.left + 0.02 ||
            b.right <= a.left + 0.02 ||
            a.bottom <= b.top ||
            b.bottom <= a.top,
        );
      }
    }
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.7);
    assert.equal(await el("dialog").count(), 0);
    for (const label of [
      "Miska",
      "Vánoční přání",
      "Postel",
      "Dveře",
      "Okno",
      "Kniha",
    ]) {
      const b = el('.spot[aria-label="' + label + '"]');
      await b.click();
      await el("dialog").waitFor();
      assert.equal(await el("dialog h2").innerText(), label);
      if (label === "Vánoční přání")
        assert.equal(await el("dialog p").innerText(), data.cell.objects.table);
      await page.keyboard.press("Escape");
      await el("dialog").waitFor({ state: "detached" });
      assert.ok(await b.evaluate((x) => x === document.activeElement));
    }
  }
  await page.setViewportSize({ width, height });
  await click("summary");
  assert.equal(
    await el('.list [aria-label="Vánoční přání"]').getAttribute("aria-pressed"),
    "true",
  );
  await click('.list [aria-label="Kniha"]');
  await next();
  await el("article.letter").waitFor();
  await page.evaluate(() => {
    const key = "vanocni-utek:v1";
    const saved = JSON.parse(localStorage.getItem(key));
    delete saved.cellDraft;
    localStorage.setItem(key, JSON.stringify({ ...saved, step: "clues" }));
  });
  await reload("letter");
  assert.deepEqual(
    await el("article.letter li").allTextContents(),
    data.cell.letter.questions,
  );
  assert.doesNotMatch(await el("article.letter").innerText(), /\d/);
  await text(data.cell.goToLock);
  await stage("cellLock");
  for (let i = 0; i < 4; i++) await click('.pad [aria-label="9"]');
  await next();
  await el(".bad").waitFor();
  assert.equal(await el(".bad").innerText(), data.cell.bad);
  assert.equal(await el(".digits input").inputValue(), "");
  await page.keyboard.type("20");
  await text(data.cell.reread);
  await page.reload();
  await text(data.cell.goToLock);
  assert.equal(await el(".digits input").inputValue(), "20");
  await page.keyboard.type("71");
  await page.keyboard.press("Enter");
  await reload("cellLock");
  await next();
  async function guardView(name, approved, active) {
    await el(".guard img:visible").first().waitFor();
    assert.equal(await el(".guard").count(), 5);
    assert.equal(await el(".guard.ahead").count(), active ? 1 : 0);
    assert.equal(await el(".guard .check").count(), approved);
    if (active) {
      assert.equal(await el(".ahead").getAttribute("data-guard"), active);
      assert.equal(await el("meter").getAttribute("value"), String(approved));
      if (approved < 5)
        await el(".negotiation button.primary:enabled").waitFor();
    }
    await page.evaluate(async () => {
      await Promise.all([...document.images].map((img) => img.decode()));
      await document.fonts.ready;
    });
    await el(".guards-room").evaluate((room) =>
      Promise.all(room.getAnimations({ subtree: true }).map((a) => a.finished)),
    );
    const variants = {
      tomas: "cookies",
      iveta: "thinking",
      jakub: "crate",
      eva: "book",
      julca: "keys",
    };
    for (const { id } of data.guards.profiles) {
      const variant = id === active ? (variants[id] ?? "front") : "front";
      await el(
        ".guard." + id + ' img[src$="' + id + "-" + variant + '.png"]:visible',
      ).waitFor();
    }
    assert.equal(await el(".guard img:visible").count(), 5);
    const room = await el(".guards-room").boundingBox();
    const { boxes, original } = await el(".guard img:visible").evaluateAll(
      (nodes) => {
        function bounds(img) {
          // Transparent borders can overlap even when the characters do not.
          const { width, height, left, top } = img.getBoundingClientRect();
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(width);
          canvas.height = Math.ceil(height);
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          const pixels = ctx.getImageData(
            0,
            0,
            canvas.width,
            canvas.height,
          ).data;
          let minX = width,
            maxX = 0,
            minY = height,
            maxY = 0;
          for (let y = 0; y < canvas.height; y++)
            for (let x = 0; x < canvas.width; x++) {
              if (pixels[(y * canvas.width + x) * 4 + 3] < 100) continue;
              minX = Math.min(minX, x);
              maxX = Math.max(maxX, x);
              minY = Math.min(minY, y);
              maxY = Math.max(maxY, y);
            }
          return {
            left: left + minX,
            right: left + maxX,
            top: top + minY,
            bottom: top + maxY,
          };
        }
        const front = document.querySelector(".ahead .front");
        return {
          boxes: nodes.map(bounds),
          original: front ? bounds(front) : null,
        };
      },
    );
    if (active) {
      const index = data.guards.profiles.findIndex((p) => p.id === active);
      const current = boxes[index];
      const delta = Math.max(2, (original.bottom - original.top) * 0.025);
      assert.ok(
        Math.abs(current.bottom - original.bottom) <= delta &&
          Math.abs(current.top - original.top) <= delta,
        JSON.stringify({ name, width, original, current }),
      );
    }
    for (const [i, box] of boxes.entries()) {
      const ratio = (box.bottom - box.top + 1) / room.height;
      const foreground = data.guards.profiles[i].id === active;
      assert.ok(
        foreground
          ? ratio >= 0.58 && ratio <= 0.65
          : ratio >= 0.4 && ratio <= 0.45,
        JSON.stringify({ name, width, i, ratio }),
      );

      assert.ok(
        box.bottom <= room.y + room.height &&
          box.bottom > room.y + room.height * 0.82 &&
          box.top >= room.y &&
          box.left >= room.x &&
          box.right <= room.x + room.width,
        name,
      );
      for (const other of boxes.slice(i + 1))
        assert.ok(
          other.left >= box.right || other.right <= box.left,
          name + " overlap " + width + " " + JSON.stringify([box, other]),
        );
    }
    assert.equal(await page.evaluate(() => document.body.scrollWidth), width);
    if (process.env.SHOTS)
      await page.screenshot({
        path: process.env.SHOTS + "/room-" + name + width + ".png",
        fullPage: true,
      });
  }
  await guardView("intro", 0, null);
  await el(".guard").evaluateAll((nodes) => {
    window.initialGuards = nodes;
  });
  await el(".guards-room").evaluate((room) => {
    window.movingSprites = [];
    room.addEventListener("transitionstart", (e) => {
      if (e.propertyName === "transform" && e.target.matches(".guard")) {
        window.movingSprites.push(
          getComputedStyle(e.target.querySelector(".front")).visibility,
        );
      }
    });
  });
  await next();
  for (const [i, profile] of data.guards.profiles.entries()) {
    await guardView(profile.id, i, profile.id);
    assert.ok(
      await el(".guard").evaluateAll((nodes) =>
        nodes.every((n, i) => n === window.initialGuards[i]),
      ),
    );
    if (i === 0) {
      await text(data.guards.helpTitle);
      await page.keyboard.press("Escape");
    }
    if (i === 2) {
      const poses = await page.evaluate(() => window.movingSprites);
      assert.ok(poses.every((v) => v === "visible"));
      if (width !== 320) assert.ok(poses.length >= 5);
      await page.reload();
      await guardView("resume", i, profile.id);
      await el(".guard").evaluateAll((nodes) => {
        window.initialGuards = nodes;
      });
    }
    await el(".negotiation .primary").dblclick();
    await el(".bribe-seal").waitFor();
    assert.equal(await el(".bribe-seal").getAttribute("aria-label"), data.guards.accepted);
    if (i < 4) assert.ok(await el(".negotiation .primary").isDisabled());
  }
  await stage("captainLock");
  await guardView("lock", 5, "julca");
  await el(".lock").evaluate((lock) => lock.scrollIntoView({ block: "end" }));
  const captain = await el(".ahead img:visible").boundingBox();
  assert.ok(
    captain.y >= 0 && captain.y + captain.height < height,
    "captain visible at keypad " + width,
  );
  if (process.env.SHOTS)
    await page.screenshot({
      path: process.env.SHOTS + "/keypad" + width + ".png",
    });
  const paste = (value) =>
    page.evaluate((v) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text", v);
      window.dispatchEvent(new ClipboardEvent("paste", { clipboardData }));
    }, value);
  await paste("0000");
  await next();
  await el(".bad").waitFor();
  await paste("5579");
  await next();
  await reload("captainLock");
  await text(ui.back);
  assert.equal(await el(".pad").count(), 0);
  await text(data.guards.confirmBribe);
  await page.keyboard.type("5579");
  await next();
  await next();
  await next();
  for (const [i, q] of data.quiz.questions.entries()) {
    if (i === 4) await stage("question");
    await el(".answer")
      .nth((q.correctIndex + 1) % 4)
      .dblclick();
    await text(data.quiz.retry);
    await el(".answer").nth(q.correctIndex).dblclick();
    if (i === 1) await reload("question");
    await next();
  }
  await stage("gateOpen");
  assert.ok((await el(".result").innerText()).includes("5/5"));
  await next();
  await page.reload();
  await stage("notice");
  assert.equal(
    await el("dl div")
      .filter({ hasText: "Odhalené indicie" })
      .locator("dd")
      .innerText(),
    "3/3",
  );
  await next();
  await stage("ruling");
  await next();
  await reload("gift");
  assert.equal(await el("a").count(), Number(!!tickets(gift).href));
  completed = await page.evaluate(() =>
    localStorage.getItem("vanocni-utek:v1"),
  );
  await click("header button");
  await text(ui.reset);
  await text(ui.cancel);
  await text(ui.resume);
  await el("main.gift").waitFor();
  await click("header button");
  await text(ui.reset);
  await text(ui.yes);
  await el("main.charge").waitFor();
  await page.close();
}
try {
  await Promise.all(
    [
      [360, 800],
      [390, 844],
      [375, 812],
      [430, 932],
      [320, 568],
      [768, 1024],
      [1280, 900],
    ].map((v) => run(...v)),
  );
  await checkTickets();
  const p = await browser.newPage();
  await p.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw Error();
      },
    }),
  );
  await p.goto(url);
  await p.locator("[role=alert]").waitFor();
  await p.locator(".primary").click();
  await p.locator("main.appeal").waitFor();
  assert.deepEqual(errors, []);
  console.log("OK");
} finally {
  await browser.close();
  server.close();
}
