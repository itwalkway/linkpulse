import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { selectRepresentativeVideos } from "./scanner/youtube";
import { buildCsvDocument, escapeCsvCell } from "./export/csv";
import { generateShareToken, sha256Hex } from "./security/tokens";
import { computeRevenueRiskEstimate } from "./dashboard/revenue-estimate";

describe("selectRepresentativeVideos", () => {
  it("returns all deduplicated videos when channel has <= 50 uploads", () => {
    const videos = Array.from({ length: 12 }, (_, i) => ({
      youtubeVideoId: i === 11 ? "vid-0" : `vid-${i}`,
      publishedAt: new Date(2026, 0, 20 - i).toISOString(),
      viewCount: (i + 1) * 100,
    }));

    const selected = selectRepresentativeVideos(videos);
    assert.equal(selected.length, 11);
    const ids = new Set(selected.map((v) => v.youtubeVideoId));
    assert.equal(ids.size, 11);
  });

  it("selects 15 newest + top-viewed older + oldest up to 50 with zero duplicates", () => {
    const videos = Array.from({ length: 120 }, (_, i) => ({
      youtubeVideoId: `vid-${i}`,
      // vid-0 is newest, vid-119 is oldest
      publishedAt: new Date(Date.UTC(2026, 0, 1) - i * 86_400_000).toISOString(),
      // Give vid-80..vid-99 huge view counts so top-viewed older & oldest are distinct
      viewCount: i >= 80 && i < 100 ? 500_000 + i : 1_000 - i,
    }));

    const selected = selectRepresentativeVideos(videos);
    assert.equal(selected.length, 50);

    const selectedIds = new Set(selected.map((v) => v.youtubeVideoId));
    assert.equal(selectedIds.size, 50);

    // All 15 newest (vid-0..vid-14) included
    for (let i = 0; i < 15; i += 1) {
      assert.equal(selectedIds.has(`vid-${i}`), true);
    }

    // High-view older videos (vid-80..vid-99) included
    assert.equal(selectedIds.has("vid-99"), true);
    assert.equal(selectedIds.has("vid-80"), true);

    // Oldest videos (vid-119) included
    assert.equal(selectedIds.has("vid-119"), true);
  });

  it("fills leftover slots by viewCount desc when top-viewed and oldest overlap", () => {
    // 60 videos where the oldest 15 are ALSO the highest-viewed 15
    const videos = Array.from({ length: 60 }, (_, i) => ({
      youtubeVideoId: `vid-${i}`,
      publishedAt: new Date(Date.UTC(2026, 0, 1) - i * 86_400_000).toISOString(),
      viewCount: i >= 45 ? 100_000 + i : 1_000 - i,
    }));

    const selected = selectRepresentativeVideos(videos);
    assert.equal(selected.length, 50);
    assert.equal(new Set(selected.map((v) => v.youtubeVideoId)).size, 50);
  });
});

describe("CSV escaping & formula-injection neutralization", () => {
  it("neutralizes leading =, +, -, @, tab, and CR characters", () => {
    assert.equal(escapeCsvCell("=CMD()"), "'=CMD()");
    assert.equal(escapeCsvCell("+1+1"), "'+1+1");
    assert.equal(escapeCsvCell("-2+3"), "'-2+3");
    assert.equal(escapeCsvCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
    assert.equal(escapeCsvCell("\t123"), "'\t123");
    assert.equal(escapeCsvCell("\r123"), `"\'\r123"`);
  });

  it("escapes commas, double quotes, and newlines per RFC 4180", () => {
    assert.equal(escapeCsvCell('hello, "world"'), '"hello, ""world"""');
    assert.equal(escapeCsvCell("line1\nline2"), '"line1\nline2"');
    const doc = buildCsvDocument(["Col1", "Col2"], [["=1+1", 'a,"b"']]);
    assert.equal(doc, 'Col1,Col2\r\n\'=1+1,"a,""b"""');
  });
});

describe("Share token generation & hashing", () => {
  it("generates URL-safe tokens and deterministic SHA-256 hashes", () => {
    const token = generateShareToken();
    assert.match(token, /^[A-Za-z0-9_-]{20,64}$/);
    const hash1 = sha256Hex(token);
    const hash2 = sha256Hex(token);
    assert.equal(hash1, hash2);
    assert.match(hash1, /^[a-f0-9]{64}$/);
  });
});

describe("computeRevenueRiskEstimate", () => {
  it("computes monthly clicks and revenue at risk while excluding needs_manual_check", () => {
    const estimate = computeRevenueRiskEstimate(
      [
        { status: "confirmed_broken", combinedViews: 20_000, combinedVelocity30d: 6_000 },
        { status: "param_dropped", combinedViews: 10_000, combinedVelocity30d: 4_000 },
        { status: "needs_manual_check", combinedViews: 90_000, combinedVelocity30d: 50_000 },
        { status: "redirect_changed", combinedViews: 15_000, combinedVelocity30d: 5_000 },
      ],
      2.0,
      0.25
    );

    assert.equal(estimate.affectedIssueCount, 2);
    assert.equal(estimate.affectedDeltaViews, 10_000);
    assert.equal(estimate.affectedTotalViews, 30_000);
    assert.equal(estimate.isColdStart, false);
    assert.equal(estimate.estimatedMonthlyClicks, 200);
    assert.equal(estimate.estimatedMonthlyRevenue, 50);
  });

  it("flags cold start when affected delta views < 50 while preserving total catalog views", () => {
    const estimate = computeRevenueRiskEstimate(
      [{ status: "confirmed_broken", combinedViews: 12_500, combinedVelocity30d: 0 }],
      1.5,
      0.2
    );

    assert.equal(estimate.isColdStart, true);
    assert.equal(estimate.affectedTotalViews, 12_500);
    assert.equal(estimate.estimatedMonthlyClicks, 0);
    assert.equal(estimate.estimatedMonthlyRevenue, 0);
  });
});
