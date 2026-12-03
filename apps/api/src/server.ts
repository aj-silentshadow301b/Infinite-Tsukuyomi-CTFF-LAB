import { app } from "./app";
import { env } from "./env";
app.listen(env.PORT, () =>
  console.log(`[SYSTEM] connection established on :${env.PORT}`),
);
