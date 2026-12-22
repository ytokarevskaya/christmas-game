import data from "./data/game.json" with { type: "json" };
const { cell, guards, quiz, final } = data;
export const key = "vanocni-utek:v1";
export const chapters = {
  charge: 0,
  appeal: 0,
  transfer: 0,
  cellIntro: 1,
  explore: 1,
  letter: 1,
  cellLock: 1,
  guardsIntro: 2,
  guards: 2,
  captainLock: 2,
  quizIntro: 3,
  question: 3,
  gateOpen: 3,
  freedom: 4,
  notice: 4,
  ruling: 4,
  gift: 4,
} as const;
export type Step = keyof typeof chapters;
export type Item = keyof typeof cell.objects;
export interface State {
  version: 1;
  step: Step;
  startedAt: number | null;
  escapedAt: number | null;
  appealIndex: number | null;
  inspectedIds: Item[];
  letterRead: boolean;
  cellSolved: boolean;
  cellDraft: string;
  approvedIds: string[];
  captainVerified: boolean;
  lockError: boolean;
  questionIndex: number;
  selectedAnswer: number | null;
  questionSolved: boolean;
  mistakes: number;
}
export const initial: State = {
  version: 1,
  step: "charge",
  startedAt: null,
  escapedAt: null,
  appealIndex: null,
  inspectedIds: [],
  letterRead: false,
  cellSolved: false,
  cellDraft: "",
  approvedIds: [],
  captainVerified: false,
  lockError: false,
  questionIndex: 0,
  selectedAnswer: null,
  questionSolved: false,
  mistakes: 0,
};
export type Action =
  | { type: "next"; from: Step; now: number; index: number }
  | { type: "appeal"; index: number }
  | { type: "inspect"; id: Item }
  | { type: "navigate"; to: "explore" | "letter" | "cellLock" }
  | { type: "approve"; id: string; checked: boolean }
  | { type: "cellInput"; value: string }
  | { type: "code"; value: string }
  | { type: "answer"; index: number; question: number }
  | { type: "retry" | "edit" | "notify" | "reset" };
const ids = guards.profiles.map((p) => p.id);
// Older saves may contain approvals in any order. Keep them and fill the gaps.
export const currentGuard = (s: State) =>
  guards.profiles.find((p) => !s.approvedIds.includes(p.id)) ??
  guards.profiles[4];

const available = (s: State, id: string) =>
  ids.includes(id) &&
  (id !== "julca" || ids.slice(0, 4).every((i) => s.approvedIds.includes(i)));
const option = (i: unknown) =>
  Number.isInteger(i) && Number(i) >= 0 && Number(i) < 4;
export function reducer(s: State, a: Action): State {
  const { step, questionIndex, selectedAnswer, questionSolved } = s;
  const go = (step: Step, extra: Partial<State> = {}): State => ({
    ...s,
    step,
    lockError: false,
    ...extra,
  });
  switch (a.type) {
    case "reset":
      return initial;
    case "next":
      if (step !== a.from || questionIndex !== a.index) return s;
      switch (step) {
        case "charge":
          return go("appeal");
        case "appeal":
          if (s.appealIndex !== null) return go("transfer");
          break;
        case "transfer":
          return go("cellIntro", { startedAt: a.now });
        case "cellIntro":
          return go("explore");
        case "cellLock":
          if (s.cellSolved) return go("guardsIntro");
          break;
        case "guardsIntro":
          return go("guards");
        case "captainLock":
          if (s.approvedIds.length === 5 && s.captainVerified)
            return go("quizIntro");
          break;
        case "quizIntro":
          return go("question");
        case "question":
          if (questionSolved)
            return questionIndex === 4
              ? go("gateOpen")
              : go("question", {
                  questionIndex: questionIndex + 1,
                  selectedAnswer: null,
                  questionSolved: false,
                });
          break;
        case "gateOpen":
          return go("freedom", { escapedAt: a.now });
        case "notice":
          return go("ruling");
        case "ruling":
          return go("gift");
      }
      break;
    case "notify":
      if (step === "freedom") return go("notice");
      break;
    case "appeal":
      if (step === "appeal" && s.appealIndex === null && option(a.index))
        return { ...s, appealIndex: a.index };
      break;
    case "inspect":
      if (
        step === "explore" &&
        Object.hasOwn(cell.objects, a.id) &&
        !s.inspectedIds.includes(a.id)
      )
        return { ...s, inspectedIds: [...s.inspectedIds, a.id] };
      break;
    case "navigate":
      if (
        ["explore", "letter", "cellLock"].includes(step) &&
        s.inspectedIds.includes("book") &&
        (a.to === "letter" || s.letterRead)
      )
        return go(a.to, { letterRead: true });
      break;
    case "approve": {
      if (
        (step !== "guards" && step !== "captainLock") ||
        !available(s, a.id) ||
        (a.checked && currentGuard(s).id !== a.id) ||
        s.approvedIds.includes(a.id) === a.checked
      )
        return s;
      const approvedIds = a.checked
        ? [...s.approvedIds, a.id]
        : s.approvedIds.filter((i) => i !== a.id && i !== "julca");
      return go(approvedIds.length === 5 ? "captainLock" : "guards", {
        approvedIds,
        captainVerified: false,
      });
    }
    case "cellInput":
      if (step === "cellLock" && !s.cellSolved && /^\d{0,4}$/.test(a.value))
        return { ...s, cellDraft: a.value, lockError: false };
      break;
    case "edit":
      if (s.lockError) return { ...s, lockError: false };
      break;
    case "code":
      if (!/^\d{4}$/.test(a.value)) return s;
      if (step === "cellLock" && s.letterRead && !s.cellSolved)
        return {
          ...s,
          cellDraft: "",
          cellSolved: a.value === cell.code,
          lockError: a.value !== cell.code,
        };
      if (
        step === "captainLock" &&
        s.approvedIds.length === 5 &&
        !s.captainVerified
      )
        return {
          ...s,
          captainVerified: a.value === guards.code,
          lockError: a.value !== guards.code,
        };
      break;
    case "answer":
      if (
        step === "question" &&
        a.question === questionIndex &&
        selectedAnswer === null &&
        option(a.index)
      ) {
        const ok = quiz.questions[questionIndex].correctIndex === a.index;
        return {
          ...s,
          selectedAnswer: a.index,
          questionSolved: ok,
          mistakes: s.mistakes + (ok ? 0 : 1),
        };
      }
      break;
    case "retry":
      if (step === "question" && !questionSolved)
        return { ...s, selectedAnswer: null };
  }
  return s;
}

const natural = (v: unknown) => Number.isSafeInteger(v) && Number(v) >= 0;
const subset = (values: string[], choices: string[]) =>
  Array.isArray(values) &&
  new Set(values).size === values.length &&
  values.every((i) => choices.includes(i));
export function restore(raw: string | null): State {
  try {
    const saved = JSON.parse(raw ?? "null");
    if (saved?.version !== 1) return initial;
    // Older v1 saves have no draft and may still point to the retired step.
    const s: State = {
      cellDraft: "",
      ...saved,
      step: saved.step === "clues" ? "letter" : saved.step,
    };
    if (
      typeof s.step !== "string" ||
      !Object.hasOwn(chapters, s.step) ||
      Object.keys(s).length !== Object.keys(initial).length ||
      !Object.keys(initial).every((k) => Object.hasOwn(s, k))
    )
      return initial;
    const {
      step,
      questionIndex: q,
      selectedAnswer: i,
      approvedIds: approved,
    } = s;
    const chapter = chapters[step],
      started = chapter >= 1,
      ended = chapter === 4;
    const inQuiz = step === "question" || step === "gateOpen" || ended;
    if (
      !(started ? natural(s.startedAt) : s.startedAt === null) ||
      !(ended ? natural(s.escapedAt) : s.escapedAt === null) ||
      !(step === "charge"
        ? s.appealIndex === null
        : option(s.appealIndex) ||
          (step === "appeal" && s.appealIndex === null)) ||
      !subset(s.inspectedIds, Object.keys(cell.objects)) ||
      ((!started || step === "cellIntro") && s.inspectedIds.length) ||
      typeof s.letterRead !== "boolean" ||
      (s.letterRead
        ? !s.inspectedIds.includes("book")
        : chapter > 1 || ["letter", "cellLock"].includes(step)) ||
      typeof s.cellDraft !== "string" ||
      !/^\d{0,4}$/.test(s.cellDraft) ||
      (s.cellDraft !== "" && (!s.letterRead || s.cellSolved || s.lockError)) ||
      typeof s.cellSolved !== "boolean" ||
      (s.cellSolved
        ? chapter < 2 && (!s.letterRead || chapter !== 1)
        : chapter >= 2) ||
      !subset(approved, ids) ||
      approved.some((id) => !available(s, id)) ||
      ((chapter < 2 || step === "guardsIntro") && approved.length) ||
      (approved.length === 5) !== (step === "captainLock" || chapter >= 3) ||
      typeof s.captainVerified !== "boolean" ||
      (s.captainVerified ? approved.length !== 5 : chapter >= 3) ||
      typeof s.lockError !== "boolean" ||
      (s.lockError &&
        !(
          (step === "cellLock" && !s.cellSolved) ||
          (step === "captainLock" && !s.captainVerified)
        )) ||
      !natural(q) ||
      q > 4 ||
      !natural(s.mistakes) ||
      (i !== null && !option(i)) ||
      s.questionSolved !== (i === quiz.questions[q].correctIndex) ||
      (!inQuiz && (q || i !== null || s.mistakes)) ||
      (i !== null && !s.questionSolved && !s.mistakes) ||
      ((step === "gateOpen" || ended) && (q !== 4 || !s.questionSolved))
    )
      return initial;
    return s;
  } catch {
    return initial;
  }
}
export function duration(s: State) {
  const t = Math.floor(Math.max(0, s.escapedAt! - s.startedAt!) / 1000);
  return [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export function tickets({
  ticketsUrl,
  date,
  venue,
}: {
  ticketsUrl: string;
  date: string;
  venue: string;
}) {
  let href = "";
  try {
    const u = new URL(ticketsUrl);
    if (
      u.protocol === "https:" &&
      u.host === "drive.google.com" &&
      !u.username &&
      !u.password &&
      u.pathname !== "/"
    )
      href = ticketsUrl.trim();
  } catch {
    /* No link until configured */
  }
  return {
    href,
    date: date.trim() || final.fallback,
    venue: venue.trim() || final.fallback,
  };
}
