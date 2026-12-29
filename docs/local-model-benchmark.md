# Real local model pilot — December 30, 2026

**Result: transport and real inference work; this model is not recommended as the default planner.**
The deterministic planner remains the no-key default. These are five originally authored synthetic mixed-interface cases, not a visual fidelity or arbitrary-website benchmark; no real website information, secrets or paid provider calls were involved.

Setup: [Qwen2.5-Coder-1.5B-Instruct-GGUF Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF) (Apache-2.0), SHA256 `cc324af070c2ecbfd324a30884d2f951a7ff756aba85cb811a6ec436933bb046`; [llama.cpp build b13808](https://github.com/ggml-org/llama.cpp/releases/tag/b13808) CPU binary SHA256 `707589aee55524f22241837cf08284d08349dd9223d7adcba17d646b6fb23a19`. Linux x86_64, 4 inference threads, CPU only, 4,096 context, one parallel slot, local loopback with ephemeral API key, 90-second request bound, 400 output tokens, temperature 0. Model/runtime are separate downloads, not included in this MIT source repository. No user hardware or paid API was used.

The initial model load succeeded, but independent shell network isolation caused the first connection attempts to fail; these five provider-unavailable fallbacks are not inference evidence. Restarting the server and evaluator in the same local process environment fixed connectivity. The following two real inference runs each made exactly five attempts.

| Fixture | Initial default-format, original family guard | Revised clear-family guard + opt-in JSON object |
|---|---|---|
| audio-help | Correct, assisted, 58.4 s | Timeout at 90.0 s, correct local fallback |
| store-checklist | Incorrect family (content instead of commerce), assisted, 49.4 s | Correct commerce, assisted, 70.5 s |
| launch-checklist | Correct family, wrong first workflow, assisted, 60.0 s | Correct, assisted, 43.7 s |
| dashboard-helper | Correct, assisted, 52.3 s | Correct, assisted, 59.2 s |
| converter-guide | Invalid plan, correct local fallback, 56.3 s | Invalid plan, correct local fallback, 54.3 s |

- Initial: four model-assisted results; 4/5 final family classifications, 4/5 expected first workflows, 4/4 assisted structural invariants. Only two assisted outputs met both expected family and first workflow.
- Revised: three model-assisted results, two explicit fallbacks; 5/5 final family and 5/5 first workflow, 3/3 assisted structural invariants. The strict provider-only evaluator exits **2** in both runs because every attempted case must succeed without fallback. Deterministic 17/17 expected profile, primary, and capability invariants remained green. These are not ten independent holdout sites.
- Two changes were combined in the revised run (clear-family evidence guard and JSON object response-format option), so do not attribute the result to JSON formatting alone. Model rank can still reorder supported workflows; the explicit profile guard blocks degrading an unambiguous interactive family to generic content. A new synthetic regression also checks an independent garden-store example. Timeout and invalid-plan remain reported, never silently labeled model success.

To reproduce on your already installed server: set RECON_MODEL_ENABLED=1, RECON_MODEL_BASE_URL=http://127.0.0.1:YOUR_PORT/v1, RECON_MODEL_NAME=YOUR_ALIAS, RECON_MODEL_BENCHMARK_ALLOW=1, RECON_MODEL_TIMEOUT_MS=90000, RECON_MODEL_MAX_CALLS_PER_DAY=5. Add RECON_MODEL_RESPONSE_FORMAT=json_object only if supported. Keep credentials in your private environment, then run `node scripts/evaluate-reconstruction-model.mjs --provider`. The strict exit status distinguishes fallback from real model assistance. For only one request add `--case=converter-guide`. Do not spend credits without understanding provider charges; local CPU inference can be substantially slower than the deterministic planner.

The independent human no-coaching first-run test remains outstanding. This pilot does not establish general website parity, commercial deployment safety or arbitrary model quality.
