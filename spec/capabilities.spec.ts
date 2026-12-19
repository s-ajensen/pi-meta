import { test, expect } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { parseFrontmatter } from "@earendil-works/pi-coding-agent";
import {
	renderMetaSkills,
	parseCapabilityFrontmatter,
	capabilities,
	type Capability,
} from "../src/capabilities.ts";

const elision: Capability = {
	name: "elision",
	description: "How to collapse spent stretches of the target into summaries.",
	skillPath: "/ext/pi-meta/src/skills/elision/SKILL.md",
};

test("renders each capability as a skill with name, description, and location", () => {
	const block = renderMetaSkills([elision]);
	expect(block).toContain("<name>elision</name>");
	expect(block).toContain("<description>How to collapse spent stretches of the target into summaries.</description>");
	expect(block).toContain("<location>/ext/pi-meta/src/skills/elision/SKILL.md</location>");
});

test("wraps capabilities in a meta_skills root distinct from pi's available_skills", () => {
	const block = renderMetaSkills([elision]);
	expect(block).toContain("<meta_skills>");
	expect(block).toContain("</meta_skills>");
	expect(block).not.toContain("available_skills");
});

test("notes that these skills were injected by the meta channel", () => {
	const block = renderMetaSkills([elision]);
	expect(block.toLowerCase()).toContain("inject");
});

test("renders multiple capabilities in order", () => {
	const second: Capability = { name: "mining", description: "Extract notable moments.", skillPath: "/x/mining.md" };
	const block = renderMetaSkills([elision, second]);
	expect(block.indexOf("elision")).toBeLessThan(block.indexOf("mining"));
});

test("renders nothing when there are no capabilities", () => {
	expect(renderMetaSkills([])).toBe("");
});

test("parseCapabilityFrontmatter rejects markdown without frontmatter", () => {
	expect(() => parseCapabilityFrontmatter("# Just a heading", "/x/SKILL.md")).toThrow("name");
});

test("parseCapabilityFrontmatter rejects frontmatter with a missing or blank name", () => {
	const markdown = "---\nname: \"   \"\ndescription: Does a thing.\n---\nBody";
	expect(() => parseCapabilityFrontmatter(markdown, "/x/SKILL.md")).toThrow("name");
});

test("parseCapabilityFrontmatter rejects frontmatter with a missing or blank description", () => {
	const markdown = "---\nname: elision\ndescription: \"\"\n---\nBody";
	expect(() => parseCapabilityFrontmatter(markdown, "/x/SKILL.md")).toThrow("description");
});

test("parseCapabilityFrontmatter extracts name, multi-line description, and skillPath", () => {
	const markdown = [
		"---",
		"name: elision",
		"description: First line of the",
		"  folded description.",
		"---",
		"# Body",
	].join("\n");
	expect(parseCapabilityFrontmatter(markdown, "/x/elision/SKILL.md")).toEqual({
		name: "elision",
		description: "First line of the folded description.",
		skillPath: "/x/elision/SKILL.md",
	});
});

test("every registered capability points at a skill file that exists", () => {
	for (const capability of capabilities) {
		expect(existsSync(capability.skillPath)).toBe(true);
	}
});

test("the registry surfaces only elision and derives its description from SKILL.md frontmatter", () => {
	expect(capabilities.map((capability) => capability.name)).toEqual(["elision"]);
	const skillMarkdown = readFileSync(capabilities[0].skillPath, "utf8");
	const { frontmatter } = parseFrontmatter<{ description: string }>(skillMarkdown);
	expect(capabilities[0].description).toBe(frontmatter.description.trim());
});
