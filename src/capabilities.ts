import { readFileSync } from "node:fs";
import { parseFrontmatter } from "@earendil-works/pi-coding-agent";

export interface Capability {
	name: string;
	description: string;
	skillPath: string;
}

export function parseCapabilityFrontmatter(markdown: string, skillPath: string): Capability {
	const { frontmatter } = parseFrontmatter<{ name?: unknown; description?: unknown }>(markdown);
	const name = typeof frontmatter.name === "string" ? frontmatter.name.trim() : "";
	if (!name) {
		throw new Error(`skill frontmatter at ${skillPath} is missing a non-empty name`);
	}
	const description = typeof frontmatter.description === "string" ? frontmatter.description.trim() : "";
	if (!description) {
		throw new Error(`skill frontmatter at ${skillPath} is missing a non-empty description`);
	}
	return { name, description, skillPath };
}

export const capabilities: Capability[] = [loadCapability("./skills/elision/SKILL.md")];

export function renderMetaSkills(entries: Capability[]): string {
	if (entries.length === 0) return "";
	return [
		"The meta channel has injected the following extra skills for this session.",
		"Use the read tool to load a skill's file when the task matches its description.",
		"",
		"<meta_skills>",
		...entries.map(renderCapability),
		"</meta_skills>",
	].join("\n");
}

function loadCapability(relativePath: string): Capability {
	const skillPath = new URL(relativePath, import.meta.url).pathname;
	return parseCapabilityFrontmatter(readFileSync(skillPath, "utf8"), skillPath);
}

function renderCapability(capability: Capability): string {
	return [
		"  <skill>",
		`    <name>${capability.name}</name>`,
		`    <description>${capability.description}</description>`,
		`    <location>${capability.skillPath}</location>`,
		"  </skill>",
	].join("\n");
}
