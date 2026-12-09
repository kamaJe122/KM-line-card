/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY?: string
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string
  readonly VITE_FIREBASE_PROJECT_ID?: string
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string
  readonly VITE_FIREBASE_APP_ID?: string
  readonly VITE_FUNCTIONS_REGION?: string
  readonly VITE_LIFF_ID?: string
  readonly VITE_USE_EMULATOR?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** 版本號（package.json 的 version） */
declare const __APP_VERSION__: string
/** 這次 build 的代號（commit 前 7 碼） */
declare const __BUILD_ID__: string
