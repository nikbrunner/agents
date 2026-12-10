import { beforeEach, expect, test, vi } from "vite-plus/test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

type Context = { systemPrompt: string; messages: { content: { text: string }[] }[] };

const complete = vi.hoisted(() => vi.fn<(model: unknown, context: Context) => Promise<unknown>>());
vi.mock("@earendil-works/pi-ai/compat", () => ({ complete }));

import autoNameSessionExtension from "../auto-name-session.ts";
import { AUTO_NAME_ENTRY_TYPE, PROMPT_ENTRY_TYPE } from "../lib/auto-name-session.ts";

type Entry = { type: string; name?: string; message?: { role: string }; customType?: string; data?: unknown };
type Handler = (event: object, ctx: object) => unknown;

const PROVISIONAL =
	"You name a coding session from its first developer prompt. The developer finds the session again weeks later in a fuzzy picker, so name the area of work, not the current step: broad, plain and durable. If the prompt gives no clear task, name its most likely subject. Reply with 2 to 4 words in sentence case, no quotes, no trailing punctuation.";
const SETTLE =
	"You give a coding session its lasting name from its first developer prompts. The developer finds the session again weeks later in a fuzzy picker, so name the area of work the prompts share, not the latest step: broad, plain and durable. Keep the current name word for word if it already fits. Reply with 2 to 4 words in sentence case, no quotes, no trailing punctuation.";

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const answer = (text: string) => ({ content: [{ type: "text", text }] });
const recordedPrompt = (text: string): Entry => ({ type: "custom", customType: PROMPT_ENTRY_TYPE, data: { text } });

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

function setup(initialEntries: Entry[] = []) {
	const entries = [...initialEntries];
	const handlers: Record<string, Handler> = {};
	const log: string[] = [];
	const sessionName = () => entries.findLast((entry) => entry.type === "session_info")?.name?.trim() || undefined;

	const pi = {
		on: (name: string, handler: Handler) => {
			handlers[name] = handler;
		},
		getSessionName: sessionName,
		setSessionName: (name: string) => {
			log.push(`setSessionName:${name}`);
			entries.push({ type: "session_info", name });
		},
		appendEntry: (customType: string, data: unknown) => {
			log.push(`appendEntry:${customType}`);
			entries.push({ type: "custom", customType, data });
		},
	};
	const ctx = {
		hasUI: false,
		sessionManager: { getBranch: () => entries, getEntries: () => entries },
		modelRegistry: {
			find: (provider: string, id: string) => ({ provider, id }),
			getApiKeyAndHeaders: async () => ({ ok: true, apiKey: "key" }),
		},
	};

	autoNameSessionExtension(pi as unknown as ExtensionAPI);
	handlers.session_start({ type: "session_start", reason: "startup" }, ctx);

	return {
		log,
		entries,
		sessionName,
		type: async (text: string, source = "interactive") => {
			await handlers.input({ type: "input", text, source }, ctx);
			entries.push({ type: "message", message: { role: "user" } });
		},
		startSession: () => handlers.session_start({ type: "session_start", reason: "resume" }, ctx),
		personNames: (name: string) => entries.push({ type: "session_info", name }),
	};
}

beforeEach(() => {
	complete.mockReset();
});

test("the first prompt gets a provisional name, then the marker follows the rename", async () => {
	complete.mockResolvedValue(answer('"Billing setup."'));
	const session = setup();

	await session.type("set up the billing page");
	await flush();

	expect(complete).toHaveBeenCalledTimes(1);
	const [, context] = complete.mock.calls[0];
	expect(context.systemPrompt).toBe(PROVISIONAL);
	expect(context.messages[0].content[0].text).toBe(
		"Current name: (none)\n\nDeveloper prompts, oldest first:\n- set up the billing page",
	);
	expect(session.sessionName()).toBe("Billing setup");
	expect(session.log).toEqual([
		`appendEntry:${PROMPT_ENTRY_TYPE}`,
		"setSessionName:Billing setup",
		`appendEntry:${AUTO_NAME_ENTRY_TYPE}`,
	]);
});

test("the third prompt runs the settle pass with all three prompts and renames", async () => {
	complete.mockResolvedValueOnce(answer("Billing setup")).mockResolvedValueOnce(answer("Billing and invoices"));
	const session = setup();

	await session.type("set up the billing page");
	await flush();
	await session.type("add the invoice list");
	await flush();
	await session.type("export invoices as csv");
	await flush();

	expect(complete).toHaveBeenCalledTimes(2);
	const [, context] = complete.mock.calls[1];
	expect(context.systemPrompt).toBe(SETTLE);
	expect(context.messages[0].content[0].text).toBe(
		"Current name: Billing setup\n\nDeveloper prompts, oldest first:\n- set up the billing page\n- add the invoice list\n- export invoices as csv",
	);
	expect(session.sessionName()).toBe("Billing and invoices");
});

test("a settle pass that returns the current name renames nothing", async () => {
	complete.mockResolvedValue(answer("Billing setup"));
	const session = setup();

	await session.type("one");
	await flush();
	await session.type("two");
	await session.type("three");
	await flush();

	expect(complete).toHaveBeenCalledTimes(2);
	expect(session.log.filter((entry) => entry.startsWith("setSessionName"))).toEqual(["setSessionName:Billing setup"]);
	expect(session.log.filter((entry) => entry === `appendEntry:${AUTO_NAME_ENTRY_TYPE}`)).toHaveLength(1);
});

test("a skill or template expansion first does not shift the count", async () => {
	complete.mockResolvedValue(answer("Billing setup"));
	const session = setup();

	await session.type("/skill:plan write the plan");
	await session.type("/review", "interactive");
	await session.type("pushed by a plugin", "extension");
	await flush();
	expect(complete).not.toHaveBeenCalled();

	await session.type("first typed prompt");
	await flush();
	expect(complete).toHaveBeenCalledTimes(1);
	expect(complete.mock.calls[0][1].systemPrompt).toBe(PROVISIONAL);

	await session.type("second typed prompt");
	await flush();
	expect(complete).toHaveBeenCalledTimes(1);

	await session.type("third typed prompt");
	await flush();
	expect(complete).toHaveBeenCalledTimes(2);
	expect(complete.mock.calls[1][1].systemPrompt).toBe(SETTLE);
});

test("a name the person sets during the model call is kept", async () => {
	const call = deferred<unknown>();
	complete.mockReturnValue(call.promise);
	const session = setup();

	await session.type("set up the billing page");
	await flush();
	session.personNames("My own name");
	call.resolve(answer("Billing setup"));
	await flush();

	expect(session.sessionName()).toBe("My own name");
	expect(session.log).toEqual([`appendEntry:${PROMPT_ENTRY_TYPE}`]);
});

test("a result that arrives after the session changed is dropped", async () => {
	const call = deferred<unknown>();
	complete.mockReturnValue(call.promise);
	const session = setup();

	await session.type("set up the billing page");
	await flush();
	session.startSession();
	call.resolve(answer("Billing setup"));
	await flush();

	expect(session.sessionName()).toBeUndefined();
	expect(session.log).toEqual([`appendEntry:${PROMPT_ENTRY_TYPE}`]);
});

test("a settle pass that starts during the provisional pass runs after it", async () => {
	const provisional = deferred<unknown>();
	const settle = deferred<unknown>();
	complete.mockReturnValueOnce(provisional.promise).mockReturnValueOnce(settle.promise);
	const session = setup();

	await session.type("one");
	await session.type("two");
	await session.type("three");
	await flush();
	expect(complete).toHaveBeenCalledTimes(1);

	provisional.resolve(answer("Billing setup"));
	await flush();
	expect(complete).toHaveBeenCalledTimes(2);
	expect(complete.mock.calls[1][1].messages[0].content[0].text).toMatch(/^Current name: Billing setup\n/);

	settle.resolve(answer("Billing and invoices"));
	await flush();
	expect(session.sessionName()).toBe("Billing and invoices");
});

test("a name the person set is never touched", async () => {
	const session = setup([{ type: "session_info", name: "Hand picked" }]);

	await session.type("one");
	await session.type("two");
	await session.type("three");
	await flush();

	expect(complete).not.toHaveBeenCalled();
});

test("a session resumed past the third prompt never renames", async () => {
	const session = setup([recordedPrompt("one"), recordedPrompt("two"), recordedPrompt("three")]);

	await session.type("four");
	await session.type("five");
	await flush();

	expect(complete).not.toHaveBeenCalled();
});

test("a session from before prompt recording is never renamed", async () => {
	const session = setup([{ type: "message", message: { role: "user" } }, { type: "message", message: { role: "assistant" } }]);

	await session.type("one");
	await session.type("/review");
	await session.type("two");
	await session.type("three");
	await flush();

	expect(complete).not.toHaveBeenCalled();
	expect(session.log).toEqual([]);
});

test("a prompt is stored cut to 300 characters and recording stops after the fourth", async () => {
	complete.mockResolvedValue(answer("Billing setup"));
	const session = setup();

	await session.type("a".repeat(400));
	for (const prompt of ["two", "three", "four", "five", "six"]) await session.type(prompt);
	await flush();

	const recorded = session.entries
		.filter((entry) => entry.customType === PROMPT_ENTRY_TYPE)
		.map((entry) => (entry.data as { text: string }).text);
	expect(recorded).toEqual(["a".repeat(300), "two", "three", "four"]);
});

test("a failed model call leaves the name as it is", async () => {
	const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
	complete.mockRejectedValue(new Error("offline"));
	const session = setup();

	await session.type("set up the billing page");
	await flush();

	expect(session.sessionName()).toBeUndefined();
	expect(error).toHaveBeenCalled();
	error.mockRestore();
});
