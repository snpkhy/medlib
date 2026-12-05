/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Origin of the content API, e.g. https://api.example.com; empty = static files. */
  readonly VITE_CONTENT_API?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
