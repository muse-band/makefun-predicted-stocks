// Sandbox entrypoint for predicted-stocks-week-01.
// The live bot runs on the entrant's own infrastructure (node/bot.mjs);
// in the sandbox we only hand the signed bind receipt to the scorer.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";

const source = existsSync("/bot/PREDICTED.json") ? "/bot/PREDICTED.json" : "PREDICTED.json";
const bind = JSON.parse(readFileSync(source, "utf8"));
if (!bind.handle || !bind.order || !bind.receipt?.signature) {
  throw new Error("PREDICTED.json must hold handle, order and signed receipt");
}
const outDir = existsSync("/output") ? "/output" : "out";
mkdirSync(outDir, { recursive: true });
copyFileSync(source, `${outDir}/PREDICTED.json`);
console.log(`copied ${source} -> ${outDir}/PREDICTED.json`);
