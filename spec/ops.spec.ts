import { test, expect } from "bun:test";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { applyElisions, runElideTool, ELIDED_TYPE, type SessionLike } from "../src/ops.ts";

function buildSession(messageCount: number): SessionManager {
	const manager = SessionManager.inMemory();
	for (let i = 0; i < messageCount; i++) {
		manager.appendMessage({ role: "user", content: [{ type: "text", text: `m${i}` }], timestamp: Date.now() });
	}
	return manager;
}

function activeBranch(manager: SessionManager) {
	return manager.getBranch(manager.getLeafId() ?? undefined);
}

function activeMessages(manager: SessionManager) {
	return activeBranch(manager).filter((entry) => entry.type === "message");
}

function activeElisions(manager: SessionManager) {
	return activeBranch(manager).filter((entry) => entry.type === "custom_message");
}

test("a single region is replaced by one elision on the active branch", () => {
	const manager = buildSession(6);
	const original = activeMessages(manager);

	applyElisions(manager as unknown as SessionLike, [
		{ fromId: original[2].id, toId: original[3].id, synopsis: "S" },
	]);

	expect(activeElisions(manager)).toHaveLength(1);
	expect(activeMessages(manager)).toHaveLength(4);
});

test("the elided originals remain recoverable on the orphaned branch", () => {
	const manager = buildSession(6);
	const original = activeMessages(manager);
	const elidedId = original[2].id;

	applyElisions(manager as unknown as SessionLike, [
		{ fromId: elidedId, toId: original[3].id, synopsis: "S" },
	]);

	expect(activeBranch(manager).some((entry) => entry.id === elidedId)).toBe(false);
	expect(manager.getEntries().some((entry) => entry.id === elidedId)).toBe(true);
});

test("the elision entry carries the verbatim of the messages it replaced", () => {
	const manager = buildSession(6);
	const original = activeMessages(manager);

	applyElisions(manager as unknown as SessionLike, [
		{ fromId: original[2].id, toId: original[3].id, synopsis: "S" },
	]);

	const elision = activeElisions(manager)[0] as { details?: { count: number; verbatim: unknown[] } };
	expect(elision.details?.count).toBe(2);
	expect(elision.details?.verbatim).toHaveLength(2);
});

test("the elision content frames the synopsis between explicit markers", () => {
	const manager = buildSession(6);
	const original = activeMessages(manager);

	applyElisions(manager as unknown as SessionLike, [
		{ fromId: original[2].id, toId: original[3].id, synopsis: "S" },
	]);

	const content = (activeElisions(manager)[0] as { content?: unknown }).content as string;
	const body = content.indexOf("S");
	expect(body).toBeGreaterThan(0);
	expect(content).toContain("2 messages");
	expect(content.slice(body)).toMatch(/no longer in context/);
	expect(content.slice(body)).toMatch(/re-read or re-derive/i);
});

test("a single elided message is framed in the singular", () => {
	const manager = buildSession(4);
	const original = activeMessages(manager);

	applyElisions(manager as unknown as SessionLike, [
		{ fromId: original[1].id, toId: original[1].id, synopsis: "S" },
	]);

	const content = (activeElisions(manager)[0] as { content?: unknown }).content as string;
	expect(content).toContain("1 message ");
	expect(content).not.toContain("1 messages");
});

test("a region starting at the first message replaces it rather than duplicating the tail", () => {
	const manager = buildSession(4);
	const original = activeMessages(manager);

	applyElisions(manager as unknown as SessionLike, [
		{ fromId: original[0].id, toId: original[0].id, synopsis: "S" },
	]);

	expect(activeMessages(manager)).toHaveLength(3);
	expect(activeElisions(manager)).toHaveLength(1);
});

test("serial elisions over a growing session stay bounded, not exponential", () => {
	const manager = buildSession(40);

	for (let pass = 0; pass < 12; pass++) {
		const messages = activeMessages(manager);
		applyElisions(manager as unknown as SessionLike, [
			{ fromId: messages[1].id, toId: messages[3].id, synopsis: `pass ${pass}` },
		]);
	}

	expect(activeMessages(manager).length).toBeLessThan(40);
});

test("runElideTool reports an error when not called from a meta session", () => {
	const result = runElideTool({ regions: [] }, { sessionManager: { getHeader: () => ({}) } });
	expect(result.isError).toBe(true);
	expect(result.content[0].text).toContain("meta session");
});

test("replays custom_message entries after an elided region with customType, content, display, and details intact", () => {
	const manager = SessionManager.inMemory();
	const m0 = manager.appendMessage({ role: "user", content: [{ type: "text", text: "m0" }], timestamp: Date.now() });
	const m1 = manager.appendMessage({ role: "user", content: [{ type: "text", text: "m1" }], timestamp: Date.now() });
	manager.appendCustomMessageEntry("delegate_message", "report from subagent", true, { agent: "scout" });
	manager.appendCustomMessageEntry("exchange_message", [{ type: "text", text: "peer ping" }], false, { room: "#ops" });
	manager.appendMessage({ role: "user", content: [{ type: "text", text: "m2" }], timestamp: Date.now() });

	applyElisions(manager as unknown as SessionLike, [{ fromId: m1, toId: m1, synopsis: "elided m1" }]);

	const customEntries = activeElisions(manager) as Array<{
		customType: string;
		content: unknown;
		display: boolean;
		details?: unknown;
	}>;
	expect(customEntries).toHaveLength(3);
	expect(customEntries[0].customType).toBe(ELIDED_TYPE);
	expect(customEntries[1]).toMatchObject({
		customType: "delegate_message",
		content: "report from subagent",
		display: true,
		details: { agent: "scout" },
	});
	expect(customEntries[2]).toMatchObject({
		customType: "exchange_message",
		content: [{ type: "text", text: "peer ping" }],
		display: false,
		details: { room: "#ops" },
	});
	expect(activeMessages(manager).map((entry) => entry.id)[0]).toBe(m0);
	expect(activeMessages(manager)).toHaveLength(2);
});

test("preserves an earlier meta-elided synopsis when a later elision branches before it", () => {
	const manager = buildSession(6);
	const initial = activeMessages(manager);

	applyElisions(manager as unknown as SessionLike, [
		{ fromId: initial[3].id, toId: initial[4].id, synopsis: "later region" },
	]);
	const afterFirst = activeMessages(manager);
	applyElisions(manager as unknown as SessionLike, [
		{ fromId: afterFirst[1].id, toId: afterFirst[2].id, synopsis: "earlier region" },
	]);

	const elisions = activeElisions(manager) as Array<{ customType: string; content: string }>;
	expect(elisions).toHaveLength(2);
	expect(elisions[0].content).toContain("earlier region");
	expect(elisions[1].content).toContain("later region");
});

test("preserves a custom_message immediately before the first elided region", () => {
	const manager = SessionManager.inMemory();
	manager.appendMessage({ role: "user", content: [{ type: "text", text: "m0" }], timestamp: Date.now() });
	const cmId = manager.appendCustomMessageEntry("exchange_message", "kept before branch", true, { from: "peer" });
	const m1 = manager.appendMessage({ role: "user", content: [{ type: "text", text: "m1" }], timestamp: Date.now() });

	applyElisions(manager as unknown as SessionLike, [{ fromId: m1, toId: m1, synopsis: "elided m1" }]);

	const customEntries = activeElisions(manager) as Array<{ id: string; customType: string; content: string }>;
	expect(customEntries).toHaveLength(2);
	expect(customEntries[0].id).toBe(cmId);
	expect(customEntries[0].customType).toBe("exchange_message");
	expect(customEntries[1].customType).toBe(ELIDED_TYPE);
});

test("eliding across a custom_message captures its customType and content in verbatim details", () => {
	const manager = SessionManager.inMemory();
	const m0 = manager.appendMessage({ role: "user", content: [{ type: "text", text: "m0" }], timestamp: Date.now() });
	manager.appendCustomMessageEntry("delegate_message", "subagent findings", true, { agent: "a1" });
	const m2 = manager.appendMessage({ role: "user", content: [{ type: "text", text: "m2" }], timestamp: Date.now() });

	applyElisions(manager as unknown as SessionLike, [{ fromId: m0, toId: m2, synopsis: "all three" }]);

	const elision = activeElisions(manager)[0] as {
		details?: { count: number; verbatim: Array<{ role: string; content: unknown }> };
	};
	expect(elision.details?.count).toBe(3);
	expect(elision.details?.verbatim[1]).toEqual({
		role: "delegate_message",
		content: "subagent findings",
	});
});

test("eliding the first message preserves preceding session metadata entries on the active branch", () => {
	const manager = SessionManager.inMemory();
	manager.appendSessionInfo("named-session");
	manager.appendModelChange("anthropic", "claude-fable-5-2");
	const m0 = manager.appendMessage({ role: "user", content: [{ type: "text", text: "m0" }], timestamp: Date.now() });
	manager.appendMessage({ role: "user", content: [{ type: "text", text: "m1" }], timestamp: Date.now() });

	applyElisions(manager as unknown as SessionLike, [{ fromId: m0, toId: m0, synopsis: "elided first" }]);

	const types = manager.getBranch(manager.getLeafId() ?? undefined).map((entry) => entry.type);
	expect(types).toEqual(["session_info", "model_change", "custom_message", "message"]);
});
