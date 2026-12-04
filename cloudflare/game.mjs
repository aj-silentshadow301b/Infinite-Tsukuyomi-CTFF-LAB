import { digest, fail, id, json, limited, now, short, uuid } from "./core.mjs";
const visible = "c.id,c.title,c.category,c.difficulty,c.points";
const openLevel =
  'SELECT id FROM (SELECT id FROM Level ORDER BY "order" LIMIT 1) UNION SELECT levelId FROM Unlock WHERE userId=?';
const levelStats =
  "SELECT l.*, count(c.id) AS total,count(s.id) AS done FROM Level l LEFT JOIN Challenge c ON c.levelId=l.id AND c.published=1 AND c.mode='STORY' LEFT JOIN Solve s ON s.challengeId=c.id AND s.userId=? AND s.competitionId IS NULL GROUP BY l.id ORDER BY l.\"order\"";
async function challenge(
  db,
  userId,
  method,
  challengeId,
  action,
  competitionId,
  body,
) {
  const c = await db.first(
    "SELECT * FROM Challenge WHERE id=? AND published=1",
    challengeId,
  );
  if (!c) fail(404, "Not found");
  let teamId = null,
    scope;
  if (c.mode === "STORY") {
    if (
      !(await db.first(
        "SELECT 1 FROM (" + openLevel + ") WHERE id=?",
        userId,
        c.levelId,
      ))
    )
      fail(404, "Not found");
    competitionId = null;
    scope = "story:" + userId + ":" + c.id;
  } else {
    if (!uuid(competitionId) || competitionId !== c.competitionId)
      fail(404, "Not found");
    const entry = await db.first(
      "SELECT e.teamId FROM CompetitionEntry e JOIN Competition a ON a.id=e.competitionId WHERE e.userId=? AND e.competitionId=? AND ? BETWEEN a.startsAt AND a.endsAt AND (e.teamId IS NULL OR EXISTS(SELECT 1 FROM TeamMember m WHERE m.userId=e.userId AND m.teamId=e.teamId))",
      userId,
      competitionId,
      now(),
    );
    if (!entry) fail(404, "Not found");
    teamId = entry.teamId;
    scope = ["comp", competitionId, teamId ?? userId, c.id].join(":");
  }
  if (method === "GET" && !action) {
    const hints = await db.all(
      'SELECT h.id,h."order",h.cost,CASE WHEN u.id IS NOT NULL THEN h.content END content FROM Hint h LEFT JOIN HintUse u ON u.scopeKey=?||h.id WHERE h.challengeId=? ORDER BY h."order"',
      scope + ":hint:",
      c.id,
    );
    const solved = !!(await db.first(
      "SELECT id FROM Solve WHERE scopeKey=?",
      scope,
    ));
    const { id, title, category, difficulty, points, description, story } = c;
    return json({
      id,
      title,
      category,
      difficulty,
      points,
      description,
      story,
      hints,
      solved,
    });
  }
  if (method === "POST" && action === "hint") {
    const row = await db.first(
      'INSERT INTO HintUse(id,userId,hintId,scopeKey) SELECT ?,?,h.id,?||h.id FROM Hint h WHERE h.challengeId=? AND NOT EXISTS (SELECT 1 FROM Solve WHERE scopeKey=?) AND NOT EXISTS (SELECT 1 FROM HintUse WHERE scopeKey=?||h.id) ORDER BY h."order" LIMIT 1 RETURNING hintId',
      id(),
      userId,
      scope + ":hint:",
      c.id,
      scope,
      scope + ":hint:",
    );
    if (!row) fail(409, "Challenge solved or no more hints");
    return json(
      await db.first(
        'SELECT id,"order",cost,content FROM Hint WHERE id=?',
        row.hintId,
      ),
    );
  }
  if (method === "POST" && action === "submit") {
    await limited(db, "submit:" + userId, 60, 10);
    if (!short(body.flag, 1, 200)) fail(400, "Invalid submission");
    if (await db.first("SELECT id FROM Solve WHERE scopeKey=?", scope))
      return json({ correct: true, alreadySolved: true });
    const correct =
      (await digest(c.flagSalt + body.flag.trim())) === c.flagHash;
    const queries = [
      db.stmt(
        "INSERT INTO Submission(id,userId,teamId,challengeId,competitionId,correct) VALUES(?,?,?,?,?,?)",
        id(),
        userId,
        teamId,
        c.id,
        competitionId,
        Number(correct),
      ),
    ];
    if (correct) {
      queries.push(
        db.stmt(
          "INSERT INTO Solve(id,scopeKey,userId,teamId,challengeId,competitionId,points) SELECT ?,?,?,?,?,?,max(0,?-CASE WHEN ? IS NULL THEN 0 ELSE (SELECT coalesce(sum(h.cost),0) FROM HintUse u JOIN Hint h ON h.id=u.hintId WHERE u.scopeKey=?||h.id) END) ON CONFLICT(scopeKey) DO NOTHING RETURNING id",
          id(),
          scope,
          userId,
          teamId,
          c.id,
          competitionId,
          c.points,
          competitionId,
          scope + ":hint:",
        ),
      );
      if (!competitionId)
        queries.push(
          db.stmt(
            'INSERT INTO Unlock(id,userId,levelId) SELECT ?,?,l.id FROM Level l WHERE l."order">(SELECT "order" FROM Level WHERE id=?) AND NOT EXISTS(SELECT 1 FROM Challenge c WHERE c.levelId=? AND c.published=1 AND c.mode=\'STORY\' AND NOT EXISTS(SELECT 1 FROM Solve s WHERE s.userId=? AND s.challengeId=c.id AND s.competitionId IS NULL)) ORDER BY l."order" LIMIT 1 ON CONFLICT(userId,levelId) DO NOTHING RETURNING levelId',
            id(),
            userId,
            c.levelId,
            c.levelId,
            userId,
          ),
        );
    }
    const result = await db.batch(queries);
    if (!correct)
      return json({ correct: false, message: "[VERIFICATION] rejected" });
    if (!result[1].results.length)
      return json({ correct: true, alreadySolved: true });
    const next = result[2]?.results[0]?.levelId ?? null;
    return json({
      correct: true,
      message: "[VERIFICATION] accepted",
      newlyUnlockedLevelId: next,
      progression: next ? "[REALITY GATE] next chapter available" : undefined,
    });
  }
  fail(404, "Not found");
}
export async function game(db, user, method, parts, url, body) {
  const [area, key, action] = parts,
    uid = user.id;
  if (area === "challenges" && key)
    return challenge(
      db,
      uid,
      method,
      key,
      action,
      method === "GET"
        ? url.searchParams.get("competitionId")
        : body.competitionId,
      body,
    );
  if (method === "POST" && area === "competitions" && action === "join") {
    if (
      !(await db.first(
        "SELECT id FROM Competition WHERE id=? AND endsAt>=?",
        key,
        now(),
      ))
    )
      fail(404, "Not found");
    const membership =
      body.asTeam === true
        ? await db.first("SELECT teamId FROM TeamMember WHERE userId=?", uid)
        : null;
    if (body.asTeam === true && !membership) fail(400, "You are not in a team");
    await db.run(
      "INSERT INTO CompetitionEntry(id,competitionId,userId,teamId) VALUES(?,?,?,?) ON CONFLICT(competitionId,userId) DO NOTHING",
      id(),
      key,
      uid,
      membership?.teamId ?? null,
    );
    return json({ joined: true });
  }
  if (method !== "GET") fail(404, "Not found");
  if (area === "player" && key === "profile") {
    const membership = await db.first(
      "SELECT t.id,t.name FROM TeamMember m JOIN Team t ON t.id=m.teamId WHERE m.userId=?",
      uid,
    );
    return json({
      ...user,
      membership: membership
        ? { userId: uid, teamId: membership.id, team: membership }
        : null,
    });
  }
  if (area === "player" && key === "progress") {
    const solves = await db.all(
      "SELECT challengeId,points,createdAt FROM Solve WHERE userId=? AND competitionId IS NULL ORDER BY createdAt",
      uid,
    );
    return json({
      solved: solves.length,
      storyPoints: solves.reduce((n, x) => n + x.points, 0),
      solves,
    });
  }
  if (area === "player" && key === "inventory") {
    const complete = (await db.all(levelStats, uid)).filter(
      (l) => l.total && l.total === l.done,
    );
    const all = await db.all(
      "SELECT m.id,m.levelId,l.title level,m.title,m.body FROM Memory m JOIN Level l ON l.id=m.levelId",
    );
    return json({
      memories: complete.flatMap((l) =>
        all.filter((m) => m.levelId === l.id).map(({ levelId, ...m }) => m),
      ),
      keys: complete.map((l) => l.storyKey),
    });
  }
  if (area === "levels" && !key) {
    const open = new Set((await db.all(openLevel, uid)).map((l) => l.id));
    return json(
      (await db.all(levelStats, uid)).map(
        ({ id, title, order, summary, total, done }) => ({
          id,
          title,
          order,
          summary: open.has(id) ? summary : "[RECORD LOCKED]",
          unlocked: open.has(id),
          total,
          done,
          completed: !!total && total === done,
        }),
      ),
    );
  }
  if (area === "levels" && key) {
    const level = await db.first(
      "SELECT id,title,summary FROM Level WHERE id=? AND id IN (" +
        openLevel +
        ")",
      key,
      uid,
    );
    if (!level) fail(403, "Level locked");
    const rows = await db.all(
      "SELECT " +
        visible +
        ",EXISTS(SELECT 1 FROM Solve WHERE userId=? AND challengeId=c.id AND competitionId IS NULL) solved FROM Challenge c WHERE c.published=1 AND c.mode='STORY' AND c.levelId=? ORDER BY c.id",
      uid,
      key,
    );
    return json({
      ...level,
      challenges: rows.map((c) => ({ ...c, solved: !!c.solved })),
    });
  }
  if (area === "challenges")
    return json(
      await db.all(
        "SELECT " +
          visible +
          ",c.levelId FROM Challenge c WHERE published=1 AND mode='STORY' AND levelId IN (" +
          openLevel +
          ") ORDER BY c.id",
        uid,
      ),
    );
  if (area === "competitions") {
    if (!key)
      return json(await db.all("SELECT * FROM Competition ORDER BY startsAt"));
    const comp = await db.first("SELECT * FROM Competition WHERE id=?", key);
    if (!comp) fail(404, "Not found");
    if (!action) return json({ ...comp, serverTime: now() });
    if (action === "challenges") {
      if (
        now() < comp.startsAt ||
        now() > comp.endsAt ||
        !(await db.first(
          "SELECT id FROM CompetitionEntry WHERE userId=? AND competitionId=?",
          uid,
          key,
        ))
      )
        fail(403, "Forbidden");
      return json(
        await db.all(
          "SELECT " +
            visible +
            " FROM Challenge c WHERE published=1 AND mode='COMPETITION' AND competitionId=?",
          key,
        ),
      );
    }
  }
  if (area === "leaderboard" && key) {
    const rows = await db.all(
      "SELECT coalesce(t.name,u.username) name,CASE WHEN s.teamId IS NULL THEN 'solo' ELSE 'team' END kind,sum(s.points) points,max(s.createdAt) lastSolve FROM Solve s JOIN User u ON u.id=s.userId LEFT JOIN Team t ON t.id=s.teamId WHERE s.competitionId=? GROUP BY coalesce(s.teamId,s.userId) ORDER BY points DESC,lastSolve,name",
      key,
    );
    return json(rows.map((r, i) => ({ rank: i + 1, ...r })));
  }
  fail(404, "Not found");
}
