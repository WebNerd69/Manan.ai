import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: [
    { find: /^@\/app\//u, replacement: fileURLToPath(new URL("./app/", import.meta.url)) },
    { find: /^@\//u, replacement: fileURLToPath(new URL("./app/", import.meta.url)) },
    { find: /^@src\//u, replacement: fileURLToPath(new URL("./src/", import.meta.url)) },
  ] },
  test: { environment: "node" },
});
