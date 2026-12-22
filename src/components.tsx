import {
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type Dispatch,
} from "react";
import data from "./data/game.json";
import type { State, Action } from "./game";
const { ui, cell, guards } = data;
export const asset = (path: string) =>
  import.meta.env.BASE_URL + "assets/" + path;
export type GameProps = { s: State; send: Dispatch<Action>; next: () => void };
export function Art({
  path,
  alt = "",
  cls = "",
}: {
  path: string;
  alt?: string;
  cls?: string;
}) {
  const [failed, set] = useState("");
  return failed === path ? (
    alt ? (
      <span>{alt}</span>
    ) : null
  ) : (
    <img
      className={cls}
      src={asset(path)}
      alt={alt}
      onError={() => set(path)}
    />
  );
}
export function Scene({
  name,
  sprite,
  children,
  open = false,
}: {
  name: string;
  sprite?: string;
  children?: ReactNode;
  open?: boolean;
}) {
  const [failed, set] = useState("");
  const gate = name === "gate-closed";
  return (
    <div className={"scene " + name} data-open={open}>
      <img
        className="ground"
        src={asset("scenes/" + name + ".png")}
        alt=""
        onError={() => set(name)}
      />
      {failed === name && <span className="missing">{ui.imageError}</span>}
      {gate && <Art path="scenes/gate-open.png" cls="open" />}
      {sprite && (
        <Art path={"characters/" + sprite + ".png"} cls={"sprite " + sprite} />
      )}
      {children}
    </div>
  );
}
type Content = { children: ReactNode };
export function Button({
  children,
  onClick,
  primary = false,
  disabled = false,
}: { onClick: () => void; primary?: boolean; disabled?: boolean } & Content) {
  return (
    <button
      className={primary ? "primary" : ""}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
export function Panel({
  title,
  children,
  face,
}: { title: string; face?: string } & Content) {
  return (
    <section className="panel">
      {face && (
        <Art path={"characters/marek-face-" + face + ".png"} cls="face" />
      )}
      <h2>{title}</h2>
      {children}
    </section>
  );
}
export function Paper({
  title,
  children,
  letter = false,
}: { title: string; letter?: boolean } & Content) {
  return (
    <article
      className={"paper " + (letter ? "letter" : "")}
      style={{ borderImageSource: "url(" + asset("ui/parchment.png") + ")" }}
    >
      {!letter && (
        <>
          <strong>{ui.tribunal}</strong>
          <div>{ui.caseNo}</div>
        </>
      )}
      <Art cls="flourish" path="ui/flourish.png" />
      <h2>{title}</h2>
      {children}
    </article>
  );
}
export function Fields({ rows }: { rows: string[][] }) {
  return (
    <dl>
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Result({ bad = false, children }: { bad?: boolean } & Content) {
  return (
    <div className={"result " + (bad ? "bad" : "")} role="status">
      {children}
    </div>
  );
}
export function Stamp({ name }: { name: string }) {
  return <Art path={"ui/stamp-" + name + ".svg"} cls="stamp" />;
}
export function Modal({
  title,
  close,
  children,
}: { title: string; close: () => void } & Content) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!,
      trigger = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      if (trigger instanceof HTMLElement)
        trigger.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="panel"
    >
      <h2>{title}</h2>
      {children}
      <Button onClick={close}>{ui.close}</Button>
    </dialog>
  );
}
export function Lock({ s, send, next }: GameProps) {
  const captain = s.step === "captainLock",
    solved = captain ? s.captainVerified : s.cellSolved;
  const text = captain ? guards : cell;
  const [captainDraft, setCaptainDraft] = useState("");
  const value = captain ? captainDraft : s.cellDraft;
  const input = useRef<HTMLInputElement>(null);
  function edit(v: string) {
    if (/^\d{0,4}$/.test(v)) {
      if (captain) {
        setCaptainDraft(v);
        send({ type: "edit" });
      } else send({ type: "cellInput", value: v });
    }
  }
  function check() {
    if (value.length === 4) {
      send({ type: "code", value });
      if (captain) setCaptainDraft("");
    }
  }
  useEffect(() => {
    if (solved) return;
    function key(e: KeyboardEvent) {
      if (
        document.querySelector("dialog[open]") ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      )
        return;
      if (/^\d$/.test(e.key)) edit(value + e.key);
      else if (e.key === "Backspace") edit(value.slice(0, -1));
      else if (e.key === "Delete") edit("");
      else if (
        e.key === "Enter" &&
        value.length === 4 &&
        !(e.target instanceof HTMLButtonElement)
      )
        check();
      else return;
      e.preventDefault();
    }
    function paste(e: ClipboardEvent) {
      if (document.querySelector("dialog[open]")) return;
      const v = e.clipboardData?.getData("text").trim();
      if (v && /^\d{4}$/.test(v)) {
        e.preventDefault();
        edit(v);
        input.current?.focus();
      }
    }
    window.addEventListener("keydown", key);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("paste", paste);
    };
  });
  return (
    <section className="panel lock">
      <Art
        path={"ui/lock-" + (solved ? "open" : "closed") + ".svg"}
        cls="icon"
      />
      <h2>{captain ? guards.pin : cell.lock}</h2>
      {!captain && !solved && <p>{cell.lockHint}</p>}
      {solved ? (
        <>
          <Result>{text.ok}</Result>
          <Button primary onClick={next}>
            {text.leave}
          </Button>
        </>
      ) : (
        <>
          <div className={"digits " + (s.lockError ? "shake" : "")}>
            <input
              ref={input}
              inputMode="none"
              autoComplete="off"
              maxLength={4}
              aria-label={ui.pin}
              value={value}
              onChange={(e) => edit(e.target.value)}
            />
            {[0, 1, 2, 3].map((i) => (
              <b key={i} aria-hidden>
                {value[i] || "·"}
              </b>
            ))}
          </div>
          {s.lockError && <Result bad>{text.bad}</Result>}
          <div className="pad">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", "×", "0", "⌫"].map(
              (k) => (
                <button
                  key={k}
                  aria-label={k === "×" ? ui.clear : k === "⌫" ? ui.erase : k}
                  onClick={() => {
                    edit(
                      k === "×"
                        ? ""
                        : k === "⌫"
                          ? value.slice(0, -1)
                          : value + k,
                    );
                    input.current?.focus({ preventScroll: true });
                  }}
                >
                  {k}
                </button>
              ),
            )}
          </div>
          <Button primary disabled={value.length !== 4} onClick={check}>
            {text.submit}
          </Button>
        </>
      )}
      {!captain && (
        <Button onClick={() => send({ type: "navigate", to: "letter" })}>
          {cell.reread}
        </Button>
      )}
    </section>
  );
}
