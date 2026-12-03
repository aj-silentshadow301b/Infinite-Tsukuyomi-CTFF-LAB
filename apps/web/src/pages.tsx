import { FormEvent, useEffect, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { api } from "./api";
import { useMe } from "./App";
function useLoad<T>(path: string | null, revision = 0) {
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    if (path)
      api<T>(path)
        .then((d) => {
          if (active) setData(d);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    return () => {
      active = false;
    };
  }, [path, revision]);
  return { data, error, setData };
}
export function Terminal({ lines }: { lines: string[] }) {
  return (
    <pre className="terminal wrap" role="log">
      {lines.join("\n")}
    </pre>
  );
}
function Status({ error, loading }: { error?: string; loading?: boolean }) {
  return error ? (
    <p className="error" role="alert">
      {error}
    </p>
  ) : loading ? (
    <p role="status" className="loading">
      Retrieving archive records…
    </p>
  ) : null;
}
const chapterNames = [
  "The Awakening",
  "Lost Memories",
  "The Moon Cipher",
  "Ghost Network",
  "Fractured Identity",
  "The Silent Vault",
  "Reality Fracture",
  "The Last Awakening",
];
export function Landing() {
  const { me } = useMe();
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">A STORY-DRIVEN CAPTURE THE FLAG EXPERIENCE</p>
          <h1>
            Reality is the
            <br />
            first <em>illusion.</em>
          </h1>
          <p className="hero-description">
            The moon is watching. The archive is fractured.
            <br />
            Follow the signal, recover your memories, and learn the skills to
            see beyond the illusion.
          </p>
          <div className="actions">
            <Link className="btn" to={me ? "/dashboard" : "/register"}>
              {me ? "Continue your story" : "Begin your awakening"}
            </Link>
            <a className="btn ghost" href="#journey">
              Explore the journey
            </a>
          </div>
          <p className="hero-note">
            <span className="tiny-moon">◉</span> No downloads. No prior
            experience required.
          </p>
        </div>
        <div className="moon-scene" aria-hidden="true">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="moon">
            <div className="moon-ring" />
            <div className="moon-core" />
          </div>
          <span className="scene-label">THE ETERNAL ECLIPSE</span>
        </div>
      </section>
      <section className="intro-strip">
        <div>
          <b>08</b>
          <span>Story chapters</span>
        </div>
        <div>
          <b>16</b>
          <span>Progressive puzzles</span>
        </div>
        <div>
          <b>03</b>
          <span>Arena challenges</span>
        </div>
        <p>
          Decode the signal.
          <br />
          <strong>Question everything.</strong>
        </p>
      </section>
      <section id="journey" className="section-block">
        <div className="section-heading">
          <div>
            <p className="eyebrow">YOUR PATH THROUGH THE ILLUSION</p>
            <h2>Every answer opens a door.</h2>
          </div>
          <p>
            Start with the basics. Build your instincts.
            <br />
            Each chapter unlocks the next.
          </p>
        </div>
        <div className="chapter-preview">
          {chapterNames.map((n, i) => (
            <article key={n}>
              <span className="chapter-number">
                {String(i).padStart(2, "0")}
              </span>
              <h3>{n}</h3>
              <span className="small muted">
                {
                  [
                    "Encoding",
                    "Forensics",
                    "Cryptography",
                    "Web & networking",
                    "Identity & access",
                    "Binary & web",
                    "Evidence analysis",
                    "The final synthesis",
                  ][i]
                }
              </span>
            </article>
          ))}
        </div>
      </section>
      <section className="feature-grid">
        <article className="card">
          <span className="feature-symbol">⌘</span>
          <h3>Learn by investigating</h3>
          <p>
            Work through supplied evidence, reveal staged hints, and verify your
            answers. Story hints are free.
          </p>
        </article>
        <article className="card">
          <span className="feature-symbol">◇</span>
          <h3>Recover your memories</h3>
          <p>
            Complete a chapter to restore a fragment of the story. Your progress
            follows your account.
          </p>
        </article>
        <article className="card">
          <span className="feature-symbol">◎</span>
          <h3>Enter the arena</h3>
          <p>
            Play solo or with a team. Solve for points, weigh the cost of hints,
            and climb the leaderboard.
          </p>
        </article>
      </section>
      <section className="closing">
        <p className="eyebrow">THE SIGNAL HAS BEEN WAITING FOR YOU</p>
        <h2>Open your eyes.</h2>
        <Link className="btn" to={me ? "/dashboard" : "/register"}>
          Enter Infinite Tsukuyomi
        </Link>
        <p className="small muted">
          Practice only on supplied fictional evidence and systems you are
          authorized to test.
        </p>
      </section>
    </>
  );
}
export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { refresh } = useMe(),
    nav = useNavigate();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await api(`/auth/${mode}`, "POST", f);
      await refresh();
      nav("/dashboard");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="auth-layout">
      <div>
        <p className="eyebrow">YOUR CONNECTION TO THE ARCHIVE</p>
        <h1>
          {mode === "login"
            ? "Welcome back,\nsubject."
            : "Your awakening\nbegins here."}
        </h1>
        <p className="muted">
          Eight chapters. One fractured reality.
          <br />
          Your next discovery is waiting.
        </p>
        <div className="auth-orb" aria-hidden="true">
          ◉
        </div>
      </div>
      <form className="card auth-card" onSubmit={submit}>
        <p className="eyebrow">
          {mode === "login" ? "RESTORE SESSION" : "NEW SUBJECT"}
        </p>
        <h2>{mode === "login" ? "Sign in" : "Create your account"}</h2>
        <label>
          Email
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            maxLength={200}
          />
        </label>
        {mode === "register" && (
          <label>
            Username
            <input
              name="username"
              required
              pattern="[a-zA-Z0-9_]{3,24}"
              autoComplete="username"
            />
            <span className="small muted">
              3–24 letters, numbers, or underscores.
            </span>
          </label>
        )}
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            minLength={mode === "register" ? 10 : 1}
            maxLength={72}
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
          />
        </label>
        {mode === "register" && (
          <p className="small muted">
            Use 10–72 characters. We store your email, username, and a password
            hash.
          </p>
        )}
        <Status error={error} />
        <button className="btn full" disabled={busy}>
          {busy
            ? "Connecting…"
            : mode === "login"
              ? "Sign in"
              : "Begin your awakening"}
        </button>
        <p className="small">
          {mode === "login" ? "New to the archive? " : "Already a subject? "}
          <Link to={mode === "login" ? "/register" : "/login"}>
            {mode === "login" ? "Create an account" : "Sign in"}
          </Link>
        </p>
      </form>
    </section>
  );
}
export function Dashboard() {
  const { me } = useMe(),
    { data: levels, error } = useLoad<any[]>("/levels"),
    { data: progress } = useLoad<any>("/player/progress");
  return (
    <section>
      <div className="page-heading">
        <p className="eyebrow">SUBJECT / {me?.username}</p>
        <h1>The story map</h1>
        <p className="muted">
          Follow the signal. Complete each chapter to unlock the next.
        </p>
      </div>
      <div className="stats">
        <div>
          <strong>
            {progress?.solved ?? 0}
            <small>/ 16</small>
          </strong>
          <span>Signals decoded</span>
        </div>
        <div>
          <strong>{progress?.storyPoints ?? 0}</strong>
          <span>Story points</span>
        </div>
        <div>
          <strong>
            {levels?.filter((l) => l.completed).length ?? 0}
            <small>/ 8</small>
          </strong>
          <span>Memories restored</span>
        </div>
      </div>
      <Status error={error} loading={!levels} />
      <div className="story-grid">
        {levels?.map((l) => (
          <article
            key={l.id}
            className={`card chapter-card ${l.unlocked ? "" : "locked"}`}
          >
            <div className="card-top">
              <span className="chapter-number">
                {String(l.order).padStart(2, "0")}
              </span>
              <span className={`badge ${l.completed ? "success" : ""}`}>
                {l.completed ? "COMPLETE" : l.unlocked ? "AVAILABLE" : "LOCKED"}
              </span>
            </div>
            <h2>{l.title}</h2>
            <p className="muted">{l.summary}</p>
            <progress
              max={l.total || 1}
              value={l.done}
              aria-label={`${l.title} completion`}
            />
            <div className="card-bottom">
              <span className="small muted">
                {l.done} / {l.total} puzzles solved
              </span>
              {l.unlocked ? (
                <Link className="text-link" to={`/levels/${l.id}`}>
                  {l.completed ? "Revisit chapter" : "Enter chapter"}
                </Link>
              ) : (
                <span className="small muted">
                  Complete the previous chapter
                </span>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
export function LevelPage() {
  const { id } = useParams(),
    { data, error } = useLoad<any>(`/levels/${id}`);
  return (
    <section>
      <Link className="back" to="/dashboard">
        Story map
      </Link>
      <Status error={error} loading={!data} />
      {data && (
        <>
          <div className="page-heading">
            <p className="eyebrow">CHAPTER RECORD</p>
            <h1>{data.title}</h1>
            <p className="muted">{data.summary}</p>
          </div>
          <div className="story-grid">
            {data.challenges.map((c: any) => (
              <Link
                key={c.id}
                to={`/challenge/${c.id}`}
                className="card challenge-card"
              >
                <div className="card-top">
                  <span className="badge">{c.category}</span>
                  <span className={c.solved ? "success" : "muted"}>
                    {c.solved ? "Solved" : `${c.points} pts`}
                  </span>
                </div>
                <h2>{c.title}</h2>
                <p className="muted">Difficulty {c.difficulty} / 5</p>
                <span className="text-link">Open evidence</span>
              </Link>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
export function ChallengeRoom() {
  const { id } = useParams(),
    [qs] = useSearchParams(),
    competitionId = qs.get("competitionId") || undefined;
  const {
    data: c,
    error,
    setData,
  } = useLoad<any>(
    `/challenges/${id}${competitionId ? `?competitionId=${encodeURIComponent(competitionId)}` : ""}`,
  );
  const [flag, setFlag] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState(
    () => sessionStorage.getItem(`notes:${id}`) || "",
  );
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api(`/challenges/${id}/submit`, "POST", {
        flag,
        competitionId,
      });
      setMessage(
        r.correct
          ? r.alreadySolved
            ? "You have already solved this challenge."
            : `Flag accepted. ${r.progression ? "Chapter complete. A new memory awaits in your archive." : "Signal recovered."}`
          : "Flag rejected. Check your evidence and try again.",
      );
      if (r.correct) {
        setData({ ...c, solved: true });
        setFlag("");
      }
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function hint() {
    setBusy(true);
    try {
      const h = await api(`/challenges/${id}/hint`, "POST", { competitionId });
      setData({
        ...c,
        hints: c.hints.map((x: any) =>
          x.id === h.id ? { ...x, content: h.content } : x,
        ),
      });
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <Link className="back" to={competitionId ? "/arena" : "/dashboard"}>
        {competitionId ? "Competition arena" : "Story map"}
      </Link>
      <Status error={error} loading={!c} />
      {c && (
        <>
          <div className="page-heading">
            <p className="eyebrow">
              {c.category} / DIFFICULTY {c.difficulty}
            </p>
            <h1>{c.title}</h1>
            <span className={`badge ${c.solved ? "success" : ""}`}>
              {c.solved ? "SIGNAL RECOVERED" : `${c.points} POINTS`}
            </span>
          </div>
          <div className="room-grid">
            <div>
              <article className="card evidence">
                <p className="eyebrow">RECOVERED EVIDENCE</p>
                <p className="story">{c.story}</p>
                <pre className="terminal wrap">{c.description}</pre>
              </article>
              <form className="card" onSubmit={submit}>
                <label htmlFor="flag">Verify your flag</label>
                <div className="row">
                  <input
                    id="flag"
                    value={flag}
                    onChange={(e) => setFlag(e.target.value)}
                    placeholder="TSUKUYOMI{...}"
                    required
                    autoComplete="off"
                    maxLength={200}
                  />
                  <button className="btn" disabled={busy || c.solved}>
                    {c.solved ? "Solved" : "Submit flag"}
                  </button>
                </div>
                {message && (
                  <p
                    role="status"
                    className={c.solved ? "success" : "feedback"}
                  >
                    {message}
                  </p>
                )}
              </form>
            </div>
            <aside>
              <article className="card">
                <p className="eyebrow">GUIDANCE</p>
                <h2>A light in the dark</h2>
                <p className="small muted">
                  {competitionId
                    ? "Hints deduct points from this challenge. Your team shares hints and their cost. No hints can be purchased after solving."
                    : "Story hints are free. Reveal them one at a time."}
                </p>
                {c.hints.map((h: any) => (
                  <div className="hint" key={h.id}>
                    <strong>Hint {h.order}</strong>
                    <p>
                      {h.content ||
                        `Unrevealed${competitionId ? ` · ${h.cost} pts` : ""}`}
                    </p>
                  </div>
                ))}
                {!c.solved && c.hints.some((h: any) => !h.content) && (
                  <button
                    className="btn ghost full"
                    disabled={busy}
                    onClick={hint}
                  >
                    Reveal next hint
                  </button>
                )}
              </article>
              <article className="card">
                <label htmlFor="notes">Investigation notes</label>
                <textarea
                  id="notes"
                  rows={6}
                  value={notes}
                  onChange={(e) => {
                    setNotes(e.target.value);
                    sessionStorage.setItem(`notes:${id}`, e.target.value);
                  }}
                  placeholder="Record a clue, a theory, a next step…"
                />
                <p className="small muted">
                  Saved in this browser tab session.
                </p>
              </article>
            </aside>
          </div>
        </>
      )}
    </section>
  );
}
export function Archive() {
  const { data, error } = useLoad<any>("/player/inventory");
  return (
    <section>
      <div className="page-heading">
        <p className="eyebrow">EVIDENCE THAT REMAINS</p>
        <h1>Memory archive</h1>
        <p className="muted">
          Every completed chapter restores a fragment of your story.
        </p>
      </div>
      <Status error={error} loading={!data} />
      {data?.memories.length === 0 && (
        <div className="empty">
          <span className="feature-symbol">◇</span>
          <h2>No memories recovered. Yet.</h2>
          <p className="muted">
            Complete your first chapter to restore a memory.
          </p>
          <Link className="btn" to="/dashboard">
            Follow the signal
          </Link>
        </div>
      )}
      <div className="story-grid">
        {data?.memories.map((m: any) => (
          <article className="card memory" key={m.id}>
            <p className="eyebrow">{m.level}</p>
            <h2>{m.title}</h2>
            <blockquote>{m.body}</blockquote>
          </article>
        ))}
      </div>
      {data?.keys.length > 0 && (
        <div className="card">
          <h2>Reality keys</h2>
          <div className="actions">
            {data.keys.map((k: string) => (
              <span className="badge success" key={k}>
                {k}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
export function TeamPanel() {
  const [revision, setRevision] = useState(0),
    { me: account } = useMe(),
    { data: profile, error } = useLoad<any>("/player/profile", revision);
  const teamId = profile?.membership?.team?.id;
  const { data: team, error: teamError } = useLoad<any>(
    teamId ? `/teams/${teamId}` : null,
    revision,
  );
  const [name, setName] = useState(""),
    [code, setCode] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function run(path: string, body?: any) {
    setBusy(true);
    setMessage("");
    try {
      const r = await api(path, "POST", body);
      if (r.code)
        setMessage(
          `Single-use invite: ${r.code} · expires in ${r.expiresInHours} hours`,
        );
      setRevision((x) => x + 1);
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <div className="page-heading">
        <p className="eyebrow">NO ONE HAS TO AWAKEN ALONE</p>
        <h1>Your team</h1>
        <p className="muted">Share arena solves and compete under one name.</p>
      </div>
      <Status error={error || teamError} loading={!profile} />
      {team ? (
        <article className="card narrow">
          <p className="eyebrow">TEAM ROSTER</p>
          <h2>{team.name}</h2>
          {team.members.map((m: any) => (
            <p className="roster" key={m.userId}>
              <span>{m.username}</span>
              <span className="badge">
                {m.userId === team.leaderId ? "LEADER" : "MEMBER"}
              </span>
            </p>
          ))}
          {team.leaderId === account?.id && (
            <button
              className="btn"
              disabled={busy}
              onClick={() => run(`/teams/${team.id}/invite`)}
            >
              Generate invite
            </button>
          )}
          <p className="small muted">
            Creating a new invite replaces the previous unused code.
          </p>
        </article>
      ) : profile && !teamId ? (
        <div className="story-grid">
          <form
            className="card"
            onSubmit={(e) => {
              e.preventDefault();
              run("/teams", { name });
            }}
          >
            <h2>Start a team</h2>
            <label>
              Team name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                minLength={3}
                maxLength={32}
                required
              />
            </label>
            <button className="btn" disabled={busy}>
              Create team
            </button>
          </form>
          <form
            className="card"
            onSubmit={(e) => {
              e.preventDefault();
              run("/teams/join", { code });
            }}
          >
            <h2>Join your people</h2>
            <label>
              Invite code
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                minLength={6}
                maxLength={32}
                required
              />
            </label>
            <button className="btn ghost" disabled={busy}>
              Join team
            </button>
          </form>
        </div>
      ) : null}
      {message && (
        <p className="feedback" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
export function Arena() {
  const { data: comps, error } = useLoad<any[]>("/competitions");
  const [sel, setSel] = useState<any>(null),
    [board, setBoard] = useState<any[]>([]),
    [chals, setChals] = useState<any[] | null>(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function open(c: any) {
    setBusy(true);
    setSel(c);
    setMessage("");
    setChals(null);
    try {
      setBoard(await api(`/leaderboard/${c.id}`));
      try {
        setChals(await api(`/competitions/${c.id}/challenges`));
      } catch {}
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function join(asTeam: boolean) {
    setBusy(true);
    try {
      await api(`/competitions/${sel.id}/join`, "POST", { asTeam });
      await open(sel);
    } catch (e: any) {
      setMessage(e.message);
      setBusy(false);
    }
  }
  return (
    <section>
      <div className="page-heading">
        <p className="eyebrow">WHEN THE ECLIPSE BEGINS</p>
        <h1>Competition arena</h1>
        <p className="muted">
          Real scores. Shared discoveries. Every hint is a decision.
        </p>
      </div>
      <Status error={error} loading={!comps} />
      <div className="actions">
        {comps?.map((c) => (
          <button
            className={`btn ${sel?.id === c.id ? "" : "ghost"}`}
            disabled={busy}
            key={c.id}
            onClick={() => open(c)}
          >
            {c.name}
          </button>
        ))}
      </div>
      {comps?.length === 0 && <p>No competitions scheduled.</p>}
      {sel && (
        <>
          <article className="card">
            <p className="eyebrow">
              {new Date() < new Date(sel.startsAt)
                ? "UPCOMING"
                : new Date() > new Date(sel.endsAt)
                  ? "ENDED"
                  : "OPEN"}
            </p>
            <h2>{sel.name}</h2>
            <p className="small muted">
              {new Date(sel.startsAt).toLocaleString()} –{" "}
              {new Date(sel.endsAt).toLocaleString()}
            </p>
            <div className="actions">
              <button
                className="btn"
                disabled={busy || !!chals}
                onClick={() => join(false)}
              >
                Enter solo
              </button>
              <button
                className="btn ghost"
                disabled={busy || !!chals}
                onClick={() => join(true)}
              >
                Enter as team
              </button>
              <button
                className="link"
                disabled={busy}
                onClick={() => open(sel)}
              >
                Refresh scores
              </button>
            </div>
            <p className="small muted">
              Your entry type is fixed after joining. Team members must each
              enter as team.
            </p>
            {message && (
              <p role="status" className="error">
                {message}
              </p>
            )}
          </article>
          <div className="story-grid">
            {chals?.map((c) => (
              <Link
                className="card challenge-card"
                to={`/challenge/${c.id}?competitionId=${sel.id}`}
                key={c.id}
              >
                <span className="badge">{c.category}</span>
                <h2>{c.title}</h2>
                <p>
                  {c.points} pts · difficulty {c.difficulty}
                </p>
                <span className="text-link">Open evidence</span>
              </Link>
            ))}
          </div>
          <article className="card">
            <div className="section-heading">
              <h2>Leaderboard</h2>
              <span className="small muted">
                Points, then earliest final solve
              </span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Subject / team</th>
                    <th>Entry</th>
                    <th>Points</th>
                  </tr>
                </thead>
                <tbody>
                  {board.map((r) => (
                    <tr key={r.rank}>
                      <td>{String(r.rank).padStart(2, "0")}</td>
                      <td>{r.name}</td>
                      <td>{r.kind}</td>
                      <td className="success">{r.points}</td>
                    </tr>
                  ))}
                  {board.length === 0 && (
                    <tr>
                      <td colSpan={4} className="muted">
                        The board is quiet. Recover the first signal.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </article>
        </>
      )}
    </section>
  );
}
export function Admin() {
  const { me } = useMe(),
    [revision, setRevision] = useState(0),
    { data: list, error } = useLoad<any[]>(
      me?.role !== "PLAYER" ? "/admin/challenges" : null,
      revision,
    ),
    { data: levels } = useLoad<any[]>("/levels"),
    { data: comps } = useLoad<any[]>("/competitions");
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [mode, setMode] = useState("STORY");
  async function action(path: string, method: string, body: any) {
    setBusy(true);
    try {
      await api(path, method, body);
      setRevision((x) => x + 1);
      setMessage("Saved.");
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (me?.role === "PLAYER")
    return (
      <div className="empty">
        <h1>Restricted archive</h1>
        <p>Administrator access is required.</p>
      </div>
    );
  return (
    <section>
      <div className="page-heading">
        <p className="eyebrow">ARCHIVE KEEPER</p>
        <h1>Challenge control</h1>
      </div>
      <Status error={error} />
      {message && <p role="status">{message}</p>}
      <form
        className="card"
        onSubmit={(e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget));
          action("/admin/challenges", "POST", {
            ...f,
            difficulty: Number(f.difficulty),
            points: Number(f.points),
            levelId: mode === "STORY" ? f.scope : null,
            competitionId: mode === "COMPETITION" ? f.scope : null,
          });
        }}
      >
        <h2>Create a challenge</h2>
        <div className="form-grid">
          <label>
            Title
            <input name="title" required maxLength={120} />
          </label>
          <label>
            Category
            <input name="category" required maxLength={40} />
          </label>
          <label>
            Mode
            <select
              name="mode"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              <option>STORY</option>
              <option>COMPETITION</option>
            </select>
          </label>
          <label>
            {mode === "STORY" ? "Chapter" : "Competition"}
            <select name="scope" required>
              {(mode === "STORY" ? levels : comps)?.map((x: any) => (
                <option key={x.id} value={x.id}>
                  {x.title || x.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Difficulty
            <input
              name="difficulty"
              type="number"
              min={1}
              max={5}
              defaultValue={1}
              required
            />
          </label>
          <label>
            Points
            <input
              name="points"
              type="number"
              min={0}
              max={10000}
              defaultValue={100}
              required
            />
          </label>
        </div>
        <label>
          Story
          <textarea name="story" maxLength={2000} />
        </label>
        <label>
          Evidence / instructions
          <textarea name="description" maxLength={5000} required />
        </label>
        <label>
          Flag
          <input name="flag" required maxLength={200} autoComplete="off" />
        </label>
        <button className="btn" disabled={busy}>
          Save draft
        </button>
      </form>
      <article className="card">
        <h2>Published records & drafts</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Challenge</th>
                <th>Mode</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {list?.map((c) => (
                <tr key={c.id}>
                  <td>{c.title}</td>
                  <td>{c.mode}</td>
                  <td>{c.published ? "Published" : "Draft"}</td>
                  <td>
                    {me?.role === "ADMIN" && (
                      <button
                        className="link"
                        disabled={busy}
                        onClick={() =>
                          action(`/admin/challenges/${c.id}`, "PATCH", {
                            published: !c.published,
                          })
                        }
                      >
                        {c.published ? "Archive" : "Publish"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
      {me?.role === "ADMIN" && (
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget));
            action("/admin/competitions", "POST", {
              ...f,
              startsAt: new Date(String(f.startsAt)).toISOString(),
              endsAt: new Date(String(f.endsAt)).toISOString(),
            });
          }}
        >
          <h2>Schedule a competition</h2>
          <label>
            Name
            <input name="name" required maxLength={80} />
          </label>
          <div className="form-grid">
            <label>
              Starts (your local time)
              <input name="startsAt" type="datetime-local" required />
            </label>
            <label>
              Ends (your local time)
              <input name="endsAt" type="datetime-local" required />
            </label>
          </div>
          <button className="btn" disabled={busy}>
            Create competition
          </button>
        </form>
      )}
    </section>
  );
}
