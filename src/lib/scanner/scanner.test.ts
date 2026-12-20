import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractLinksFromDescription } from "./extractor";
import {
  checkSingleLink,
  detectParamStripping,
  detectRedirectChange,
  detectSoft404,
  getRegistrableDomain,
} from "./checker";
import { deduplicateVideoOccurrences } from "./dedup";
import { prioritizeLinksForCheck } from "./prioritize";
import { sortFixQueueItems } from "../dashboard/queue-sort";
import { SsrfBlockedError, validateUrlForFetch } from "./ssrf";

describe("extractor", () => {
  it("detects malformed protocol htps:// and joined URLs", () => {
    const desc = [
      "Check out htps://mytool.io/deal",
      "Also https://first.comhttps://second.com",
    ].join("\n");

    const links = extractLinksFromDescription(desc);
    assert.equal(links.length, 3);

    assert.equal(links[0]!.hasFormatTypo, true);
    assert.equal(links[0]!.normalizedUrl, "https://mytool.io/deal");
    assert.equal(links[0]!.lineNumber, 1);

    assert.equal(links[1]!.hasFormatTypo, true);
    assert.equal(links[1]!.normalizedUrl, "https://first.com");
    assert.equal(links[2]!.hasFormatTypo, true);
    assert.equal(links[2]!.normalizedUrl, "https://second.com");
  });

  it("strips trailing punctuation and flags unbalanced ).", () => {
    const desc = [
      "Try https://tool.com, it is fast.",
      "Broken paren https://oops.com).",
    ].join("\n");

    const links = extractLinksFromDescription(desc);
    assert.equal(links.length, 2);
    assert.equal(links[0]!.normalizedUrl, "https://tool.com");
    assert.equal(links[1]!.normalizedUrl, "https://oops.com");
    assert.equal(links[1]!.hasFormatTypo, true);
  });

  it("does not extract bare prose dot-joins like 'Gemini Spark.This is easy'", () => {
    const desc = [
      "Using Gemini Spark.This is easy to follow.",
      "Real bare domain: notion.so/templates",
      "Real www domain: www.hostinger.com/deal",
    ].join("\n");

    const links = extractLinksFromDescription(desc);
    assert.equal(links.length, 2);
    assert.equal(links[0]!.normalizedUrl, "https://notion.so/templates");
    assert.equal(links[1]!.normalizedUrl, "https://www.hostinger.com/deal");
  });

  it("does not extract bare prose/product names like BeamNG.drive, Next.js, Node.js, or README.md", () => {
    const desc = [
      "...screen sharing in BeamNG.drive and GTA VI...",
      "Built with Next.js and Node.js, see README.md",
    ].join("\n");

    const links = extractLinksFromDescription(desc);
    assert.equal(links.length, 0);
  });

  it("extracts explicit .drive URLs, path-based bare domains, and standard bare web TLDs", () => {
    const desc = [
      "Visit https://beamng.drive",
      "See beamng.drive/mods",
      "Check make.com, solid.tech/matt, and instagram.com/mattvidpro",
    ].join("\n");

    const links = extractLinksFromDescription(desc);
    assert.equal(links.length, 5);
    assert.equal(links[0]!.normalizedUrl, "https://beamng.drive");
    assert.equal(links[1]!.normalizedUrl, "https://beamng.drive/mods");
    assert.equal(links[2]!.normalizedUrl, "https://make.com");
    assert.equal(links[3]!.normalizedUrl, "https://solid.tech/matt");
    assert.equal(links[4]!.normalizedUrl, "https://instagram.com/mattvidpro");
  });

  it("categorizes social links as unmonitored and affiliate/special links as monitored", () => {
    const desc = [
      "Twitter: https://x.com/creator",
      "Discord: https://discord.gg/abc123",
      "Notion: https://notion.site/roadmap",
      "Short: https://goo.gl/xyz",
      "Sponsor: https://vercel.com?via=creator&ref=yt",
    ].join("\n");

    const links = extractLinksFromDescription(desc);
    assert.equal(links.length, 5);

    assert.equal(links[0]!.linkCategory, "social");
    assert.equal(links[0]!.isMonitored, false);

    assert.equal(links[1]!.linkCategory, "discord");
    assert.equal(links[1]!.isMonitored, true);

    assert.equal(links[2]!.linkCategory, "drive_notion");
    assert.equal(links[2]!.isMonitored, true);

    assert.equal(links[3]!.linkCategory, "googl");
    assert.equal(links[3]!.isMonitored, true);

    assert.equal(links[4]!.linkCategory, "affiliate_tool");
    assert.equal(links[4]!.isMonitored, true);
    assert.deepEqual(links[4]!.originalParams, ["ref", "via"]);
  });
});

describe("affiliate param stripping & checker heuristics", () => {
  it("detects dropped affiliate parameters including fpr", () => {
    const res = detectParamStripping(
      "https://saas.com/pricing?via=tech&utm_source=youtube",
      "https://saas.com/pricing"
    );
    assert.deepEqual(res.droppedParams, ["via", "utm_source"]);

    const fprLinks = extractLinksFromDescription(
      "Try Higgsfield: https://higgsfield.ai/?fpr=creator99"
    );
    assert.equal(fprLinks[0]?.linkCategory, "affiliate_tool");
    assert.deepEqual(fprLinks[0]?.originalParams, ["fpr"]);

    const fprRes = detectParamStripping(
      "https://higgsfield.ai/?fpr=creator99",
      "https://higgsfield.ai/"
    );
    assert.deepEqual(fprRes.droppedParams, ["fpr"]);

    const partnerRes = detectParamStripping(
      "https://n8n.io/?ps_partner_key=pk1&invite_code=inv1&gspk=gp1&utm_source=yt&utm_campaign=launch",
      "https://n8n.io/?utm_source=yt&utm_campaign=launch"
    );
    assert.deepEqual(partnerRes.droppedParams, [
      "ps_partner_key",
      "invite_code",
      "gspk",
    ]);
  });

  it("preserves affiliate parameters when still present", () => {
    const res = detectParamStripping(
      "https://saas.com/?fp_ref=abc",
      "https://app.saas.com/signup?fp_ref=abc"
    );
    assert.deepEqual(res.droppedParams, []);
  });

  it("detects domain change and deep path collapse", () => {
    const domainChanged = detectRedirectChange(
      "https://old.io/deal",
      "https://new.io/deal"
    );
    assert.equal(domainChanged.changed, true);

    const pathCollapsed = detectRedirectChange(
      "https://vendor.com/products/widget",
      "https://vendor.com/"
    );
    assert.equal(pathCollapsed.changed, true);
  });

  it("ignores Soft-404 cues inside script/hydration payloads while catching visible text", () => {
    const hydrationHtml = `
      <html>
        <head><title>Skool - Jono Catliff invited you</title></head>
        <body>
          <div>Jono Catliff invited you to join Automatable</div>
          <script id="__NEXT_DATA__" type="application/json">{"errors":{"suspended":"account suspended"}}</script>
          <style>.hidden::after { content: "page not found"; }</style>
        </body>
      </html>
    `;
    assert.equal(detectSoft404(hydrationHtml), null);

    const visibleSuspendedHtml = `
      <html>
        <head><title>Notice</title></head>
        <body><h1>This account suspended due to billing</h1></body>
      </html>
    `;
    assert.ok(detectSoft404(visibleSuspendedHtml));
  });

  it("treats custom short-links redirecting to YouTube videos as healthy non-issues", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "https://jonocatliff.com/youtube/flj2") {
        return new Response(null, {
          status: 302,
          headers: { location: "https://www.youtube.com/watch?v=flj2-nNsN4w" },
        });
      }
      return new Response("<html><body>YouTube</body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    };
    const mockDns = async () => [{ address: "93.184.216.34", family: 4 }];

    const res = await checkSingleLink(
      { url: "https://jonocatliff.com/youtube/flj2", linkCategory: "resource" },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(res.status, "healthy");
    assert.equal(res.shortenerLabel, "YouTube redirect");
  });

  it("treats affiliate/partner redirects (via, invite_code, ps_partner_key, gspk, utm_creator, utm_source+utm_campaign) as healthy while flagging bare domain jumps", async () => {
    const mockDns = async () => [{ address: "93.184.216.34", family: 4 }];

    const cases = [
      {
        from: "https://jonocatliff.com/go/instantly/vid1",
        to: "https://instantly.ai/?via=jono",
      },
      {
        from: "https://jonocatliff.com/go/higgsfield/vid1",
        to: "https://higgsfield.ai/?utm_category=af&utm_creator=jonocatliff&invite_code=abc",
      },
      {
        from: "https://jonocatliff.com/go/n8n/vid1",
        to: "https://n8n.io/?ps_partner_key=pk1&ps_xid=x1&gsxid=g1&gspk=gp1",
      },
      {
        from: "https://jonocatliff.com/go/apollo/vid1",
        to: "https://www.apollo.io/sign-up?gspartnerkey=k1&utm_medium=partnerz&utm_source=affiliates_partnerstack",
      },
      {
        from: "https://jonocatliff.com/skool/vid1",
        to: "https://www.skool.com/automatable/about?utm_source=youtube&utm_campaign=launch",
      },
    ];

    for (const c of cases) {
      const mockFetch: typeof fetch = async (input) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url === c.from) {
          return new Response(null, { status: 302, headers: { location: c.to } });
        }
        return new Response("<html><body>Partner Landing</body></html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      };

      const res = await checkSingleLink(
        { url: c.from, linkCategory: "resource" },
        { fetchImpl: mockFetch, dnsLookup: mockDns }
      );
      assert.equal(res.status, "healthy", `Expected healthy for ${c.to}`);
    }

    // Bare cross-domain redirect with no tracking params should still surface redirect_changed
    const bareFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "https://jonocatliff.com/go/zapier/vid1") {
        return new Response(null, {
          status: 302,
          headers: { location: "https://zapier.com/" },
        });
      }
      return new Response("<html><body>Zapier</body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    };

    const bareRes = await checkSingleLink(
      { url: "https://jonocatliff.com/go/zapier/vid1", linkCategory: "resource" },
      { fetchImpl: bareFetch, dnsLookup: mockDns }
    );
    assert.equal(bareRes.status, "redirect_changed");
  });

  it("detects Soft-404 HTML cues", () => {
    assert.ok(detectSoft404("<html><title>Page Not Found</title></html>"));
    assert.ok(detectSoft404("<div>Sorry, this offer expired last week.</div>"));
    assert.equal(detectSoft404("<html><body>Welcome to SaaS</body></html>"), null);
  });

  it("treats same-brand subdomain redirects (go.danmartell.com -> ai.danmartell.com) as healthy", async () => {
    assert.equal(getRegistrableDomain("go.danmartell.com"), "danmartell.com");
    assert.equal(getRegistrableDomain("ai.danmartell.com"), "danmartell.com");

    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("https://go.danmartell.com")) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://ai.danmartell.com/workshop" },
        });
      }
      return new Response("<html><body>AI Workshop</body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    };
    const mockDns = async () => [{ address: "93.184.216.34", family: 4 }];

    const res = await checkSingleLink(
      { url: "https://go.danmartell.com/free", linkCategory: "resource" },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(res.status, "healthy");
    assert.equal(res.finalUrl, "https://ai.danmartell.com/workshop");
  });

  it("treats branded redirect to campaign subdomain with UTMs as healthy on first scan", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("https://go.danmartell.com")) {
        return new Response(null, {
          status: 302,
          headers: {
            location:
              "https://ai.danmartell.com/?utm_source=youtube&utm_medium=video&utm_campaign=aifw&utm_content=LF742",
          },
        });
      }
      return new Response("<html><body>AI Founder Workshop</body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    };
    const mockDns = async () => [{ address: "93.184.216.34", family: 4 }];

    const res = await checkSingleLink(
      {
        url: "https://go.danmartell.com/aifw-yt-video-lf742",
        linkCategory: "resource",
      },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(res.status, "healthy");
    assert.equal(
      res.finalUrl,
      "https://ai.danmartell.com/?utm_source=youtube&utm_medium=video&utm_campaign=aifw&utm_content=LF742"
    );
  });

  it("flags branded redirect collapsing to bare www homepage without UTMs as redirect_changed", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("https://go.brand.com")) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://www.brand.com/" },
        });
      }
      return new Response("<html><body>Brand Home</body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    };
    const mockDns = async () => [{ address: "93.184.216.34", family: 4 }];

    const res = await checkSingleLink(
      {
        url: "https://go.brand.com/expired-offer",
        linkCategory: "resource",
      },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(res.status, "redirect_changed");
  });

  it("flags same-host deep path collapse to homepage as redirect_changed", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "https://saas.com/old-pricing") {
        return new Response(null, {
          status: 301,
          headers: { location: "https://saas.com/" },
        });
      }
      return new Response("<html><body>SaaS Home</body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    };
    const mockDns = async () => [{ address: "93.184.216.34", family: 4 }];

    const res = await checkSingleLink(
      {
        url: "https://saas.com/old-pricing",
        linkCategory: "resource",
      },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(res.status, "redirect_changed");
  });

  it("treats healthy known shorteners (bit.ly -> buybackyourtime.com) as healthy on first scan", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("https://bit.ly")) {
        return new Response(null, {
          status: 301,
          headers: { location: "https://buybackyourtime.com/" },
        });
      }
      return new Response("<html><body>Buy Back Your Time</body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    };
    const mockDns = async () => [{ address: "93.184.216.34", family: 4 }];

    const firstScan = await checkSingleLink(
      { url: "https://bit.ly/3xYz", linkCategory: "affiliate_tool" },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(firstScan.status, "healthy");
    assert.equal(firstScan.isShortener, true);
    assert.equal(firstScan.shortenerLabel, "Shortener → buybackyourtime.com");

    // Subsequent re-check if destination domain changed later
    const laterScan = await checkSingleLink(
      {
        url: "https://bit.ly/3xYz",
        linkCategory: "affiliate_tool",
        previousFinalUrl: "https://differentdomain.com/",
      },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(laterScan.status, "redirect_changed");
  });

  it("deduplicates multiple mentions of the same link within 1 video", () => {
    const stats = deduplicateVideoOccurrences([
      {
        videoId: "vid-1",
        youtubeVideoId: "abc123",
        videoTitle: "How to Buy Back Your Time",
        viewCount: 51459,
        viewVelocity30d: 1200,
        lineNumber: 1,
        lineSnippet: "Get the book: https://buybackyourtime.com",
      },
      {
        videoId: "vid-1",
        youtubeVideoId: "abc123",
        videoTitle: "How to Buy Back Your Time",
        viewCount: 51459,
        viewVelocity30d: 1200,
        lineNumber: 27,
        lineSnippet: "Mentioned again: https://buybackyourtime.com",
      },
    ]);

    assert.equal(stats.uniqueVideoCount, 1);
    assert.equal(stats.totalMentions, 2);
    assert.equal(stats.combinedViews, 51459);
    assert.equal(stats.combinedVelocity30d, 1200);
    assert.equal(stats.uniqueVideos[0]!.mentions.length, 2);
  });

  it("falls back from HEAD 404 to GET and marks healthy on 200/302", async () => {
    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (init?.method === "HEAD") {
        return new Response(null, { status: 404 });
      }
      if (url === "https://manychat.partnerlinks.io/2d91p9e4j21h") {
        return new Response(null, {
          status: 302,
          headers: { location: "https://manychat.com/?utm_source=partner" },
        });
      }
      return new Response("<html><body>Manychat</body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    };
    const mockDns = async () => [{ address: "93.184.216.34", family: 4 }];

    const res = await checkSingleLink(
      {
        url: "https://manychat.partnerlinks.io/2d91p9e4j21h",
        linkCategory: "affiliate_tool",
      },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(res.status, "healthy");
    assert.equal(res.finalUrl, "https://manychat.com/?utm_source=partner");
  });

  it("treats official affiliate tracking hops (hostinger -> hostg.xyz aff_c) as healthy baseline", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "https://hostinger.com/santrelmedia10") {
        return new Response(null, {
          status: 302,
          headers: {
            location:
              "https://www.hostg.xyz/aff_c?offer_id=382&aff_id=52369&url_id=4368",
          },
        });
      }
      return new Response("<html><body>Hostinger Deal</body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    };
    const mockDns = async () => [{ address: "93.184.216.34", family: 4 }];

    const res = await checkSingleLink(
      {
        url: "https://hostinger.com/santrelmedia10",
        linkCategory: "affiliate_tool",
      },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(res.status, "healthy");
    assert.equal(
      res.finalUrl,
      "https://www.hostg.xyz/aff_c?offer_id=382&aff_id=52369&url_id=4368"
    );
  });

  it("preserves underlying error.cause code in statusReason instead of generic fetch failed", async () => {
    const causeErr = Object.assign(new Error("read ECONNRESET"), {
      code: "ECONNRESET",
    });
    const fetchErr = new TypeError("fetch failed", { cause: causeErr });
    const mockFetch: typeof fetch = async () => {
      throw fetchErr;
    };
    const mockDns = async () => [{ address: "93.184.216.34", family: 4 }];

    const res = await checkSingleLink(
      {
        url: "https://santrelmedia.com/some-link",
        linkCategory: "resource",
      },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(res.status, "needs_manual_check");
    assert.match(res.statusReason ?? "", /ECONNRESET/);
  });

  it("preserves www. on extraction/check and retries bare domain DNS failure with www.", async () => {
    const extracted = extractLinksFromDescription(
      "CJ link: https://www.tkqlhce.com/click-101927813-17365611"
    );
    assert.equal(
      extracted[0]?.normalizedUrl,
      "https://www.tkqlhce.com/click-101927813-17365611"
    );
    assert.equal(extracted[0]?.linkCategory, "affiliate_tool");

    const mockDns = async (hostname: string) => {
      if (hostname === "tkqlhce.com") {
        throw Object.assign(new Error("getaddrinfo ENOTFOUND tkqlhce.com"), {
          code: "ENOTFOUND",
        });
      }
      return [{ address: "93.184.216.34", family: 4 }];
    };

    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("https://www.tkqlhce.com")) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://vendor.com/?cjdata=MXxOfDB8WXww" },
        });
      }
      return new Response("<html><body>Vendor</body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    };

    // Bare domain fails DNS, retries once with www., and resolves healthy
    const res = await checkSingleLink(
      {
        url: "https://tkqlhce.com/click-101927813-17365611",
        linkCategory: "affiliate_tool",
      },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(res.status, "healthy");
    assert.equal(res.finalUrl, "https://vendor.com/?cjdata=MXxOfDB8WXww");
  });

  it("treats zc.s.gy shortlink -> zapier.com with UTMs as healthy baseline and alerts on later change", async () => {
    const targetUrl =
      "https://zapier.com/mcp?utm_campaign=zapier&utm_source=youtube&utm_content=123";
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "https://zc.s.gy/sU9Gyx") {
        return new Response(null, {
          status: 302,
          headers: { location: targetUrl },
        });
      }
      return new Response("<html><body>Zapier MCP</body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    };
    const mockDns = async () => [{ address: "93.184.216.34", family: 4 }];

    const first = await checkSingleLink(
      { url: "https://zc.s.gy/sU9Gyx", linkCategory: "affiliate_tool" },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(first.status, "healthy");
    assert.equal(first.finalUrl, targetUrl);

    const changed = await checkSingleLink(
      {
        url: "https://zc.s.gy/sU9Gyx",
        linkCategory: "affiliate_tool",
        previousFinalUrl: "https://otherdomain.com/",
      },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(changed.status, "redirect_changed");
  });

  it("treats appsumo.8odi.net -> appsumo.com with clickId/irgwc/afsrc as healthy baseline", async () => {
    const targetUrl =
      "https://appsumo.com/?clickId=abc123&irgwc=1&afsrc=1&utm_source=IR";
    const extracted = extractLinksFromDescription(
      `Deal: https://appsumo.8odi.net/k4QrVV`
    );
    assert.equal(extracted[0]?.linkCategory, "affiliate_tool");

    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "https://appsumo.8odi.net/k4QrVV") {
        return new Response(null, {
          status: 302,
          headers: { location: targetUrl },
        });
      }
      return new Response("<html><body>AppSumo</body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    };
    const mockDns = async () => [{ address: "93.184.216.34", family: 4 }];

    const first = await checkSingleLink(
      { url: "https://appsumo.8odi.net/k4QrVV", linkCategory: "affiliate_tool" },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(first.status, "healthy");
    assert.equal(first.finalUrl, targetUrl);

    const changed = await checkSingleLink(
      {
        url: "https://appsumo.8odi.net/k4QrVV",
        linkCategory: "affiliate_tool",
        previousFinalUrl: "https://hijacked-site.com/",
      },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(changed.status, "redirect_changed");
  });

  it("prioritizes pending links first, then null/oldest last_checked_at, skipping unmonitored/ignored/fixed", () => {
    const items = [
      {
        id: "checked-new",
        status: "healthy",
        is_monitored: true,
        is_ignored: false,
        fixed_at: null,
        last_checked_at: "2026-12-20T10:00:00.000Z",
      },
      {
        id: "unmonitored",
        status: "pending",
        is_monitored: false,
        is_ignored: false,
        fixed_at: null,
        last_checked_at: null,
      },
      {
        id: "ignored",
        status: "pending",
        is_monitored: true,
        is_ignored: true,
        fixed_at: null,
        last_checked_at: null,
      },
      {
        id: "fixed",
        status: "healthy",
        is_monitored: true,
        is_ignored: false,
        fixed_at: "2026-12-19T00:00:00.000Z",
        last_checked_at: null,
      },
      {
        id: "checked-old",
        status: "needs_manual_check",
        is_monitored: true,
        is_ignored: false,
        fixed_at: null,
        last_checked_at: "2026-12-18T10:00:00.000Z",
      },
      {
        id: "unchecked-non-pending",
        status: "suspect_fail",
        is_monitored: true,
        is_ignored: false,
        fixed_at: null,
        last_checked_at: null,
      },
      {
        id: "pending-1",
        status: "pending",
        is_monitored: true,
        is_ignored: false,
        fixed_at: null,
        last_checked_at: null,
      },
      {
        id: "pending-2",
        status: "pending",
        is_monitored: true,
        is_ignored: false,
        fixed_at: null,
        last_checked_at: null,
      },
    ];

    const res = prioritizeLinksForCheck(items, 3);
    assert.deepEqual(
      res.batch.map((x) => x.id),
      ["pending-1", "pending-2", "unchecked-non-pending"]
    );
    assert.equal(res.totalPendingBeforeRun, 2);
    assert.equal(res.remainingPendingAfterBatch, 0);

    const resCap1 = prioritizeLinksForCheck(items, 1);
    assert.deepEqual(
      resCap1.batch.map((x) => x.id),
      ["pending-1"]
    );
    assert.equal(resCap1.remainingPendingAfterBatch, 1);

    const resAll = prioritizeLinksForCheck(items, 10);
    assert.deepEqual(
      resAll.batch.map((x) => x.id),
      [
        "pending-1",
        "pending-2",
        "unchecked-non-pending",
        "checked-old",
        "checked-new",
      ]
    );
  });

  it("skips suspect_fail with future next_recheck_at and includes it once due", () => {
    const now = Date.parse("2026-12-20T12:00:00.000Z");
    const items = [
      {
        id: "future-retry",
        status: "suspect_fail",
        is_monitored: true,
        is_ignored: false,
        fixed_at: null,
        last_checked_at: "2026-12-20T10:00:00.000Z",
        next_recheck_at: "2026-12-20T18:00:00.000Z",
      },
      {
        id: "due-retry",
        status: "suspect_fail",
        is_monitored: true,
        is_ignored: false,
        fixed_at: null,
        last_checked_at: "2026-12-20T02:00:00.000Z",
        next_recheck_at: "2026-12-20T10:00:00.000Z",
      },
    ];

    const res = prioritizeLinksForCheck(items, 30, now);
    assert.deepEqual(
      res.batch.map((x) => x.id),
      ["due-retry"]
    );
    assert.equal(res.waitingRetryCount, 1);
  });

  it("sorts Fix Queue by severity first, then views/velocity within the same tier", () => {
    const sorted = sortFixQueueItems(
      [
        { status: "needs_manual_check", combinedViews: 500000, combinedVelocity30d: 9000 },
        { status: "redirect_changed", combinedViews: 100000, combinedVelocity30d: 5000 },
        { status: "param_dropped", combinedViews: 20000, combinedVelocity30d: 1000 },
        { status: "confirmed_broken", combinedViews: 500, combinedVelocity30d: 10 },
        { status: "suspect_fail", combinedViews: 1500, combinedVelocity30d: 50 },
      ],
      "views"
    );

    assert.deepEqual(
      sorted.map((s) => s.status),
      [
        "suspect_fail",
        "confirmed_broken",
        "param_dropped",
        "redirect_changed",
        "needs_manual_check",
      ]
    );
  });

  it("implements 2-stage retry (suspect_fail -> confirmed_broken) on 404", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response("Not Found", { status: 404 });
    const mockDns = async () => [{ address: "93.184.216.34", family: 4 }];

    const first = await checkSingleLink(
      { url: "https://example.com/missing", linkCategory: "resource" },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(first.status, "suspect_fail");
    assert.equal(first.failStreak, 1);
    assert.ok(first.nextRecheckAt);

    const second = await checkSingleLink(
      {
        url: "https://example.com/missing",
        linkCategory: "resource",
        previousFailStreak: first.failStreak,
      },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(second.status, "confirmed_broken");
    assert.equal(second.failStreak, 2);
    assert.equal(second.nextRecheckAt, null);
  });
});

describe("ssrf", () => {
  const blockedUrls = [
    "http://127.0.0.1/admin",
    "http://169.254.169.254/latest/meta-data/",
    "http://10.0.0.1/",
    "http://172.16.0.5/",
    "http://192.168.1.1/",
    "http://0.0.0.0/",
    "http://localhost:3000/",
    "http://[::1]/",
    "http://[fc00::1]/",
    "http://[fe80::1]/",
    "file:///etc/passwd",
  ];

  for (const url of blockedUrls) {
    it(`blocks ${url}`, async () => {
      await assert.rejects(
        () => validateUrlForFetch(url),
        (err: unknown) => err instanceof SsrfBlockedError
      );
    });
  }

  it("blocks hostnames whose DNS resolves to private IPs", async () => {
    await assert.rejects(
      () =>
        validateUrlForFetch("https://evil.example.com", async () => [
          { address: "127.0.0.1", family: 4 },
        ]),
      (err: unknown) => err instanceof SsrfBlockedError
    );
  });

  it("allows public IP addresses", async () => {
    const res = await validateUrlForFetch("https://example.com", async () => [
      { address: "93.184.216.34", family: 4 },
    ]);
    assert.equal(res.url.hostname, "example.com");
    assert.deepEqual(res.resolvedAddresses, ["93.184.216.34"]);
  });

  it("blocks redirects to private/metadata IPs", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { location: "http://169.254.169.254/latest/meta-data/" },
      });
    const mockDns = async () => [{ address: "93.184.216.34", family: 4 }];

    const res = await checkSingleLink(
      { url: "https://example.com/redirect", linkCategory: "resource" },
      { fetchImpl: mockFetch, dnsLookup: mockDns }
    );
    assert.equal(res.status, "needs_manual_check");
    assert.match(res.statusReason ?? "", /Blocked private\/reserved IP/i);
  });
});
