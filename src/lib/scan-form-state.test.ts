import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isAbortError, shouldResetScanOnPageShow } from "./scan-form-state";

describe("scan-form-state", () => {
  it("resets scan state on pageshow when restored from BFCache or still submitting", () => {
    assert.equal(shouldResetScanOnPageShow(true, false), true);
    assert.equal(shouldResetScanOnPageShow(true, true), true);
    assert.equal(shouldResetScanOnPageShow(false, true), true);
    assert.equal(shouldResetScanOnPageShow(false, false), false);
  });

  it("identifies AbortError cleanly without treating normal errors as aborts", () => {
    const abortErr = new DOMException("Aborted", "AbortError");
    assert.equal(isAbortError(abortErr), true);
    assert.equal(isAbortError(new Error("Network failure")), false);
    assert.equal(isAbortError(null), false);
  });
});
