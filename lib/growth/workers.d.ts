// Vite bundles these as separate files. new URL(…, import.meta.url) does not
// work here: vinext rewrites import.meta.url to a file path in development.
declare module "*?worker" {
  const Bundled:new () => Worker;
  export default Bundled;
}
