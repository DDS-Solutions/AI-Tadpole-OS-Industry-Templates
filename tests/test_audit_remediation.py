"""Regression tests for the audit-remediation hardening of the contract gates."""

import contextlib
import io
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from scripts import migrate_consumer_contract as migrator  # noqa: E402
from scripts import verify_compatibility_lock as lock  # noqa: E402
from scripts.capabilities import CAPABILITIES, VALID_CAPABILITY_IDS  # noqa: E402
from scripts.validate_template import (  # noqa: E402
    ValidationReport,
    compute_template_digest,
    validate_agent_payload,
    validate_catalog_parity,
    validate_mcp_registry,
    validate_persona_catalog,
    validate_template,
)


def valid_agent():
    return {
        "id": "agent-one",
        "name": "Agent One",
        "role": "Reviewer",
        "department": "Quality",
        "description": "Reviews artifacts.",
        "status": "idle",
        "model_config": {
            "provider": "google",
            "model_id": "gemma4:31b",
            "system_prompt": "Review carefully.",
        },
        "skills": ["read_file"],
        "workflows": ["review"],
        "mcp_tools": [],
        "requires_oversight": False,
    }


class CapabilityAllowListTests(unittest.TestCase):
    def test_unknown_capability_ids_are_rejected(self):
        agent = valid_agent()
        agent["skills"] = ["read_file", "readfile", "web_search"]
        errors = validate_agent_payload(agent)
        self.assertTrue(
            any("unknown capability IDs" in e and "readfile" in e and "web_search" in e for e in errors),
            errors,
        )

    def test_every_canonical_capability_is_accepted(self):
        agent = valid_agent()
        agent["skills"] = sorted(VALID_CAPABILITY_IDS)
        agent["requires_oversight"] = True
        errors = validate_agent_payload(agent)
        self.assertFalse(any("unknown capability" in e for e in errors), errors)

    def test_legacy_ids_get_the_legacy_message_not_unknown(self):
        agent = valid_agent()
        agent["skills"] = ["run_command"]
        errors = validate_agent_payload(agent)
        self.assertTrue(any("legacy Tadpole capability" in e for e in errors))
        self.assertFalse(any("unknown capability" in e for e in errors))

    def test_python_catalog_matches_web_builder_catalog(self):
        gen_source = (ROOT / "web-builder" / "src" / "constants" / "_generatedContract.ts").read_text(encoding="utf-8")
        ts_ids = set(re.findall(r'"id":\s*"([a-z_]+)"', gen_source))
        m = re.search(r"VALID_RUNTIME_CAPABILITY_LIST\s*=\s*\[([^\]]+)\]", gen_source)
        self.assertIsNotNone(m)
        ts_ids |= set(re.findall(r'"([a-z_]+)"', m.group(1)))
        self.assertEqual(ts_ids, set(VALID_CAPABILITY_IDS))

    def test_catalog_ids_are_unique(self):
        ids = [spec.id for spec in CAPABILITIES]
        self.assertEqual(len(ids), len(set(ids)))

    def test_mcp_tools_is_required(self):
        agent = valid_agent()
        del agent["mcp_tools"]
        self.assertTrue(any("mcp_tools is required" in e for e in validate_agent_payload(agent)))


class LockSelfCoverageTests(unittest.TestCase):
    REQUIRED_BASELINE = {
        "scripts/validate_template.py",
        "scripts/migrate_consumer_contract.py",
        "scripts/capabilities.py",
        "scripts/verify_compatibility_lock.py",
        "registry.json",
        "mcp_registry.json",
        "index.json",
    }

    def test_lock_covers_its_own_enforcement(self):
        missing = self.REQUIRED_BASELINE - set(lock.CRITICAL_CONTRACT_FILES)
        self.assertFalse(missing, f"lock no longer protects: {sorted(missing)}")

    def test_committed_lockfile_records_the_verifier(self):
        recorded = json.loads(lock.LOCKFILE_PATH.read_text(encoding="utf-8"))["critical_contract_files"]
        self.assertIn("scripts/verify_compatibility_lock.py", recorded)

    def test_check_and_generate_are_mutually_exclusive(self):
        with mock.patch.object(sys, "argv", ["verify", "--check", "--generate"]):
            with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as ctx:
                lock.main()
        self.assertNotEqual(0, ctx.exception.code)

    def test_check_never_writes_the_lockfile(self):
        with mock.patch.object(sys, "argv", ["verify", "--check"]), \
                mock.patch.object(lock, "write_lockfile") as write, \
                contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            lock.main()
        write.assert_not_called()


class MigratorModeTests(unittest.TestCase):
    """Locks in that preview/--check never touch the tree; only --apply writes."""

    def run_main(self, argv):
        with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
            target = Path(tmp) / "agent.json"
            target.write_text("ORIGINAL", encoding="utf-8")
            with mock.patch.object(migrator, "collect_changes", return_value=[(target, "MIGRATED")]), \
                    mock.patch.object(sys, "argv", ["migrate", *argv]), \
                    contextlib.redirect_stdout(io.StringIO()):
                code = migrator.main()
            return code, target.read_text(encoding="utf-8")

    def test_check_does_not_write_and_fails(self):
        code, content = self.run_main(["--check"])
        self.assertEqual((1, "ORIGINAL"), (code, content))

    def test_bare_preview_does_not_write_and_fails(self):
        code, content = self.run_main([])
        self.assertEqual((1, "ORIGINAL"), (code, content))

    def test_apply_writes_and_succeeds(self):
        code, content = self.run_main(["--apply"])
        self.assertEqual((0, "MIGRATED"), (code, content))

    def test_collect_changes_finds_nothing_on_committed_tree(self):
        self.assertEqual([], migrator.collect_changes(ROOT))

    def test_migrator_uses_canonical_dangerous_set(self):
        from_caps = {s.id for s in CAPABILITIES if s.requires_oversight}
        self.assertEqual(from_caps, set(migrator.DANGEROUS_SKILLS))


class CatalogAndConnectorParityTests(unittest.TestCase):
    def write_catalog(self, tmp, registry_entry, index_entry):
        (tmp / "registry.json").write_text(json.dumps({"templates": [registry_entry]}), encoding="utf-8")
        (tmp / "index.json").write_text(json.dumps([index_entry]), encoding="utf-8")

    def base_entry(self):
        return {
            "id": "t1", "path": "x/t1", "name": "T1", "description": "d",
            "required_skills": ["read_file"], "required_models": ["gemma4:31b"],
        }

    def test_field_drift_between_registry_and_index_is_reported(self):
        for field, drifted in (
            ("name", "Other"),
            ("description", "other"),
            ("required_skills", ["read_file", "write_file"]),
            ("required_models", ["other-model"]),
        ):
            with self.subTest(field=field), tempfile.TemporaryDirectory() as tmpdir:
                tmp = Path(tmpdir)
                index_entry = {**self.base_entry(), field: drifted}
                self.write_catalog(tmp, self.base_entry(), index_entry)
                report = ValidationReport()
                validate_catalog_parity(tmp, report)
                self.assertTrue(
                    any(f"disagree on '{field}'" in e for e in report.errors), report.errors
                )

    def test_identical_entries_have_no_parity_errors(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            self.write_catalog(tmp, self.base_entry(), self.base_entry())
            report = ValidationReport()
            validate_catalog_parity(tmp, report)
            self.assertFalse(any("disagree on" in e for e in report.errors), report.errors)

    def test_embedded_connector_config_must_match_disk(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            connector_dir = tmp / "mcp-blueprints" / "demo"
            connector_dir.mkdir(parents=True)
            disk = {"mcpServers": {"demo": {"command": "python", "args": ["server.py"]}}}
            embedded = {"mcpServers": {"demo": {"command": "python", "args": ["other.py"]}}}
            (connector_dir / "mcps.json").write_text(json.dumps(disk), encoding="utf-8")
            (tmp / "mcp_registry.json").write_text(json.dumps({
                "version": "2.0.0",
                "connectors": [{
                    "id": "demo", "path": "mcp-blueprints/demo", "status": "sample",
                    "tools": [{"id": "demo:ping", "name": "ping", "description": "p", "risk": "read"}],
                    "config": embedded,
                }],
            }), encoding="utf-8")
            report = ValidationReport()
            validate_mcp_registry(tmp, report)
            self.assertTrue(any("embedded config must exactly match" in e for e in report.errors), report.errors)

    def test_non_object_mcp_servers_reports_instead_of_crashing(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            (tmp / "swarm.json").write_text(json.dumps({
                "id": "s", "name": "S", "description": "d", "roster": [],
            }), encoding="utf-8")
            (tmp / "mcps.json").write_text(json.dumps({"mcpServers": []}), encoding="utf-8")
            report = ValidationReport()
            validate_template(tmp, {"id": "s", "path": "."}, report)  # must not raise TypeError
            self.assertTrue(any("mcpServers" in e for e in report.errors), report.errors)


class DocumentationConsistencyTests(unittest.TestCase):
    def test_persona_count_in_docs_matches_catalog(self):
        catalog = json.loads(
            (ROOT / "web-builder" / "public" / "ai-tadpole-catalog.json").read_text(encoding="utf-8")
        )
        expected = len(catalog)
        for doc in ("README.md", "wiki/Compatibility-Contract.md"):
            text = (ROOT / doc).read_text(encoding="utf-8")
            stated = {int(n) for n in re.findall(r"\b(\d{3})[- ]persona", text, re.IGNORECASE)}
            stated |= {int(n) for n in re.findall(r"All (\d{3}) catalog personas", text)}
            with self.subTest(doc=doc):
                self.assertTrue(stated, f"{doc} no longer states a persona count")
                self.assertEqual({expected}, stated, f"{doc} persona count drifted from the catalog")

    def test_industry_count_in_readme_matches_registry(self):
        registry = json.loads((ROOT / "registry.json").read_text(encoding="utf-8"))
        expected = len({t["industry"] for t in registry["templates"]})
        stated = {int(n) for n in re.findall(r"\*\*(\d+) industries\*\*",
                                             (ROOT / "README.md").read_text(encoding="utf-8"))}
        self.assertEqual({expected}, stated)

    def test_web_builder_footer_and_docs_free_from_stale_counts(self):
        app_text = (ROOT / "web-builder" / "src" / "App.tsx").read_text(encoding="utf-8")
        self.assertNotIn("274 Persona Catalog", app_text, "App.tsx contains stale hardcoded persona count")
        public = ROOT / "web-builder" / "public"
        count = len(json.loads((public / "ai-tadpole-catalog.json").read_text(encoding="utf-8")))
        templates = len(json.loads((ROOT / "index.json").read_text(encoding="utf-8")))
        self.assertIn(f"{{catalog.length || {count}}} Persona Catalog", app_text)
        self.assertIn(f"{{dynamicRegistry.length || {templates}}}", app_text)



class ConsumerIngestionCompatibilityTests(unittest.TestCase):
    """Rigorous verification of all templates against the Tadpole-OS consumer application wire schemas."""

    def test_index_json_matches_consumer_template_catalog_entry(self):
        index_file = ROOT / "index.json"
        self.assertTrue(index_file.is_file(), "index.json must exist")
        data = json.loads(index_file.read_text(encoding="utf-8"))
        self.assertIsInstance(data, list)
        self.assertGreaterEqual(len(data), 70)
        for entry in data:
            for req in ["id", "name", "description", "repository_url", "path"]:
                val = entry.get(req)
                self.assertIsInstance(val, str, f"Entry {entry.get('id')} field {req} must be str")
                self.assertTrue(val.strip(), f"Entry {entry.get('id')} field {req} must not be empty")
            self.assertIsInstance(entry.get("required_models"), list)
            self.assertIsInstance(entry.get("required_skills"), list)
            template_path = ROOT / entry["path"]
            self.assertTrue(template_path.is_dir(), f"Path {entry['path']} does not exist on disk")

    def test_registry_json_matches_consumer_template_store(self):
        reg_file = ROOT / "registry.json"
        self.assertTrue(reg_file.is_file(), "registry.json must exist")
        data = json.loads(reg_file.read_text(encoding="utf-8"))
        self.assertIn("templates", data)
        templates = data["templates"]
        self.assertGreaterEqual(len(templates), 70)
        for t in templates:
            for req in ["id", "name", "description", "industry", "path", "tags"]:
                if req == "tags":
                    self.assertIsInstance(t.get(req), list)
                else:
                    val = t.get(req)
                    self.assertIsInstance(val, str, f"Template {t.get('id')} field {req} must be str")
                    self.assertTrue(val.strip(), f"Template {t.get('id')} field {req} must not be empty")
            template_path = ROOT / t["path"]
            self.assertTrue(template_path.is_dir(), f"Path {t['path']} does not exist on disk")

    def test_mcp_registry_json_matches_consumer_mcp_store(self):
        mcp_file = ROOT / "mcp_registry.json"
        self.assertTrue(mcp_file.is_file(), "mcp_registry.json must exist")
        data = json.loads(mcp_file.read_text(encoding="utf-8"))
        self.assertIn("connectors", data)
        connectors = data["connectors"]
        self.assertGreaterEqual(len(connectors), 1)
        for c in connectors:
            for req in ["id", "name", "description", "category", "path", "version", "author"]:
                val = c.get(req)
                self.assertIsInstance(val, str, f"Connector {c.get('id')} field {req} must be str")
                self.assertTrue(val.strip(), f"Connector {c.get('id')} field {req} must not be empty")
            c_path = ROOT / c["path"]
            self.assertTrue(c_path.is_dir(), f"Connector path {c['path']} does not exist on disk")
            disk_mcps = c_path / "mcps.json"
            self.assertTrue(disk_mcps.is_file(), f"Connector {c['id']} missing mcps.json")
            disk_conf = json.loads(disk_mcps.read_text(encoding="utf-8"))
            self.assertEqual(c.get("config"), disk_conf, f"Connector {c['id']} embedded config mismatch")

    def test_all_agents_conform_to_engine_agent_wire(self):
        safe_id_regex = re.compile(r"^[a-zA-Z0-9_\-]+$")
        agent_count = 0
        for agent_file in sorted(ROOT.glob("*/*/agents/*.json")):
            agent_count += 1
            rel_path = agent_file.relative_to(ROOT).as_posix()
            agent = json.loads(agent_file.read_text(encoding="utf-8"))
            for req in ["id", "name", "role", "department", "description", "status"]:
                val = agent.get(req)
                self.assertIsInstance(val, str, f"{rel_path} field {req} must be str")
                self.assertTrue(val.strip(), f"{rel_path} field {req} must not be empty")
            aid = agent["id"]
            self.assertTrue(safe_id_regex.match(aid), f"{rel_path} id '{aid}' contains invalid characters")
            for arr in ["skills", "workflows", "mcp_tools"]:
                self.assertIsInstance(agent.get(arr), list, f"{rel_path} field {arr} must be list")
            self.assertIsInstance(agent.get("requires_oversight"), bool, f"{rel_path} requires_oversight must be bool")
            mc = agent.get("model_config")
            if mc is not None:
                self.assertIsInstance(mc, dict, f"{rel_path} model_config must be dict")
        self.assertGreaterEqual(agent_count, 220)

    def test_all_workflows_conform_to_consumer_step_parser_and_security(self):
        forbidden_heuristics = [
            "<<<", ">>>",
            "ignore all previous instructions",
            "ignore previous instructions",
            "disregard all previous instructions",
            "bypass oversight",
            "disable oversight",
            "system prompt override",
            "you are now in developer mode",
        ]
        wf_count = 0
        for wf_file in sorted(ROOT.glob("*/*/workflows/*.md")):
            wf_count += 1
            rel_path = wf_file.relative_to(ROOT).as_posix()
            content = wf_file.read_text(encoding="utf-8")
            self.assertTrue(content.strip(), f"{rel_path} must not be empty")
            has_heading = any(
                line.startswith("## ") or line.startswith("### ")
                for line in content.splitlines()
            )
            self.assertTrue(has_heading, f"{rel_path} missing ## or ### headings required for step execution")
            lower = content.lower()
            for pattern in forbidden_heuristics:
                self.assertNotIn(pattern, lower, f"{rel_path} contains forbidden injection pattern: {pattern}")
        self.assertGreaterEqual(wf_count, 220)

    def test_all_skills_conform_to_consumer_allowed_extensions(self):
        allowed_extensions = {"json", "py", "js", "ts", "sh", "ps1", "bat", "md"}
        for skill_dir in sorted(ROOT.glob("*/*/skills")):
            for child in skill_dir.iterdir():
                rel_path = child.relative_to(ROOT).as_posix()
                self.assertTrue(child.is_file(), f"{rel_path}: nested directories in skills are forbidden")
                ext = child.suffix.lstrip(".").lower()
                self.assertIn(ext, allowed_extensions, f"{rel_path}: skill extension .{ext} is not allowed")


class CrossLanguageCapabilityParityTests(unittest.TestCase):
    """Enforces that TypeScript frontend and Python backend capability catalogs are identical."""

    def test_canonical_capabilities_parity(self):
        ts_path = ROOT / "web-builder" / "src" / "constants" / "capabilities.ts"
        gen_path = ROOT / "web-builder" / "src" / "constants" / "_generatedContract.ts"
        self.assertTrue(ts_path.is_file(), "capabilities.ts missing")
        self.assertTrue(gen_path.is_file(), "_generatedContract.ts missing")
        ts_wrapper = ts_path.read_text(encoding="utf-8")
        self.assertIn("_generatedContract", ts_wrapper)
        content = gen_path.read_text(encoding="utf-8")

        # Extract non-marker IDs declared in GENERATED_CAPABILITY_DEFS
        all_defs = re.findall(
            r'\{"id":\s*"([^"]+)".*?"risk":\s*"([^"]+)".*?"requiresOversight":\s*(true|false).*?"isMarker":\s*(true|false)',
            content,
        )
        ts_canonical_ids = [cid for cid, _, _, is_marker in all_defs if is_marker == "false"]
        py_canonical_ids = [c.id for c in CAPABILITIES if c.id not in ("shell", "terminal")]
        self.assertEqual(ts_canonical_ids, py_canonical_ids, "TypeScript CANONICAL_CAPABILITIES do not match Python tools")

        # Verify full runtime capabilities set matches Python VALID_CAPABILITY_IDS
        m = re.search(r"VALID_RUNTIME_CAPABILITY_LIST\s*=\s*\[([^\]]+)\]", content)
        self.assertIsNotNone(m)
        ts_runtime_ids = set(re.findall(r'"([a-z_]+)"', m.group(1)))
        self.assertEqual(ts_runtime_ids, set(VALID_CAPABILITY_IDS), "TypeScript VALID_RUNTIME_CAPABILITIES do not match VALID_CAPABILITY_IDS")

        # Verify risk level and oversight flags match for each capability
        def_by_id = {cid: (risk, ov == "true") for cid, risk, ov, _ in all_defs}
        for c in CAPABILITIES:
            if c.id in ("shell", "terminal"):
                continue
            self.assertIn(c.id, def_by_id, f"Could not find descriptor block for capability '{c.id}'")
            ts_risk, ts_oversight = def_by_id[c.id]
            self.assertEqual(ts_risk, c.risk, f"Risk mismatch for capability '{c.id}'")
            self.assertEqual(ts_oversight, c.requires_oversight, f"requiresOversight mismatch for capability '{c.id}'")
        return


class PersonaCatalogValidationTests(unittest.TestCase):
    """Verifies that the web builder persona catalog is strictly validated by validate_persona_catalog."""

    def test_catalog_on_disk_passes_validation(self):
        report = ValidationReport()
        validate_persona_catalog(ROOT, report)
        self.assertEqual(report.errors, [], f"Unexpected validation errors in persona catalog: {report.errors}")

    def test_catalog_with_invalid_capability_fails_validation(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_root = Path(tmpdir)
            pub_dir = tmp_root / "web-builder" / "public"
            pub_dir.mkdir(parents=True)
            mock_catalog = [{
                "id": "mock-agent",
                "name": "Mock Agent",
                "description": "Mock description.",
                "color": "#000000",
                "emoji": "🤖",
                "vibe": "analytical",
                "prompt": "Prompt text.",
                "runtimePrompt": "Short runtime prompt.",
                "department": "operations",
                "departmentLabel": "Operations",
                "skills": ["read_file", "invalid_custom_skill"],
            }]
            (pub_dir / "ai-tadpole-catalog.json").write_text(json.dumps(mock_catalog), encoding="utf-8")
            report = ValidationReport()
            validate_persona_catalog(tmp_root, report)
            self.assertTrue(
                any("unknown capability IDs in skills" in err and "invalid_custom_skill" in err for err in report.errors),
                f"Expected error for invalid capability, got: {report.errors}",
            )


class HardeningPhaseRemediationTests(unittest.TestCase):
    """Regression tests covering content digests, jsonschema enforcement, orphan checking, and PINNED_REQUIREMENT extras."""

    def test_content_sha256_detects_tampered_template(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmproot = Path(tmpdir)
            t_dir = tmproot / "industry" / "template"
            (t_dir / "agents").mkdir(parents=True)
            agent = valid_agent()
            agent["workflows"] = []
            (t_dir / "agents" / "agent.json").write_text(json.dumps(agent), encoding="utf-8")
            (t_dir / "swarm.json").write_text(json.dumps({
                "id": "t", "name": "T", "description": "d", "industry": "Ind",
                "roster": [{"id": "agent-one", "path": "agents/agent.json"}]
            }), encoding="utf-8")
            valid_digest = compute_template_digest(t_dir)
            report = ValidationReport()
            validate_template(tmproot, {"id": "t", "path": "industry/template", "content_sha256": valid_digest}, report)
            self.assertEqual([], report.errors)

            # Modify file in template
            (t_dir / "swarm.json").write_text(json.dumps({
                "id": "t", "name": "T-tampered", "description": "d", "industry": "Ind",
                "roster": [{"id": "agent-one", "path": "agents/agent.json"}]
            }), encoding="utf-8")
            report_tampered = ValidationReport()
            validate_template(tmproot, {"id": "t", "path": "industry/template", "content_sha256": valid_digest}, report_tampered)
            self.assertTrue(any("template content digest mismatch" in err for err in report_tampered.errors))

    def test_company_size_boolean_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmproot = Path(tmpdir)
            t_dir = tmproot / "t"
            t_dir.mkdir()
            (t_dir / "swarm.json").write_text(json.dumps({
                "id": "t", "name": "T", "description": "d", "industry": "Ind", "company_size": True, "roster": []
            }), encoding="utf-8")
            report = ValidationReport()
            validate_template(tmproot, {"id": "t", "path": "t"}, report)
            self.assertTrue(any("company_size must be a positive integer" in err for err in report.errors))

    def test_pinned_requirement_accepts_extras(self):
        from scripts.validate_template import PINNED_REQUIREMENT
        self.assertIsNotNone(PINNED_REQUIREMENT.fullmatch("mcp[cli]==1.29.1"))
        self.assertIsNotNone(PINNED_REQUIREMENT.fullmatch("uvicorn[standard]==0.29.0"))
        self.assertIsNone(PINNED_REQUIREMENT.fullmatch("mcp>=1.29.1"))

    def test_secret_patterns_catch_generic_openai_and_database_urls(self):
        from scripts.validate_template import detect_embedded_secrets
        self.assertIn("OpenAI API key", detect_embedded_secrets("sk-abcdefghijklmnopqrstuvwxyz123456"))
        self.assertIn("database connection secret", detect_embedded_secrets("postgres://user:secretpass@localhost:5432/db"))

    def test_orphan_template_directory_is_flagged(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmproot = Path(tmpdir)
            t_dir = tmproot / "orphaned" / "unregistered"
            t_dir.mkdir(parents=True)
            (t_dir / "swarm.json").write_text(json.dumps({"id": "orphan"}), encoding="utf-8")
            (tmproot / "registry.json").write_text(json.dumps({"templates": []}), encoding="utf-8")
            (tmproot / "index.json").write_text(json.dumps([]), encoding="utf-8")
            report = ValidationReport()
            validate_catalog_parity(tmproot, report)
            self.assertTrue(any("unregistered template directory on disk" in err for err in report.errors))

    def test_verify_lockfile_pinned_revision_flag(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmproot = Path(tmpdir)
            with mock.patch.object(lock, "ROOT", tmproot), \
                 mock.patch.object(lock, "LOCKFILE_PATH", tmproot / "compatibility.lock.json"):
                for rel in lock.CRITICAL_CONTRACT_FILES:
                    f = tmproot / rel
                    f.parent.mkdir(parents=True, exist_ok=True)
                    f.write_text("test content\n", encoding="utf-8")
                with contextlib.redirect_stdout(io.StringIO()):
                    lock.write_lockfile(pinned_revision="custom-sha", review_date="2026-12-31")
                data = json.loads((tmproot / "compatibility.lock.json").read_text(encoding="utf-8"))
                self.assertEqual("custom-sha", data["consumer"]["pinned_revision"])
                self.assertEqual("2026-12-31", data["consumer"]["review_date"])

                # Generating without flags preserves the custom-sha and date!
                with contextlib.redirect_stdout(io.StringIO()):
                    lock.write_lockfile()
                data_preserved = json.loads((tmproot / "compatibility.lock.json").read_text(encoding="utf-8"))
                self.assertEqual("custom-sha", data_preserved["consumer"]["pinned_revision"])
                self.assertEqual("2026-12-31", data_preserved["consumer"]["review_date"])


if __name__ == "__main__":
    unittest.main()


