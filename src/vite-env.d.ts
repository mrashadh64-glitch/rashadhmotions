/// <reference types="vite/client" />

declare module '*.css' {
  const styles: Record<string, string>;
  export default styles;
}

interface ImportMetaEnv {
  readonly VITE_GOOGLE_MAPS_API_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
