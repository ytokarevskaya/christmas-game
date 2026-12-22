import { useState, useLayoutEffect } from "react";
import data from "./data/game.json";
import gift from "./data/gift.json";
import spots from "../public/assets/prison-cell.json";
import { duration, tickets, type Item } from "./game";
import {
  Art,
  Button,
  Fields,
  Lock,
  Modal,
  Panel,
  Paper,
  Result,
  Scene,
  Stamp,
  type GameProps,
} from "./components";
const { ui, court, cell, quiz, final } = data;
export function Court({ s, send, next }: GameProps) {
  const choice = s.appealIndex === null ? null : court.appeals[s.appealIndex];
  return (
    <>
      <Scene name="courtroom" />
      {s.step === "charge" ? (
        <>
          <Paper title={court.heading}>
            <div className="indictment">
              <Art
                cls="portrait"
                path="characters/marek-portrait.png"
                alt={ui.nickname}
              />
              <Fields rows={court.fields} />
              <p>{court.decision}</p>
              <p className="sentence">{court.sentence}</p>
              <Stamp name="guilty" />
              <p className="signature">{court.signature}</p>
            </div>
          </Paper>
          <Button primary onClick={next}>
            {court.cta}
          </Button>
        </>
      ) : s.step === "appeal" ? (
        <Panel title={court.question} face="surprised">
          {choice ? (
            <>
              <Result>
                <strong>{choice.title}</strong>
                <p>{choice.response}</p>
                {s.appealIndex! < 2 && <Stamp name="rejected" />}
              </Result>
              <Button primary onClick={next}>
                {ui.next}
              </Button>
            </>
          ) : (
            court.appeals.map((v, index) => (
              <Button
                key={index}
                onClick={() => send({ type: "appeal", index })}
              >
                {v.answer}
              </Button>
            ))
          )}
        </Panel>
      ) : (
        <Panel title={court.transferTitle}>
          <p>{court.transfer}</p>
          <Button primary onClick={next}>
            {court.enter}
          </Button>
        </Panel>
      )}
    </>
  );
}
export function Cell(props: GameProps) {
  const { s, send, next } = props;
  const [item, setItem] = useState<Item | null>(null);
  const nav = (to: "letter" | "cellLock" | "explore") => {
    setItem(null);
    send({ type: "navigate", to });
  };
  const back = <Button onClick={() => nav("explore")}>{cell.start}</Button>;
  function targets(list: boolean) {
    return spots.map(({ id, label, x, y, w, h }) => {
      const seen = s.inspectedIds.includes(id as Item);
      return (
        <button
          key={id}
          className={(list ? "" : "spot ") + (seen ? "seen" : "")}
          aria-label={label}
          aria-pressed={seen}
          style={
            list
              ? undefined
              : { left: x + "%", top: y + "%", width: w + "%", height: h + "%" }
          }
          onClick={() => {
            send({ type: "inspect", id: id as Item });
            setItem(id as Item);
          }}
        >
          {list && label}
          {seen && <span aria-hidden> ✓</span>}
        </button>
      );
    });
  }
  switch (s.step) {
    case "cellIntro":
      return (
        <>
          <Scene name="prison-cell" sprite="marek-search" />
          <Panel title={cell.title}>
            <p>{cell.intro}</p>
            <Button primary onClick={next}>
              {cell.start}
            </Button>
          </Panel>
        </>
      );
    case "explore":
      return (
        <>
          <Scene name="prison-cell">{targets(false)}</Scene>
          <Panel title={cell.title}>
            <p>{cell.hint}</p>
            <strong role="status">
              {cell.count.replace("{count}", String(s.inspectedIds.length))}
            </strong>
            <details>
              <summary>{cell.list}</summary>
              <div className="list">{targets(true)}</div>
            </details>
            {s.letterRead && (
              <>
                <Button primary onClick={() => nav("cellLock")}>
                  {cell.goToLock}
                </Button>
                <Button onClick={() => nav("letter")}>{cell.read}</Button>
              </>
            )}
          </Panel>
          {item && (
            <Modal
              title={spots.find((p) => p.id === item)!.label}
              close={() => setItem(null)}
            >
              <p>{cell.objects[item]}</p>
              {item === "book" && (
                <>
                  <Art cls="icon" path="ui/letter.png" />
                  <h3>{cell.found}</h3>
                  <Button primary onClick={() => nav("letter")}>
                    {cell.read}
                  </Button>
                </>
              )}
              {item === "door" && s.letterRead && (
                <Button primary onClick={() => nav("cellLock")}>
                  {cell.lock}
                </Button>
              )}
            </Modal>
          )}
        </>
      );
    case "letter":
      return (
        <>
          <Scene name="prison-cell" sprite="marek-letter" />
          <Paper letter title={cell.letterTitle}>
            <p>{cell.letter.opening}</p>
            <ol type="I">
              {cell.letter.questions.map((question) => (
                <li key={question}>{question}</li>
              ))}
            </ol>
            <p>{cell.letter.closing}</p>
          </Paper>
          <Button primary onClick={() => nav("cellLock")}>
            {cell.goToLock}
          </Button>
          {back}
        </>
      );
    default:
      return <Lock {...props} />;
  }
}
export function Quiz({ s, send, next }: GameProps) {
  const [paused, pause] = useState(true);
  useLayoutEffect(() => {
    pause(true);
    const timer = setTimeout(() => pause(false), 300);
    return () => clearTimeout(timer);
  }, [s.step, s.questionIndex, s.selectedAnswer]);
  const q = quiz.questions[s.questionIndex],
    answered = s.selectedAnswer !== null;
  return (
    <>
      <Scene name="gate-closed" open={s.step === "gateOpen"} />
      {s.step === "quizIntro" ? (
        <Panel title={ui.chapters[3]}>
          <p>{quiz.intro}</p>
          <Button primary onClick={next}>
            {quiz.start}
          </Button>
        </Panel>
      ) : s.step === "question" ? (
        <Panel
          title={quiz.count.replace("{n}", String(s.questionIndex + 1))}
          face="thinking"
        >
          <p>{q.question}</p>
          {q.answers.map((answer, index) => (
            <button
              className={
                "answer " +
                (s.selectedAnswer === index
                  ? s.questionSolved
                    ? "right"
                    : "wrong"
                  : "")
              }
              key={answer}
              disabled={answered || paused}
              onClick={() =>
                send({ type: "answer", index, question: s.questionIndex })
              }
            >
              <b>{"ABCD"[index]}</b>
              {answer}
            </button>
          ))}
          {answered && (
            <div className="feedback">
              <Result bad={!s.questionSolved}>
                {s.questionSolved ? q.ok : q.bad}
              </Result>
              {s.questionSolved ? (
                <Button primary disabled={paused} onClick={next}>
                  {s.questionIndex === 4 ? quiz.finish : quiz.next}
                </Button>
              ) : (
                <Button
                  primary
                  disabled={paused}
                  onClick={() => send({ type: "retry" })}
                >
                  {quiz.retry}
                </Button>
              )}
            </div>
          )}
        </Panel>
      ) : (
        <Panel title={quiz.title}>
          <Result>
            {quiz.result}
            <br />
            {quiz.errors.replace("{count}", String(s.mistakes))}
            <Stamp name="approved" />
          </Result>
          <p>{quiz.outro}</p>
          <Button primary onClick={next}>
            {quiz.leave}
          </Button>
        </Panel>
      )}
    </>
  );
}
export function Finale({ s, next }: GameProps) {
  if (s.step === "freedom" || s.step === "notice")
    return (
      <>
        <Scene name="freedom" sprite="marek-victory" />
        <Panel title={final.title}>
          <p>{final.intro}</p>
          <Fields
            rows={final.stats.map(([k, v]) => [
              k,
              v.replace("{time}", duration(s)),
            ])}
          />
          <p>{final.congrats}</p>
          <div role="status">
            {s.step === "notice" && (
              <div className="message">
                <Art path="ui/wax-seal.png" cls="icon" />
                {final.notice}
                <Button primary onClick={next}>
                  {final.open}
                </Button>
              </div>
            )}
          </div>
        </Panel>
      </>
    );
  if (s.step === "ruling")
    return (
      <>
        <Paper title={final.rulingTitle}>
          <p>{final.ruling}</p>
          <h2 className="sentence">{final.penalty}</h2>
          <p>{final.postscript}</p>
          <Art path="ui/wax-seal.png" cls="icon" />
        </Paper>
        <Button primary onClick={next}>
          {final.reveal}
        </Button>
      </>
    );
  const { href, date, venue } = tickets(gift);
  return (
    <div className="reward">
      <Paper title={final.conditions}>
        <Fields rows={final.fields} />
        <section className="program">
          <Art path="ui/star.png" cls="icon" />
          {final.program}
          <h2>{final.show}</h2>
          <em>{final.tagline}</em>
        </section>
        <Fields
          rows={[
            [final.dateLabel, date],
            [final.venueLabel, venue],
          ]}
        />
        {href ? (
          <a
            className="primary"
            href={href}
            target="_blank"
            rel="noopener noreferrer"
          >
            {final.download}
            <br />
            {final.format}
          </a>
        ) : (
          <p className="sentence">{final.missing}</p>
        )}
        <em>{final.noAppeal}</em>
        <p className="sign">
          {final.greeting}
          <br />
          {final.sign}
        </p>
      </Paper>
    </div>
  );
}
