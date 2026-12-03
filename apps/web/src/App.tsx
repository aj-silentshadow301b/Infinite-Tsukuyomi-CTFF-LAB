import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import {
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import { api } from "./api";
import {
  Landing,
  AuthPage,
  Dashboard,
  LevelPage,
  ChallengeRoom,
  Archive,
  TeamPanel,
  Arena,
  Admin,
} from "./pages";
export interface Me {
  id: string;
  username: string;
  designation: string;
  role: string;
  reducedMotion: boolean;
}
const Ctx = createContext<{
  me: Me | null;
  ready: boolean;
  refresh: () => Promise<void>;
}>({ me: null, ready: false, refresh: async () => {} });
export const useMe = () => useContext(Ctx);
function Protected({ children }: { children: ReactNode }) {
  const { me, ready } = useMe();
  return !ready ? (
    <div className="loading" role="status">
      Connecting to the archive…
    </div>
  ) : me ? (
    <>{children}</>
  ) : (
    <Navigate to="/login" replace />
  );
}
export default function App() {
  const [me, setMe] = useState<Me | null>(null),
    [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(
    () => localStorage.getItem("tsk:motion") === "reduced",
  );
  const nav = useNavigate();
  const refresh = async () => {
    try {
      setMe(await api("/player/profile"));
    } catch {
      setMe(null);
    }
    setReady(true);
  };
  useEffect(() => {
    refresh();
  }, []);
  return (
    <Ctx.Provider value={{ me, ready, refresh }}>
      <div
        className={`moon-bg ${reduced ? "reduced" : ""}`}
        aria-hidden="true"
      />
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark">◉</span>
          <span>
            INFINITE<span className="brand-sub">TSUKUYOMI</span>
          </span>
        </Link>
        <nav aria-label="Main navigation">
          {me ? (
            <>
              <NavLink to="/dashboard">Story map</NavLink>
              <NavLink to="/archive">Archive</NavLink>
              <NavLink to="/arena">Arena</NavLink>
              <NavLink to="/team">Team</NavLink>
              {me.role !== "PLAYER" && <NavLink to="/admin">Admin</NavLink>}
              <button
                className="link"
                onClick={async () => {
                  await api("/auth/logout", "POST");
                  await refresh();
                  nav("/");
                }}
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login">Sign in</NavLink>
              <Link className="btn small-btn" to="/register">
                Enter the illusion
              </Link>
            </>
          )}
        </nav>
      </header>
      <main id="content">
        {
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/register" element={<AuthPage mode="register" />} />
            <Route
              path="/dashboard"
              element={
                <Protected>
                  <Dashboard />
                </Protected>
              }
            />
            <Route
              path="/levels/:id"
              element={
                <Protected>
                  <LevelPage />
                </Protected>
              }
            />
            <Route
              path="/challenge/:id"
              element={
                <Protected>
                  <ChallengeRoom />
                </Protected>
              }
            />
            <Route
              path="/archive"
              element={
                <Protected>
                  <Archive />
                </Protected>
              }
            />
            <Route
              path="/team"
              element={
                <Protected>
                  <TeamPanel />
                </Protected>
              }
            />
            <Route
              path="/arena"
              element={
                <Protected>
                  <Arena />
                </Protected>
              }
            />
            <Route
              path="/admin"
              element={
                <Protected>
                  <Admin />
                </Protected>
              }
            />
            <Route
              path="*"
              element={
                <div className="empty">
                  <h1>Signal lost.</h1>
                  <p>This record does not exist.</p>
                  <Link className="btn" to="/">
                    Return home
                  </Link>
                </div>
              }
            />
          </Routes>
        }
      </main>
      <footer>
        <Link to="/" className="footer-brand">
          INFINITE TSUKUYOMI
        </Link>
        <span>A fictional world. Real skills.</span>
        <label className="motion">
          <input
            type="checkbox"
            checked={reduced}
            onChange={(e) => {
              setReduced(e.target.checked);
              localStorage.setItem(
                "tsk:motion",
                e.target.checked ? "reduced" : "full",
              );
            }}
          />{" "}
          Reduce motion
        </label>
        <span className="signature">ALWINJO / SILENT SHADOW</span>
      </footer>
    </Ctx.Provider>
  );
}
