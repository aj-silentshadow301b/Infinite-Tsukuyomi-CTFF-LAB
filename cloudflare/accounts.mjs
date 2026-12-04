import { digest, fail, hex, id, json, short } from "./core.mjs";
const cookieName = "tsk_session";
const options = "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=";
function tokenFor(request) {
  return (request.headers.get("Cookie") || "")
    .split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(cookieName + "="))
    ?.slice(cookieName.length + 1);
}
export async function player(db, request) {
  const token = tokenFor(request);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) fail(401, "Unauthorized");
  const user = await db.first(
    "SELECT u.id,u.email,u.username,u.designation,u.role,u.reducedMotion FROM Session s JOIN User u ON u.id=s.userId WHERE s.token=? AND s.expires>?",
    await digest(token),
    Date.now(),
  );
  if (!user) fail(401, "Unauthorized");
  user.reducedMotion = !!user.reducedMotion;
  return user;
}
export async function account(db, env, request, path, body) {
  if (request.method !== "POST") fail(405, "Method not allowed");
  if (path === "logout") {
    const token = tokenFor(request);
    if (token)
      await db.run("DELETE FROM Session WHERE token=?", await digest(token));
    return json({ ok: true }, 200, {
      "Set-Cookie": cookieName + "=" + options + "0",
    });
  }
  const { email, password, username } = body;
  if (
    !short(email, 3, 200) ||
    !/^\S+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !short(password, 1, 72) ||
    new TextEncoder().encode(password).length > 72
  )
    fail(400, "Invalid credentials");
  const normalized = email.toLowerCase();
  const passwords = env.PASSWORDS.get(env.PASSWORDS.idFromName(normalized));
  async function passwordOperation(hash) {
    const response = await passwords.fetch("https://internal/password", {
      method: "POST",
      body: JSON.stringify({ password, hash }),
    });
    if (!response.ok) fail(503, "Authentication temporarily unavailable");
    return response.json();
  }
  let user;
  if (path === "register") {
    if (
      typeof username !== "string" ||
      !/^[a-zA-Z0-9_]{3,24}$/.test(username) ||
      password.length < 10
    )
      fail(400, "Invalid username or password");
    if (
      await db.first(
        "SELECT id FROM User WHERE email=? OR username=?",
        normalized,
        username,
      )
    )
      fail(409, "Account already exists");
    user = await db.first(
      "INSERT INTO User(id,email,username,passwordHash) VALUES(?,?,?,?) RETURNING id,username,designation",
      id(),
      normalized,
      username,
      await passwordOperation(),
    );
  } else if (path === "login") {
    user = await db.first(
      "SELECT id,username,designation,passwordHash FROM User WHERE email=?",
      normalized,
    );
    if (!user || !(await passwordOperation(user.passwordHash)))
      fail(401, "Invalid credentials");
    delete user.passwordHash;
  } else fail(404, "Not found");
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await db.run(
    "INSERT INTO Session(token,userId,expires) VALUES(?,?,?)",
    await digest(token),
    user.id,
    Date.now() + 604800000,
  );
  return json(user, path === "register" ? 201 : 200, {
    "Set-Cookie": cookieName + "=" + token + options + "604800",
  });
}
