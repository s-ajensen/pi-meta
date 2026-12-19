import { test, expect, beforeEach } from "bun:test";
import { loadPiMeta, type LoadedExtension } from "./helpers/load-extension.ts";

let extension: LoadedExtension;

beforeEach(async () => {
	extension = await loadPiMeta();
});

function sessionManager(name: string, parent?: string) {
	return { getSessionName: () => name, getHeader: () => (parent ? { parentSession: parent } : {}) };
}

test("registers the commands, the meta tool, and the renderer", () => {
	expect(extension.commandNames()).toEqual(["meta", "back"]);
	expect(extension.toolNames()).toEqual(["elide_regions"]);
	expect(extension.hasRenderer("meta-elided")).toBe(true);
});

test("registers elide_regions with defaultActive set to false", () => {
	expect(extension.toolDefinition("elide_regions").defaultActive).toBe(false);
});

test("describes the synopsis parameter as markdown matching the elision skill", () => {
	const parameters = extension.toolDefinition("elide_regions").parameters as {
		properties: {
			regions: {
				items: {
					properties: {
						synopsis: { description: string };
					};
				};
			};
		};
	};
	expect(parameters.properties.regions.items.properties.synopsis.description).toBe(
		"Markdown summary (one-line bold gist followed by short bullets) shown in place of this run.",
	);
});

test("session_start arms elide_regions in a meta session", async () => {
	await extension.eventHandler("session_start")({}, { sessionManager: sessionManager("meta: t.jsonl", "/t.jsonl") });
	expect(extension.activeTools).toContain("elide_regions");
});

test("session_start strips carried-forward elide_regions in a non-meta session", async () => {
	extension.activeTools = ["read", "elide_regions"];
	await extension.eventHandler("session_start")({}, { sessionManager: sessionManager("ordinary work") });
	expect(extension.activeTools).toEqual(["read"]);
});

test("session_tree arms elide_regions in a meta session", async () => {
	extension.activeTools = ["read"];
	await extension.eventHandler("session_tree")({}, { sessionManager: sessionManager("meta: t.jsonl", "/t.jsonl") });
	expect(extension.activeTools).toEqual(["read", "elide_regions"]);
});

test("session_tree strips elide_regions restored in a non-meta session", async () => {
	extension.activeTools = ["read", "elide_regions"];
	await extension.eventHandler("session_tree")({}, { sessionManager: sessionManager("ordinary work") });
	expect(extension.activeTools).toEqual(["read"]);
});
