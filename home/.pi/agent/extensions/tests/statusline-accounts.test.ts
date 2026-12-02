import { test } from "vite-plus/test";
import { getActiveAccountLabelFromStatus } from "../lib/statusline-accounts.ts";

test("reads the session account from the pi-accounts status", () => {
	if (getActiveAccountLabelFromStatus("account:Work") !== "Work") {
		throw new Error("Expected the session's active account label.");
	}
});

test("keeps the session account label when authentication reports an error", () => {
	if (getActiveAccountLabelFromStatus("account:Work auth error") !== "Work") {
		throw new Error("Expected the account label from an authentication error status.");
	}
});

test("returns no account label for the default pi login status", () => {
	if (getActiveAccountLabelFromStatus("") !== undefined) {
		throw new Error("Expected no label for the default login.");
	}
});
