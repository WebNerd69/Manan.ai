// Next 16's CommonJS server runtime reads this constructor from globalThis.
// Node exposes it from node:async_hooks in the supported Node 20+ runtimes.
const { AsyncLocalStorage } = require("node:async_hooks");
if (typeof globalThis.AsyncLocalStorage !== "function") {
    globalThis.AsyncLocalStorage = AsyncLocalStorage;
}
