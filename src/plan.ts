import { rejectSeveredToolPairs } from "./tool-pairs.ts";

export interface BranchMessage {
	id: string;
	type: string;
	message?: { role: string; content: unknown; toolCallId?: string };
	customType?: string;
	content?: string | unknown[];
	display?: boolean;
	details?: unknown;
}

export interface ElideRegion {
	fromId: string;
	toId: string;
	synopsis: string;
}

export type PlanStep =
	| { kind: "elide"; synopsis: string; elided: BranchMessage[] }
	| { kind: "keep"; message: BranchMessage };

export interface ElisionPlan {
	branchPointId: string | undefined;
	tail: PlanStep[];
}

interface ResolvedRegion {
	fromIdx: number;
	toIdx: number;
	synopsis: string;
}

export function planElisions(branch: BranchMessage[], regions: ElideRegion[]): ElisionPlan {
	if (regions.length === 0) {
		throw new Error("no regions to elide");
	}
	const messages = branch.filter(isConversationEntry);
	const resolved = resolveRegions(messages, regions);

	const regionByStart = new Map(resolved.map((region) => [region.fromIdx, region]));
	const tail: PlanStep[] = [];
	let index = resolved[0].fromIdx;
	while (index < messages.length) {
		const region = regionByStart.get(index);
		if (region) {
			tail.push({ kind: "elide", synopsis: region.synopsis, elided: messages.slice(region.fromIdx, region.toIdx + 1) });
			index = region.toIdx + 1;
		} else {
			tail.push({ kind: "keep", message: messages[index] });
			index += 1;
		}
	}

	return { branchPointId: findBranchPointId(branch, messages[resolved[0].fromIdx].id), tail };
}

function isConversationEntry(entry: BranchMessage): boolean {
	return entry.type === "message" || entry.type === "custom_message";
}

function resolveRegions(messages: BranchMessage[], regions: ElideRegion[]): ResolvedRegion[] {
	const ordered = orderByPosition(regions.map((region) => resolveRegion(messages, region)));
	rejectOverlaps(ordered);
	rejectSeveredToolPairs(
		messages,
		(idx) => elidedIndexFor(idx, ordered),
		(callId) => `elide region boundary severs a tool call from its result (${callId}); widen the region to include both`,
	);
	return ordered;
}

function resolveRegion(messages: BranchMessage[], region: ElideRegion): ResolvedRegion {
	const synopsis = region.synopsis.trim();
	if (!synopsis) {
		throw new Error(`elide region [${region.fromId}..${region.toId}] needs a non-empty synopsis`);
	}
	const fromIdx = messages.findIndex((entry) => entry.id === region.fromId);
	const toIdx = messages.findIndex((entry) => entry.id === region.toId);
	if (fromIdx === -1 || toIdx === -1) {
		throw new Error(`could not resolve elide region [${region.fromId}..${region.toId}]`);
	}
	if (toIdx < fromIdx) {
		throw new Error(`elide region toId precedes fromId [${region.fromId}..${region.toId}]`);
	}
	return { fromIdx, toIdx, synopsis };
}

function orderByPosition(regions: ResolvedRegion[]): ResolvedRegion[] {
	return [...regions].sort((a, b) => a.fromIdx - b.fromIdx);
}

function rejectOverlaps(ordered: ResolvedRegion[]): void {
	for (let i = 1; i < ordered.length; i++) {
		if (ordered[i].fromIdx <= ordered[i - 1].toIdx) {
			throw new Error("elide regions overlap");
		}
	}
}

function elidedIndexFor(messageIdx: number, regions: ResolvedRegion[]): number | undefined {
	const region = regions.find((candidate) => messageIdx >= candidate.fromIdx && messageIdx <= candidate.toIdx);
	return region ? region.fromIdx : undefined;
}

function findBranchPointId(branch: BranchMessage[], firstElidedId: string): string | undefined {
	const rawIdx = branch.findIndex((entry) => entry.id === firstElidedId);
	return rawIdx > 0 ? branch[rawIdx - 1].id : undefined;
}
