import bcrypt from "bcryptjs";
export class Passwords {
  async fetch(request) {
    const { password, hash } = await request.json();
    if (
      typeof password !== "string" ||
      new TextEncoder().encode(password).length > 72
    )
      return new Response(null, { status: 400 });
    return Response.json(
      hash === undefined
        ? bcrypt.hashSync(password, 12)
        : bcrypt.compareSync(password, hash),
    );
  }
}
export default {
  fetch() {
    return new Response(null, { status: 404 });
  },
};
