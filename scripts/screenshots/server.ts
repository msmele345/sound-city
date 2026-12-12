/** `next dev` on the screenshot fixture, for the local screenshot and pixel-check scripts. */
import { spawn, type ChildProcess } from "node:child_process";
import { join, resolve } from "node:path";

export const root = resolve(import.meta.dirname, "../..");
const servers: ChildProcess[] = [];

/**
 * Starts `next dev` on the screenshot fixture. Turbopack refuses a symlinked
 * node_modules, so a borrowed checkout runs on webpack.
 */
export function serve(dir: string, port: number) {
  const args = ["dev", "--port", String(port)];
  if (dir !== root) args.push("--webpack");
  const server = spawn(join(root, "node_modules/.bin/next"), args, {
    cwd: dir,
    detached: true,
    stdio: "ignore",
    env: {
      ...process.env,
      DATABASE_URL: "",
      ADMIN_SECRET: "",
      SOUND_CITY_SCREENSHOT_FIXTURE: "1",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  });
  servers.push(server);
  return `http://localhost:${port}`;
}

export async function waitFor(url: string) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    try {
      await fetch(url);
      return;
    } catch {
      await new Promise((done) => setTimeout(done, 500));
    }
  }
  throw new Error(`No server answered at ${url} within 2 minutes.`);
}

/** Stops every server `serve` started and waits for them to exit. */
export async function stopServers() {
  await Promise.all(
    servers.splice(0).map(async (server) => {
      if (!server.pid || server.exitCode !== null) return;
      const exited = new Promise((done) => server.once("exit", done));
      process.kill(-server.pid, "SIGTERM");
      const timeout = new Promise((done) => setTimeout(done, 10_000).unref());
      if ((await Promise.race([exited.then(() => true), timeout])) !== true) {
        process.kill(-server.pid, "SIGKILL");
      }
    }),
  );
}
