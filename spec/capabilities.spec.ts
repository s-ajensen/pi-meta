import { test, expect } from "bun:test";
import { existsSync } from "node:fs";
import { renderMetaSkills, capabilities, type Capability } from "../src/capabilities.ts";

const elision: Capability = {
	name: "elision",
	description: "Collapse spent stretches into summaries.",
	skillPath: "/ext/pi-meta/skills/elision/SKILL.md",
};

test("renders each capability as a skill with name, description, and location", () => {
	const out = renderMetaSkills([elision]);
	expect(out).toContain("<name>elision</name>");
	expect(out).toContain("<description>Collapse spent stretches into summaries.</description>");
	expect(out).toContain("<location>/ext/pi-meta/skills/elision/SKILL.md</location>");
});

test("wraps capabilities in a meta_skills root distinct from pi's available_skills", () => {
	const out = renderMetaSkills([elision]);
	expect(out).toContain("<meta_skills>");
	expect(out).toContain("</meta_skills>");
	expect(out).not.toContain("<available_skills>");
});

test("notes that these skills were injected by the meta channel", () => {
	expect(renderMetaSkills([elision]).toLowerCase()).toContain("meta");
});

test("renders multiple capabilities in order", () => {
	const second: Capability = { name: "audit", description: "Audit.", skillPath: "/x/SKILL.md" };
	const out = renderMetaSkills([elision, second]);
	expect(out.indexOf("<name>elision</name>")).toBeLessThan(out.indexOf("<name>audit</name>"));
});

test("renders nothing when there are no capabilities", () => {
	expect(renderMetaSkills([])).toBe("");
});

test("every registered capability points at a skill file that exists", () => {
	for (const capability of capabilities) {
		expect(existsSync(capability.skillPath)).toBe(true);
	}
});

test("the registry surfaces only elision", () => {
	expect(capabilities.map((capability) => capability.name)).toEqual(["elision"]);
});
