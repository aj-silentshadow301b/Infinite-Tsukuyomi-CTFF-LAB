import { fail, hex, id, json, short, now } from "./core.mjs";
export async function teams(db, user, method, parts, body) {
  const [, teamId, action] = parts;
  if (method === "POST" && !teamId) {
    if (!short(body.name, 3, 32)) fail(400, "Invalid team name");
    const team = { id: id(), name: body.name };
    await db.batch([
      db.stmt(
        "INSERT INTO Team(id,name,leaderId) VALUES(?,?,?)",
        team.id,
        team.name,
        user.id,
      ),
      db.stmt(
        "INSERT INTO TeamMember(id,userId,teamId) VALUES(?,?,?)",
        id(),
        user.id,
        team.id,
      ),
    ]);
    return json(team, 201);
  }
  if (method === "POST" && teamId === "join") {
    if (!short(body.code, 6, 32)) fail(400, "Invalid code");
    if (await db.first("SELECT id FROM TeamMember WHERE userId=?", user.id))
      fail(409, "Already in a team");
    const t = now();
    const [joined] = await db.batch([
      db.stmt(
        "INSERT INTO TeamMember(id,userId,teamId) SELECT ?,?,id FROM Team WHERE inviteCode=? AND inviteExpires>? RETURNING teamId",
        id(),
        user.id,
        body.code,
        t,
      ),
      db.stmt(
        "UPDATE Team SET inviteCode=NULL,inviteExpires=NULL WHERE inviteCode=? AND inviteExpires>?",
        body.code,
        t,
      ),
    ]);
    if (!joined.results.length) fail(400, "Invalid or expired code");
    return json(
      await db.first(
        "SELECT id,name FROM Team WHERE id=?",
        joined.results[0].teamId,
      ),
    );
  }
  if (method === "POST" && action === "invite") {
    const code = hex(crypto.getRandomValues(new Uint8Array(6)));
    const team = await db.first(
      "UPDATE Team SET inviteCode=?,inviteExpires=? WHERE id=? AND leaderId=? RETURNING id",
      code,
      new Date(Date.now() + 86400000).toISOString(),
      teamId,
      user.id,
    );
    if (!team) fail(403, "Forbidden");
    return json({ code, expiresInHours: 24 });
  }
  if (method === "GET" && teamId && !action) {
    const team = await db.first(
      "SELECT t.id,t.name,t.leaderId FROM Team t JOIN TeamMember m ON m.teamId=t.id WHERE t.id=? AND m.userId=?",
      teamId,
      user.id,
    );
    if (!team) fail(403, "Forbidden");
    team.members = await db.all(
      "SELECT m.userId,u.username FROM TeamMember m JOIN User u ON u.id=m.userId WHERE m.teamId=?",
      teamId,
    );
    return json(team);
  }
  fail(404, "Not found");
}
