import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isAdminBypassUser } from "./admin-bypass";

describe("isAdminBypassUser", () => {
  it("returns true for confirmed user matching ADMIN_BYPASS_EMAILS (case-insensitive & trimmed)", () => {
    const allowed = isAdminBypassUser(
      {
        email: "  Admin@Example.com ",
        email_confirmed_at: "2026-12-20T00:00:00.000Z",
      },
      "other@example.com, admin@example.com , third@example.com"
    );
    assert.equal(allowed, true);
  });

  it("returns false for non-matching email", () => {
    const allowed = isAdminBypassUser(
      {
        email: "regular@example.com",
        email_confirmed_at: "2026-12-20T00:00:00.000Z",
      },
      "admin@example.com"
    );
    assert.equal(allowed, false);
  });

  it("returns false when email is not confirmed", () => {
    const allowed = isAdminBypassUser(
      {
        email: "admin@example.com",
        email_confirmed_at: undefined,
      },
      "admin@example.com"
    );
    assert.equal(allowed, false);
  });

  it("returns false when ADMIN_BYPASS_EMAILS is empty or unset", () => {
    const user = {
      email: "admin@example.com",
      email_confirmed_at: "2026-12-20T00:00:00.000Z",
    };
    assert.equal(isAdminBypassUser(user, undefined), false);
    assert.equal(isAdminBypassUser(user, ""), false);
    assert.equal(isAdminBypassUser(user, "  ,  "), false);
  });

  it("returns false when user is null or has no email", () => {
    assert.equal(isAdminBypassUser(null, "admin@example.com"), false);
    assert.equal(
      isAdminBypassUser(
        { email: undefined, email_confirmed_at: "2026-12-20T00:00:00.000Z" },
        "admin@example.com"
      ),
      false
    );
  });
});
