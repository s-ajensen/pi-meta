import { SessionManager } from "@earendil-works/pi-coding-agent";
import { planElisions, type BranchMessage, type ElideRegion, type PlanStep } from "./plan.ts";
import { resolveMetaTarget } from "./meta-session.ts";
import { okResult, errorResult, type ToolResult } from "./tool-result.ts";
import { branchAndReplay } from "./branch-replay.ts";

export const ELIDED_TYPE = "meta-elided";

export interface ElidedMessage {
	role: string;
	content: unknown;
}

export interface ElidedDetails {
	op: "elided";
	count: number;
	verbatim: ElidedMessage[];
}

export interface SessionLike {
	getBranch(fromId?: string): BranchMessage[];
	getLeafId(): string | null;
	branch(branchFromId: string): void;
	resetLeaf(): void;
	appendCustomMessageEntry(
		customType: string,
		content: string | unknown[],
		display: boolean,
		details?: unknown,
	): string;
	appendMessage(message: unknown): string;
}

interface ElideToolContext {
	sessionManager: { getHeader?: () => { parentSession?: string } | null };
}

export function applyElisions(session: SessionLike, regions: ElideRegion[]): void {
	const branch = session.getBranch(session.getLeafId() ?? undefined);
	const plan = planElisions(branch, regions);
	branchAndReplay(session, plan.branchPointId, plan.tail, (step) => executeStep(session, step));
}

export function elideRegions(targetPath: string, regions: ElideRegion[]): string {
	const target = SessionManager.open(targetPath) as unknown as SessionLike;
	applyElisions(target, regions);
	const count = regions.length;
	return `Elided ${count} ${count === 1 ? "region" : "regions"} in target. Verbatim preserved on the prior branch.`;
}

export function runElideTool(params: { regions: ElideRegion[] }, ctx: ElideToolContext): ToolResult {
	const target = resolveMetaTarget(ctx.sessionManager);
	if (!target) {
		return errorResult("elide_regions must be called from a meta session (no parent/target found).");
	}
	try {
		return okResult(elideRegions(target, params.regions));
	} catch (err) {
		return errorResult(err instanceof Error ? err.message : String(err));
	}
}

function executeStep(session: SessionLike, step: PlanStep): void {
	if (step.kind === "elide") {
		session.appendCustomMessageEntry(
			ELIDED_TYPE,
			frameSynopsis(step.synopsis, step.elided.length),
			true,
			toElidedDetails(step.elided),
		);
	} else {
		replayEntry(session, step.message);
	}
}

function frameSynopsis(synopsis: string, count: number): string {
	const removed = count === 1 ? "1 message was" : `${count} messages were`;
	return [
		`[ELISION — ${removed} removed from view. The summary between these markers replaces them.]`,
		synopsis,
		"[END ELISION — the documents, tool results, and reasoning behind this summary are no longer in context. Do not assert any fact above as verified; re-read or re-derive first.]",
	].join("\n\n");
}

function toElidedDetails(elided: BranchMessage[]): ElidedDetails {
	return {
		op: "elided",
		count: elided.length,
		verbatim: elided.map(toElidedMessage),
	};
}

function toElidedMessage(entry: BranchMessage): ElidedMessage {
	if (entry.type === "custom_message") {
		return {
			role: entry.customType ?? "custom_message",
			content: entry.content ?? null,
		};
	}
	return {
		role: entry.message?.role ?? "unknown",
		content: entry.message?.content ?? null,
	};
}

function replayEntry(session: SessionLike, entry: BranchMessage): void {
	if (entry.type === "custom_message") {
		session.appendCustomMessageEntry(
			entry.customType ?? "custom_message",
			entry.content ?? "",
			entry.display ?? true,
			entry.details,
		);
	} else {
		session.appendMessage(entry.message);
	}
}
