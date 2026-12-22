import { createRoot } from "react-dom/client";
import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useState,
  useRef,
} from "react";
import { initial, restore, key, reducer, chapters } from "./game";
import { Art, Button, Modal } from "./components";
import { Court, Cell, Quiz, Finale } from "./screens";
import { Guards, preloadGuards } from "./Guards";
import data from "./data/game.json";
import "./style.css";
const { ui } = data;
function load() {
  try {
    return restore(localStorage.getItem(key));
  } catch {
    return initial;
  }
}
function App() {
  const [s, send] = useReducer(reducer, null, load);
  const [menu, set] = useState<"closed" | "open" | "confirm">("closed");
  const [error, warn] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const { step, questionIndex, escapedAt } = s,
    chapter = chapters[step];
  useLayoutEffect(() => {
    try {
      if (s === initial) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(s));
      warn(false);
    } catch {
      warn(true);
    }
  }, [s]);
  useEffect(() => {
    if (step !== "freedom") return;
    const delay = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : Math.min(2000, Math.max(0, escapedAt! + 2000 - Date.now()));
    const timer = setTimeout(() => send({ type: "notify" }), delay);
    return () => clearTimeout(timer);
  }, [step, escapedAt]);
  useEffect(() => {
    if (step === "cellLock" && s.cellSolved) preloadGuards();
  }, [step, s.cellSolved]);
  const screen =
    step === "captainLock" ? "guards" : step === "notice" ? "freedom" : step;
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    document.title = screen === "charge" ? ui.tribunal : ui.title;
  }, [screen, questionIndex]);
  useLayoutEffect(() => {
    if (step === "question" && s.selectedAnswer !== null)
      document.querySelector(".feedback")?.scrollIntoView({ block: "nearest" });
    if (step === "cellLock" || (step === "captainLock" && s.captainVerified)) {
      const el = document.querySelector<HTMLElement>(".lock h2");
      if (el) {
        el.tabIndex = -1;
        el.focus({ preventScroll: true });
        el.closest("section")?.scrollIntoView({ block: "nearest" });
      }
    }
  }, [step, s.selectedAnswer, s.cellSolved, s.captainVerified]);
  useLayoutEffect(() => {
    if (s.lockError)
      document
        .querySelector(".lock .bad")
        ?.scrollIntoView({ block: "nearest" });
  }, [s.lockError]);
  const Screen = [Court, Cell, Guards, Quiz, Finale][chapter];
  const close = () => set("closed");
  return (
    <main className={step}>
      <header>
        <Art
          path={
            "ui/banner-" +
            ["red", "blue", "green", "blue", "red"][chapter] +
            ".png"
          }
        />
        <div>
          <span>
            {ui.chapter.replace(
              "{roman}",
              ["I", "II", "III", "IV", "V"][chapter],
            )}
          </span>
          <h1 ref={heading} tabIndex={-1}>
            {ui.chapters[chapter]}
          </h1>
        </div>
        <button aria-label={ui.menu} onClick={() => set("open")}>
          <i />
        </button>
        <div className="progress">
          {ui.chapters.map((v, i) => (
            <b key={v} className={i <= chapter ? "lit" : ""} />
          ))}
        </div>
      </header>
      {error && <ResultWarning />}
      <Screen
        s={s}
        send={send}
        next={() =>
          send({
            type: "next",
            from: step,
            index: questionIndex,
            now: Date.now(),
          })
        }
      />
      {menu !== "closed" && (
        <Modal title={ui.menu} close={close}>
          {step !== "charge" && (
            <Art cls="logo" path="branding/title.png" alt={ui.title} />
          )}
          {menu === "open" ? (
            <>
              <Button primary onClick={close}>
                {ui.resume}
              </Button>
              <Button onClick={() => set("confirm")}>{ui.reset}</Button>
            </>
          ) : (
            <>
              <p>{ui.confirm}</p>
              <Button
                onClick={() => {
                  close();
                  send({ type: "reset" });
                }}
              >
                {ui.yes}
              </Button>
              <Button primary onClick={() => set("open")}>
                {ui.cancel}
              </Button>
            </>
          )}
        </Modal>
      )}
    </main>
  );
}
function ResultWarning() {
  return <p role="alert">{ui.storageError}</p>;
}
createRoot(document.getElementById("root")!).render(<App />);
