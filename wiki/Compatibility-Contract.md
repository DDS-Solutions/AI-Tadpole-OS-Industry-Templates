# AI-Tadpole-OS Consumer Compatibility Contract

This registry supports the public [AI-Tadpole-OS](https://github.com/DDS-Solutions/AI-TadPole-OS) distribution (`v1.1.464`), with authoritative upstream implementation contracts pinned in [`COMPATIBILITY_MATRIX.md`](../COMPATIBILITY_MATRIX.md) and [`compatibility.lock.json`](../compatibility.lock.json).

The current read-only template audit checked [DDS-Solutions/AI-TadPole-OS](https://github.com/DDS-Solutions/AI-TadPole-OS) Release `v1.1.464` at commit `c63ce85e3066e7ab896933a115a0f4e5a1395b27` on 2026-12-22. See [`COMPATIBILITY_MATRIX.md`](../COMPATIBILITY_MATRIX.md) for field-to-source evidence.

## Required audit before implementation

Before changing a schema, validator, archive, migration, workflow, MCP layout, knowledge format, or security claim:

1. Inspect the AI-Tadpole-OS catalog route, installer, runtime types, loaders, security gates, and tests read-only.
2. Record the exact upstream commit.
3. Treat the pinned upstream contract as authoritative; do not silently diverge in registry schemas or builder exports.
4. Classify each issue as registry incompatibility, builder defect, documentation mismatch, intentional legacy format, or upstream defect.
5. Add or update characterization coverage before changing accepted behavior.
6. Run every registry, eval, lockfile, and builder gate before publication.

## Current alignment

- `index.json` matches the Rust catalog's top-level array (`100` public templates) and clone URL; `registry.json` indexes all `101` templates (`31` public `verified` flagships, `69` `starter` templates, and `1` `verified` internal test harness `testing/smoke-test`).
- All `303` template agent profiles provide the required six non-defaulted identity/status fields (`status: "idle"`), explicit `model_config` (`<= 800` char `system_prompt` free of prompt-injection sentinels), `skills`, `workflows`, `mcp_tools`, and `requires_oversight`, aligned to primary/planning slots on `ollama-cloud` (`gemma4:31b-cloud`) and execution slots on `ollama` (`gemma4:e4b`).
- Generated contract constants ([`schemas/capabilities-contract.json`](../schemas/capabilities-contract.json)) stay synchronized across Python (`scripts/_generated_contract.py`) and TypeScript (`web-builder/src/constants/_generatedContract.ts`) via `scripts/codegen_contract.py`.
- The Swarm Architect visual builder indexes a 399-persona global catalog with bounded prompts, domain guardrails, and core SMB operational competencies.
- Dual-Plane Sovereign Hierarchy is strictly enforced: Plane 1 (`Engine-Maintenance`) personas manage self-governance without committing Plane 2 tenant records, and Plane 2 (`Plane 2: SMB-Digital-Twin`) personas operate under the `FR-11` Permission Firewall (`execute_shell`, `shell`, `terminal`, and `delete_file` are blocked, and `requires_oversight: true` is mandatory).
- Consumer Mission Flight Recorder (`/v1/missions/:id/dossier`) and Mock SMB Digital Twin (`/v1/business/*`) operational flows are supported with dedicated dual-plane aware auditor, twin-operations, and A2A gateway personas.
- Legacy `run_command`/`write_to_file` labels were replaced by native AI-Tadpole-OS IDs (`execute_shell`, `write_file`, `delete_file`).
- Shell declarations include the runtime's required `shell` or `terminal` marker, and mutation/shell declarations require oversight.
- Workflows contain parser-visible `##`/`###` steps; OKF playbooks cannot be referenced as executable agent workflows.
- Root MCP configs use the accepted `mcpServers` shape (stdio or streamable HTTP `2026-07-28`), block `ENGINE_PRIVATE_ENV_VARS`, transport-owned HTTP headers, reserved `"gev"` keys, and `__` delimiters, and reject wildcard `server:*` grants.
- Swarm Architect preserves workflows/knowledge (`tags` as `string[]` in `knowledge.json`), emits deterministic `swarm.json` `id`, supervisor DAG / `flat_peer_swarm` flags, `mcp_tools`, and oversight fields, and places bundled MCP source under `skills/` where the installer copies it to `execution/`.

## Known upstream boundaries

**Installation requires a compatible scanner.** At revision `c63ce85e3066`, the Rust consumer invokes `python -m skillspector scan <file> --no-llm --format json` and expects top-level `risk_score`, `risk_severity`, `risk_recommendation` and `filtered_findings`. The tested PyPI package `skillspector==2.14.0` has no `skillspector.__main__`. Its console executable returns a nested `risk_assessment` and `issues`. The stock package alone cannot satisfy this consumer contract. Strict scanning rejects execution errors and unreadable reports. Keep scanning enabled. A separate static scan or archive integrity check cannot establish successful installation.

The December 2026 review ran the standalone scanner on all 264 public Markdown workflows. Scores were below the consumer's rejection threshold of 50. Four files had nonzero scores. Reviewers can inspect the flagged text in context below.

| Workflow | Score | Text flagged by the static scanner |
| --- | ---: | --- |
| [Security operations](../security/incident-response/workflows/senior_secops.md) | 26 | Token storage guidance and an example expiry time |
| [Custody records](../pharma/coldchain-shipping/workflows/academic_academic_psychologist.md) | 20 | A restriction on judging product suitability |
| [Software architecture](../development/code-reviewer/workflows/software_architect.md) | 18 | Instructions to record the context of design decisions |
| [IT help desk](../development/it-help-desk/workflows/it_help_desk.md) | 7 | A restriction on claiming resolution before confirmation |

- The hardened `v1.1.464` install transaction validates and stages all supported artifacts before writing (with rollback on failure), requires `RequireAdmin` (`NEURAL_ADMIN_TOKEN`) on `/v1/engine/templates/{install,import,uninstall}`, resolves MCP `env` / `${NAME}` placeholders (`Mcp_Secrets_Wizard_Modal`), enforces `mcp_tools` at tool advertisement and pre-execution, and uses `directives/` with `.agent/workflows/` and `data/workflows` as fallbacks.
- `knowledge.json` and `knowledge/*.md` power UI preview (`PlaybookPreview[]`) and are schema-validated; the hardened install transaction does not claim automatic install-time OKF knowledge-store ingestion.
- Automatic installation and verification of external MCP package dependencies (`connector-lock.json` / `npx` packages) remain operator/upstream responsibilities.
- **Model settings**. The registry and ZIPs include matching snake_case and camelCase fields so the Rust consumer keeps model IDs, prompts and turn limits.
- **Connector restrictions**. `server-rs/src/security/command_guard.rs` restricts `allowed_commands` (excluding `python3`/`npx`), requires `TADPOLE_TRUST_INTERPRETERS=1` to launch stdio `python`/`node` MCP servers, and includes `execution/` in `dangerous_flags` (rejecting file-backed `execution/*.py` MCP launchers during `validate_mcp_server_config`).

Do not describe these boundaries as solved by registry metadata.

## Required checks

```bash
python scripts/codegen_contract.py --check
python scripts/verify_compatibility_lock.py
python scripts/compile_prompt_fragments.py --check
python scripts/migrate_consumer_contract.py --check
python scripts/validate_template.py
python scripts/run_template_evals.py --check
python scripts/generate_llms_docs.py --check
python -m unittest discover -s tests -p "test_*.py"

cd web-builder
npm ci
npm run typecheck
npm run lint
npm run test
npm run build
```

Validation currently completes with zero errors and zero warnings across all templates, lockfiles, eval suites, generated contracts, and `web-builder` suites.
