import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { hashFlag, newSalt } from "../src/flags";
import { chapters, arena } from "./curriculum";
const db = new PrismaClient();
async function main() {
  for (const [i, chapter] of chapters.entries()) {
    const id = `10000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
    await db.level.upsert({
      where: { id },
      update: {},
      create: {
        id,
        slug: chapter.slug,
        order: i,
        title: chapter.title,
        summary: chapter.summary,
        storyKey: chapter.slug.toUpperCase(),
      },
    });
    const memoryId = `20000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
    await db.memory.upsert({
      where: { id: memoryId },
      update: {},
      create: {
        id: memoryId,
        levelId: id,
        title: chapter.memory[0],
        body: chapter.memory[1],
      },
    });
    for (const [j, c] of chapter.challenges.entries())
      await add(
        `30000000-0000-4000-8000-${String(i * 10 + j).padStart(12, "0")}`,
        c,
        { levelId: id, mode: "STORY" },
      );
  }
  const competitionId = "40000000-0000-4000-8000-000000000000";
  await db.competition.upsert({
    where: { id: competitionId },
    update: {},
    create: {
      id: competitionId,
      name: "The Endless Eclipse · Practice Arena",
      startsAt: new Date("2026-01-01"),
      endsAt: new Date("2036-01-01"),
    },
  });
  for (const [j, c] of arena.entries())
    await add(`50000000-0000-4000-8000-${String(j).padStart(12, "0")}`, c, {
      competitionId,
      mode: "COMPETITION",
    });
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
  if (email && password) {
    if (Buffer.byteLength(password) < 12 || Buffer.byteLength(password) > 72)
      throw new Error("Admin password must be 12–72 bytes");
    await db.user.upsert({
      where: { email: email.toLowerCase() },
      update: {},
      create: {
        email: email.toLowerCase(),
        username: "archive_keeper",
        passwordHash: await bcrypt.hash(password, 12),
        role: "ADMIN",
        designation: "ARCHIVE KEEPER",
      },
    });
  }
  console.log(
    "Curriculum ready. Existing game data preserved. No default admin credentials.",
  );
}
async function add(id: string, c: any, scope: any) {
  const salt = newSalt();
  await db.challenge.upsert({
    where: { id },
    update: {},
    create: {
      id,
      ...scope,
      title: c.title,
      category: c.category,
      difficulty: c.difficulty,
      points: c.difficulty * 100,
      story: c.story,
      description: c.description,
      flagSalt: salt,
      flagHash: hashFlag(c.flag, salt),
      published: true,
      hints: {
        create: c.hints.map((content: string, i: number) => ({
          order: i + 1,
          content,
          cost: 15 * (i + 1),
        })),
      },
    },
  });
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
