import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Art,
  asset,
  Button,
  Lock,
  Modal,
  Panel,
  Scene,
  Stamp,
  type GameProps,
} from "./components";
import { currentGuard, type State } from "./game";
import data from "./data/game.json";
const { guards, ui } = data;
const front = (id: string) => "characters/" + id + "-front.png";
const poses: Record<string, string> = {
  tomas: "characters/tomas-cookies.png",
  iveta: "characters/iveta-thinking.png",
  jakub: "characters/jakub-crate.png",
  eva: "characters/eva-book.png",
  julca: "characters/julca-keys.png",
};
const portrait = (id: string) => "characters/" + id + "-portrait.png";

function warm(path: string) {
  const image = new Image();
  image.src = asset(path);
}
export function preloadGuards() {
  guards.profiles.forEach(({ id }) => warm(front(id)));
  Object.values(poses).forEach(warm);
  warm("scenes/guards-room.png");
}

function GuardSprite({ id, name }: { id: string; name: string }) {
  const [ready, setReady] = useState(false);
  const pose = poses[id];
  return (
    <>
      <Art path={front(id)} alt={name} cls="front" />
      {pose && (
        <img
          className={ready ? "pose ready" : "pose"}
          src={asset(pose)}
          alt={name}
          onLoad={() => setReady(true)}
        />
      )}
    </>
  );
}

function GuardsScene({ s, active }: { s: State; active: string | null }) {
  // Reserve the middle of the carpet for the negotiator.
  const background = guards.profiles.filter((p) => p.id !== active);
  const slots = active ? [0, 1, 3, 4] : [0, 1, 2, 3, 4];
  return (
    <Scene name="guards-room">
      {guards.profiles.map(({ id, name }) => {
        const ahead = id === active;
        const paid = s.approvedIds.includes(id);
        return (
          <div
            key={id}
            className={"guard " + id + (ahead ? " ahead" : "")}
            data-guard={id}
            data-slot={
              ahead ? 2 : slots[background.findIndex((p) => p.id === id)]
            }
          >
            <GuardSprite id={id} name={name} />
            {paid && (
              <span
                className="check"
                role="img"
                aria-label={name + " – " + guards.accepted}
              />
            )}
          </div>
        );
      })}
    </Scene>
  );
}

export function Guards(props: GameProps) {
  const { s, send, next } = props;
  const intro = s.step === "guardsIntro";
  const complete = s.step === "captainLock";
  const count = s.approvedIds.length;
  const guard = currentGuard(s);
  const active = intro ? null : guard.id;
  const previous = useRef({ active, count });
  const [help, setHelp] = useState(false);
  const [moving, setMoving] = useState(false);
  const [stamp, setStamp] = useState(false);
  const scene = useRef<HTMLDivElement>(null);
  const last = s.approvedIds.at(-1);

  useEffect(() => {
    warm("ui/stamp-bribed.svg");
  }, []);
  useEffect(() => {
    const following = guards.profiles.find(
      (p) => p.id !== active && !s.approvedIds.includes(p.id),
    );
    if (following) warm(portrait(following.id));
  }, [active, s.approvedIds]);

  useLayoutEffect(() => {
    const { active: from, count: before } = previous.current;
    previous.current = { active, count };
    if (from === active && before === count) return;
    if (
      from !== null &&
      scene.current &&
      scene.current.getBoundingClientRect().top < 0
    )
      scene.current.scrollIntoView({ block: "start" });
    setStamp(count > before);
    setMoving(true);
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    // Slow frames can push the last animation frame past the nominal duration.
    let cancelled = false;
    const timer = setTimeout(
      async () => {
        const transitions =
          scene.current?.getAnimations({ subtree: true }) ?? [];
        await Promise.allSettled(
          transitions.map((animation) => animation.finished),
        );
        if (!cancelled) {
          setMoving(false);
          setStamp(false);
        }
      },
      reduced ? 320 : 820,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, count]);

  return (
    <>
      <div className="guard-stage" ref={scene}>
        <GuardsScene s={s} active={active} />
        {(stamp || complete) && (
          <div
            className="bribe-seal"
            role="status"
            aria-label={guards.accepted}
          >
            <Stamp name="bribed" />
          </div>
        )}
      </div>
      {intro ? (
        <Panel title={guards.title}>
          <p>{guards.intro}</p>
          <Button primary onClick={next}>
            {guards.start}
          </Button>
        </Panel>
      ) : (
        <>
          <section
            className={
              "panel negotiation" + (active === "julca" ? " captain" : "")
            }
          >
            <h2>{guards.heading}</h2>
            <div className="rate" role="status">
              {guards.rate.replace("{percent}", String(count * 20))}
              <meter
                min="0"
                max="5"
                value={count}
                aria-label={guards.heading}
              />
            </div>
            <div className="profile" aria-live="polite">
              <Art path={portrait(guard.id)} alt={guard.name} />
              <div>
                <h3>{guard.rank}</h3>
                {guard.description}
              </div>
            </div>
            {!complete && (
              <Button
                primary
                disabled={moving}
                onClick={() =>
                  send({ type: "approve", id: guard.id, checked: true })
                }
              >
                {guards.confirmBribe}
              </Button>
            )}
            {complete && <p role="status">{guards.complete}</p>}
            {!complete && <p>{guards.hint}</p>}
            <Button onClick={() => setHelp(true)}>{guards.helpTitle}</Button>
            {help && (
              <Modal title={guards.helpTitle} close={() => setHelp(false)}>
                <p>{guards.help}</p>
              </Modal>
            )}
            {last && (
              <Button
                disabled={moving}
                onClick={() =>
                  send({ type: "approve", id: last, checked: false })
                }
              >
                {ui.back}
              </Button>
            )}
          </section>
          {complete && <Lock {...props} />}
        </>
      )}
    </>
  );
}
