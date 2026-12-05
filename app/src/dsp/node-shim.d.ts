// Minimal typings for the Node built-ins used by the test-only fixture loader (no @types/node installed).
declare module "node:fs" {
  export function readFileSync(path: string, encoding: "utf8"): string;
}
declare module "node:url" {
  export function fileURLToPath(url: URL): string;
}
