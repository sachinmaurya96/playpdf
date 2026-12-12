// Machine-readable manifest of local AI models. Every value here was checked
// against the Hugging Face API at the pinned revision on 2026-12-10. Sizes are
// the exact bytes downloaded; revisions are immutable commit SHAs.

export type ModelKey = "qwen-0.5b" | "minilm" | "albert" | "whisper";
export type Device = "webgpu" | "wasm";

export interface ModelFile {
  path: string;
  bytes: number;
  /** First 16 hex chars of the LFS SHA-256, where the file is stored in LFS. */
  sha256Prefix?: string;
}

export interface ModelVariant {
  dtype: "q4f16" | "q8";
  files: ModelFile[];
}

export interface ModelInfo {
  key: ModelKey;
  id: string;
  revision: string;
  displayName: string;
  license: string;
  licenseNote: string;
  task: "text-generation" | "feature-extraction" | "fill-mask" | "automatic-speech-recognition";
  languages: string;
  /** Prompt budget (tokens) we allow, well below the model maximum, to keep browser memory and time bounded. */
  promptTokens: number;
  variants: Partial<Record<Device, ModelVariant>>;
  /** Tested: which device modes have passed an automated smoke test. */
  tested: Device[];
}

const QWEN_COMMON: ModelFile[] = [
  { path: "config.json", bytes: 678 },
  { path: "generation_config.json", bytes: 242 },
  { path: "tokenizer.json", bytes: 7_031_673 },
  { path: "tokenizer_config.json", bytes: 7_849 },
];

const MINILM_COMMON: ModelFile[] = [
  { path: "config.json", bytes: 650 },
  { path: "tokenizer.json", bytes: 711_661 },
  { path: "tokenizer_config.json", bytes: 366 },
];

// Checked against the Hugging Face API at the pinned revision on 2026-12-11.
const WHISPER_COMMON: ModelFile[] = [
  { path: "config.json", bytes: 2_243 },
  { path: "generation_config.json", bytes: 3_832 },
  { path: "preprocessor_config.json", bytes: 339 },
  { path: "tokenizer.json", bytes: 2_480_466 },
  { path: "tokenizer_config.json", bytes: 282_682 },
];

const ALBERT_COMMON: ModelFile[] = [
  { path: "config.json", bytes: 803 },
  { path: "tokenizer.json", bytes: 2_272_272 },
  { path: "tokenizer_config.json", bytes: 495 },
];

export const MODELS: Record<ModelKey, ModelInfo> = {
  "qwen-0.5b": {
    key: "qwen-0.5b",
    id: "onnx-community/Qwen2.5-0.5B-Instruct",
    revision: "22942cb7d7ba4cc81bb4673549ca4d4614469b5e",
    displayName: "Qwen2.5 0.5B Instruct",
    license: "Apache-2.0",
    licenseNote: "Base model Qwen/Qwen2.5-0.5B-Instruct by the Qwen team, Apache License 2.0. ONNX conversion by onnx-community.",
    task: "text-generation",
    languages: "Best in English; other languages are less reliable.",
    promptTokens: 1400,
    variants: {
      webgpu: { dtype: "q4f16", files: [...QWEN_COMMON, { path: "onnx/model_q4f16.onnx", bytes: 483_003_582, sha256Prefix: "b11c1dd99efd57e6" }] },
      wasm: { dtype: "q8", files: [...QWEN_COMMON, { path: "onnx/model_quantized.onnx", bytes: 512_096_557, sha256Prefix: "41834041ab1b29ef" }] },
    },
    tested: [],
  },
  minilm: {
    key: "minilm",
    id: "Xenova/all-MiniLM-L6-v2",
    revision: "751bff37182d3f1213fa05d7196b954e230abad9",
    displayName: "all-MiniLM-L6-v2 (sentence embeddings)",
    license: "Apache-2.0",
    licenseNote: "sentence-transformers/all-MiniLM-L6-v2, Apache License 2.0. ONNX conversion by Xenova.",
    task: "feature-extraction",
    languages: "English.",
    promptTokens: 256,
    variants: {
      webgpu: { dtype: "q8", files: [...MINILM_COMMON, { path: "onnx/model_quantized.onnx", bytes: 22_972_370, sha256Prefix: "afdb6f1a0e45b715" }] },
      wasm: { dtype: "q8", files: [...MINILM_COMMON, { path: "onnx/model_quantized.onnx", bytes: 22_972_370, sha256Prefix: "afdb6f1a0e45b715" }] },
    },
    tested: [],
  },
  albert: {
    key: "albert",
    id: "Xenova/albert-base-v2",
    revision: "4858956ca9e4897e8e4da30a0d7f2c0e71785925",
    displayName: "ALBERT base v2 (spelling suggestions)",
    license: "Apache-2.0",
    licenseNote: "albert/albert-base-v2 by Google Research, Apache License 2.0. ONNX conversion by Xenova.",
    task: "fill-mask",
    languages: "English.",
    promptTokens: 128,
    variants: {
      wasm: { dtype: "q8", files: [...ALBERT_COMMON, { path: "onnx/model_quantized.onnx", bytes: 40_221_526, sha256Prefix: "636b4995540f04f5" }] },
    },
    tested: [],
  },
  whisper: {
    key: "whisper",
    id: "onnx-community/whisper-base",
    revision: "27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c",
    displayName: "Whisper base (speech to text)",
    license: "Apache-2.0",
    licenseNote: "openai/whisper-base by OpenAI, Apache License 2.0. ONNX conversion by onnx-community.",
    task: "automatic-speech-recognition",
    languages: "Multilingual; most accurate in English.",
    promptTokens: 448,
    variants: {
      wasm: {
        dtype: "q8",
        files: [
          ...WHISPER_COMMON,
          { path: "onnx/encoder_model_quantized.onnx", bytes: 23_201_314, sha256Prefix: "5862993336bf33ac" },
          { path: "onnx/decoder_model_merged_quantized.onnx", bytes: 53_693_315, sha256Prefix: "fa3ef9902734ce5a" },
        ],
      },
    },
    tested: [],
  },
};

export function downloadBytes(key: ModelKey, device: Device): number {
  return (MODELS[key].variants[device]?.files ?? []).reduce((s, f) => s + f.bytes, 0);
}

/** Origins model files are fetched from (GET only, after consent). */
export const MODEL_ORIGINS = ["https://huggingface.co", "https://*.hf.co"];

/** Browser cache (Cache API) holding model files only, never documents. */
export const MODEL_CACHE = "playpdf-models";

export function modelFileUrl(key: ModelKey, path: string): string {
  const m = MODELS[key];
  return `https://huggingface.co/${m.id}/resolve/${m.revision}/${path}`;
}
