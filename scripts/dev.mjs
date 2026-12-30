// npm run dev: starts the development server so that only this computer can reach it. Next.js on its own
// listens on the whole network. Extra options go after "--", as in: npm run dev -- --port 3001
import { createRequire } from "node:module";
import { devServer } from "./lib/dev-server.mjs";

const { args, env, note } = devServer(process.argv.slice(2));
if (note) console.warn(note);
Object.assign(process.env, env);
// In this same process, so that stopping it stops the server.
process.argv = [process.argv[0], "next", ...args];
createRequire(import.meta.url)("next/dist/bin/next");
