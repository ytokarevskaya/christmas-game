import test from "node:test";
import assert from "node:assert/strict";
import {
  reducer,
  initial,
  restore,
  duration,
  tickets,
  type Action,
  type Item,
} from "../src/game.ts";
import data from "../src/data/game.json" with { type: "json" };
const { guards, final } = data;
function play() {
  let s = initial;
  function send(a: Action) {
    s = reducer(s, a);
    assert.deepEqual(restore(JSON.stringify(s)), s);
    return s;
  }
  function next(now = 1000) {
    return send({ type: "next", now, from: s.step, index: s.questionIndex });
  }
  function court(index = 0) {
    next();
    send({ type: "appeal", index });
    send({ type: "appeal", index: 2 });
    assert.equal(s.appealIndex, index);
    next();
    next();
    assert.equal(s.step, "cellIntro");
    next();
  }
  function inspect(id: Item) {
    return send({ type: "inspect", id });
  }
  function code(value: string) {
    return send({ type: "code", value });
  }
  function cell() {
    inspect("book");
    send({ type: "navigate", to: "letter" });
    send({ type: "navigate", to: "cellLock" });
    code("2071");
    next();
    next();
  }
  function approve(i: number, checked = true) {
    return send({ type: "approve", id: guards.profiles[i].id, checked });
  }
  return { send, next, court, inspect, code, cell, approve };
}
test("Odvolání a nový začátek", () => {
  for (let i = 0; i < 4; i++) {
    const p = play();
    p.court(i);
    assert.equal(p.send({ type: "reset" }).step, "charge");
  }
  for (const raw of [
    null,
    "{",
    "{}",
    JSON.stringify({ ...initial, version: 2 }),
    JSON.stringify({ ...initial, step: "gift" }),
    JSON.stringify({ ...initial, inspectedIds: ["bed", "bed"] }),
  ])
    assert.equal(restore(raw), initial);
});
test("Předměty, opakované čtení, kód", () => {
  const p = play();
  p.court();
  for (const id of ["bowl", "bowl", "table", "bed", "window", "door"] as const)
    p.inspect(id);
  assert.equal(p.send({ type: "navigate", to: "letter" }).step, "explore");
  assert.equal(p.inspect("book").inspectedIds.length, 6);
  for (const to of ["letter", "explore", "letter", "cellLock"] as const)
    assert.equal(p.send({ type: "navigate", to }).step, to);
  assert.ok(p.code("0000").lockError);
  assert.equal(p.next().step, "cellLock");
  assert.ok(p.code("2071").cellSolved);
  for (const to of ["letter", "explore", "letter", "cellLock"] as const)
    assert.ok(p.send({ type: "navigate", to }).cellSolved);
});
test("Převod staršího postupu a zachování rozepsaného vstupu", () => {
  const p = play();
  p.court();
  p.inspect("book");
  assert.equal(p.send({ type: "navigate", to: "cellLock" }).step, "explore");
  const letter = p.send({ type: "navigate", to: "letter" });
  const legacy = { ...letter, step: "clues", cellDraft: undefined };
  assert.deepEqual(restore(JSON.stringify(legacy)), letter);
  assert.equal(
    restore(JSON.stringify({ ...legacy, inspectedIds: [] })),
    initial,
  );
  p.send({ type: "navigate", to: "cellLock" });
  p.send({ type: "cellInput", value: "20" });
  assert.equal(p.send({ type: "navigate", to: "letter" }).cellDraft, "20");
  assert.equal(p.send({ type: "navigate", to: "cellLock" }).cellDraft, "20");
  assert.equal(p.send({ type: "cellInput", value: "12345" }).cellDraft, "20");
  assert.equal(p.code("0028").cellDraft, "");
  assert.equal(p.code("0028").lockError, true);
  const solved = p.code(["20", "7", "1"].join(""));
  assert.ok(solved.cellSolved);
  assert.deepEqual(
    restore(JSON.stringify({ ...solved, cellDraft: undefined })),
    solved,
  );
  assert.equal(p.next().step, "guardsIntro");
});
test("Vyjednávání postupuje po jednom a naváže na starší souhlasy", () => {
  const p = play();
  p.court();
  p.cell();
  const start = p.approve(1);
  assert.deepEqual(start.approvedIds, []);
  const older = restore(
    JSON.stringify({ ...start, approvedIds: ["iveta", "eva"] }),
  );
  assert.equal(older.step, "guards");
  const resumed = reducer(older, {
    type: "approve",
    id: "tomas",
    checked: true,
  });
  assert.deepEqual(resumed.approvedIds, ["iveta", "eva", "tomas"]);
  assert.equal(
    reducer(resumed, { type: "approve", id: "julca", checked: true }),
    resumed,
  );
  assert.equal(
    reducer(resumed, { type: "approve", id: "jakub", checked: true })
      .approvedIds.length,
    4,
  );
  for (let i = 0; i < 5; i++) {
    const approved = p.approve(i);
    assert.equal(approved.approvedIds.length, i + 1);
    assert.equal(p.approve(i), approved);
  }
});
test("Kapitánka, odebrání souhlasu i po ověření", () => {
  const p = play();
  p.court();
  p.cell();
  for (let i = 0; i < 3; i++) p.approve(i);
  assert.equal(p.approve(4).approvedIds.length, 3);
  assert.equal(p.approve(3).approvedIds.length, 4);
  assert.equal(p.approve(4).step, "captainLock");
  assert.equal(p.code("1234").approvedIds.length, 5);
  assert.equal(p.next().step, "captainLock");
  assert.ok(p.code("5579").captainVerified);
  const s = p.approve(2, false);
  assert.equal(s.approvedIds.length, 3);
  assert.ok(
    !s.approvedIds.includes("julca") && !s.captainVerified && !s.lockError,
  );
  assert.equal(p.next().step, "guards");
});
test("Kvíz, duplicitní akce, čas, oznámení", () => {
  const p = play();
  p.court();
  p.cell();
  for (let i = 0; i < 5; i++) p.approve(i);
  p.code("5579");
  p.next();
  p.next();
  [1, 2, 1, 3, 0].forEach((index, question) => {
    const a = { type: "answer" as const, index: (index + 1) % 4, question };
    p.send(a);
    assert.equal(p.send(a).mistakes, question + 1);
    assert.equal(p.next().step, "question");
    p.send({ type: "retry" });
    p.send({ ...a, index });
    assert.ok(p.send(a).questionSolved);
    const after = p.next();
    assert.equal(after.step, question === 4 ? "gateOpen" : "question");
    assert.equal(
      p.send({ type: "next", index: question, from: "question", now: 1 }),
      after,
    );
  });
  const s = p.next(3724000);
  assert.equal(duration(s), "01:02:03");
  assert.equal(duration({ ...s, startedAt: 4000000 }), "00:00:00");
  assert.equal(p.send({ type: "notify" }).step, "notice");
  p.next();
  assert.equal(p.next().step, "gift");
  assert.equal(p.send({ type: "notify" }).escapedAt, s.escapedAt);
});
test("Pouze zabezpečený Disk a nezávislé náhradní údaje", () => {
  for (const ticketsUrl of [
    "",
    "javascript:void(0)",
    "http://drive.google.com/f",
    "https://drive.google.com.example/f",
    "https://evil@drive.google.com/f",
    "xxx",
  ])
    assert.deepEqual(tickets({ ticketsUrl, date: " ", venue: "sál" }), {
      href: "",
      date: final.fallback,
      venue: "sál",
    });
  const url = "https://drive.google.com/file/d/example/view?usp=sharing";
  assert.deepEqual(tickets({ ticketsUrl: url, date: "termín", venue: "" }), {
    href: url,
    date: "termín",
    venue: final.fallback,
  });
});
