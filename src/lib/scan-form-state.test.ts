import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  isAbortError,
  shouldResetOnVisibilityChange,
  shouldResetScanOnPageShow,
} from "./scan-form-state";

describe("scan-form-state", () => {
  it("resets scan state on pageshow when persisted or when no fetch is active", () => {
    assert.equal(shouldResetScanOnPageShow(true, true), true);
    assert.equal(shouldResetScanOnPageShow(true, false), true);
    assert.equal(shouldResetScanOnPageShow(false, false), true);
    assert.equal(shouldResetScanOnPageShow(false, true), false);
  });

  it("resets on visibilitychange only when visible and no fetch is active", () => {
    assert.equal(shouldResetOnVisibilityChange("visible", false), true);
    assert.equal(shouldResetOnVisibilityChange("visible", true), false);
    assert.equal(shouldResetOnVisibilityChange("hidden", false), false);
  });

  it("identifies AbortError cleanly without treating normal errors as aborts", () => {
    const abortErr = new DOMException("Aborted", "AbortError");
    assert.equal(isAbortError(abortErr), true);
    assert.equal(isAbortError(new Error("Network failure")), false);
    assert.equal(isAbortError(null), false);
  });
});
