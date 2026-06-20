// Treverra weekly-digest email kit — §1 price drops · §2 wishlist gateways · §3 guides. Design: email-design/treverra-email-mockups.html (approved v3).
export interface DigestDrop {
  routeLine: string;   // e.g. "JFK → Barcelona → Málaga"
  gatewayLine: string; // e.g. "via Barcelona (BCN) gateway · flexible ±3 days"
  now: number;
  prior: number;
  save: number;
  pct: number;
  fareUrl: string;     // "/" pre-filled with UTM
}

export interface DigestGateway {
  gateway: string;       // headline, e.g. "Madrid (MAD)"
  reasonHtml: string;    // e.g. 'Your way in to <strong>Seville</strong>, on your wishlist'
  blurb?: string | null; // optional one-liner
  from: number | null;   // recent-low total; null when the fare line is flag-gated off (O-2)
  fareUrl: string;       // "/" pre-filled with UTM
  guideUrl?: string | null; // gateway primer /blog/{slug} with UTM, when one exists
  guideLabel?: string | null; // e.g. "Read the Madrid guide →"
}

export interface DigestGuide {
  title: string;
  excerpt: string;
  url: string;     // /blog/{slug} with UTM appended
  reason: string;  // e.g. "Lisbon · on your wishlist"
}

export interface DigestEmailInput {
  displayName: string | null;
  drops: DigestDrop[];
  gateways: DigestGateway[];
  guides: DigestGuide[];
  openTroveUrl: string;
  manageUrl: string;
  unsubscribeUrl: string;
}

const esc = (s: string): string =>
  (s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export function digestSubject(input: { drops: DigestDrop[]; gateways: DigestGateway[]; guides: DigestGuide[] }): string {
  const { drops, gateways, guides } = input;
  if (drops.length) {
    const n = guides.length;
    const place = drops[0].routeLine;
    return n > 0
      ? `Fares dropped on ${place} — and ${n} new guide${n === 1 ? "" : "s"}`
      : drops.length === 1
        ? `A fare just dropped on ${place}`
        : `${drops.length} fares dropped on what you're tracking`;
  }
  if (gateways.length) {
    return gateways.length === 1
      ? `A cheaper way in to the places you follow`
      : `${gateways.length} cheaper ways in to the places you follow`;
  }
  return guides.length === 1
    ? "A new way in to the places you follow"
    : `${guides.length} new ways in to the places you follow`;
}

const LINK = "color:#9E4E18;text-decoration:none;font-weight:700;font-family:-apple-system,BlinkMacSystemFont,Helvetica,Arial,sans-serif";
const CTA = "background:#C4621D;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:13px 30px;border-radius:24px;display:inline-block;font-family:-apple-system,BlinkMacSystemFont,Helvetica,Arial,sans-serif";
const FOOT_PREF = "color:#9E4E18;font-weight:600;text-decoration:underline";
const FOOT_LINK = "color:#8A7F76;text-decoration:underline";

function introLine(name: string, hasDrops: boolean, hasGateways: boolean, hasGuides: boolean): { h2: string; p: string } {
  if (hasDrops) {
    return {
      h2: "Here's what moved this week",
      p: `Here's what moved this week, ${name} — price drops on the trips you're tracking${hasGuides ? ", and fresh guides for the places you want to go" : ""}.`,
    };
  }
  if (hasGateways) {
    return {
      h2: "Cheaper ways in to your list",
      p: `New lows into the gateways that open up the places on your list, ${name}${hasGuides ? " — plus fresh guides below" : ""}.`,
    };
  }
  return {
    h2: "New ways in to the places you follow",
    p: `Here's what's new in the trove this week, ${name} — fresh guides for the places you're tracking.`,
  };
}

export function renderDigestEmail(input: DigestEmailInput): string {
  const name =
    input.displayName && input.displayName.trim()
      ? esc(input.displayName.trim())
      : "there";

  const hasDrops = input.drops.length > 0;
  const hasGateways = input.gateways.length > 0;
  const hasGuides = input.guides.length > 0;

  const dropCards = input.drops
    .map(
      (d) => `
      <div class="card">
        <div class="pricerow"><span class="pchip">$${d.now} <span class="was">$${d.prior}</span></span><span class="save">Save $${d.save} &middot; ${d.pct}%</span></div>
        <p class="croute">${esc(d.routeLine)}</p>
        <p class="cgate">${d.gatewayLine}</p>
        <a class="clink" href="${d.fareUrl}" style="${LINK}">See fares &rarr;</a>
      </div>`,
    )
    .join("");
  const section1 = hasDrops
    ? `<div class="sec"><p class="shead">&#8595; Price drops &middot; your saved routes</p><p class="ssub">Fares fell on trips you've saved.</p></div>${dropCards}`
    : "";

  const gatewayCards = input.gateways
    .map(
      (g) => `
      <div class="card">
        ${g.from != null ? `<div class="pricerow"><span class="pchip">from $${g.from} <span class="fmuted">&middot; recent low</span></span></div>` : ""}
        <p class="ctitle">${esc(g.gateway)}</p>
        <p class="cgate">${g.reasonHtml}</p>
        ${g.blurb ? `<p class="cexc">${esc(g.blurb)}</p>` : ""}
        <a class="clink" href="${g.fareUrl}" style="${LINK}">See fares &rarr;</a>
        ${g.guideUrl ? `<a class="clink" href="${g.guideUrl}" style="${LINK}">${esc(g.guideLabel ?? "Read the guide")} &rarr;</a>` : ""}
      </div>`,
    )
    .join("");
  const section2 = hasGateways
    ? `<div class="sec"><p class="shead">&#10022; Cheaper ways in &middot; your wishlist</p><p class="ssub">New lows into the gateways that open up the places on your list.</p></div>${gatewayCards}`
    : "";

  const guideCards = input.guides
    .map(
      (g) => `
      <div class="card">
        <p class="ctitle">${esc(g.title)}</p>
        ${g.excerpt ? `<p class="cexc">${esc(g.excerpt)}</p>` : ""}
        <p class="cmeta">${esc(g.reason)}</p>
        <a class="clink" href="${g.url}" style="${LINK}">Read the guide &rarr;</a>
      </div>`,
    )
    .join("");
  const section3 = hasGuides
    ? `<div class="sec"><p class="shead">&#9670; New in the trove</p><p class="ssub">Fresh guides for the places you follow.</p></div>${guideCards}`
    : "";

  const intro = introLine(name, hasDrops, hasGateways, hasGuides);

  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light dark">
<title>Treverra — your weekly roundup</title>
<style>
  body{margin:0;padding:0;background:#E7E2DA;-webkit-text-size-adjust:100%}
  .email{background:#FBF7F1;font-family:Georgia,'Times New Roman',serif}
  .container{max-width:600px;margin:0 auto;background:#FBF7F1}
  .e-head{padding:30px 36px 10px;text-align:center}
  .e-lockup{font-size:26px;letter-spacing:3px;color:#2A2420;font-weight:400;text-transform:uppercase}
  .e-lockup .dot{color:#C4621D}
  .e-tag{font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#8A7F76;margin-top:6px}
  .e-rule{height:2px;background:#C4621D;width:48px;margin:18px auto 0;border-radius:2px}
  .e-intro{padding:24px 36px 6px}
  .e-intro h2{font-size:22px;line-height:1.3;color:#2A2420;margin:0 0 8px;font-weight:400}
  .e-intro p{font-size:15px;line-height:1.6;color:#4A413B;margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif}
  .sec{padding:26px 36px 2px}
  .shead{font-family:-apple-system,Helvetica,Arial,sans-serif;font-size:12px;letter-spacing:1.8px;text-transform:uppercase;color:#9E4E18;font-weight:700;margin:0 0 3px}
  .ssub{font-size:12.5px;color:#8A7F76;margin:0 0 12px;line-height:1.5;font-family:-apple-system,Helvetica,Arial,sans-serif}
  .card{background:#FFFFFF;border:1px solid #ECE3D8;border-radius:12px;padding:16px 18px;margin:0 36px 12px}
  .ctitle{font-family:Georgia,serif;font-size:17px;line-height:1.35;color:#2A2420;margin:0 0 5px;font-weight:600}
  .croute{font-family:-apple-system,Helvetica,Arial,sans-serif;font-size:14px;color:#2A2420;font-weight:600;margin:0 0 4px}
  .cgate{font-size:12.5px;color:#4A413B;margin:0 0 8px;font-family:-apple-system,Helvetica,Arial,sans-serif}
  .cgate strong{color:#2A2420}
  .cexc{font-size:14px;line-height:1.55;color:#4A413B;margin:0 0 12px;font-family:-apple-system,Helvetica,Arial,sans-serif}
  .cmeta{font-size:12px;color:#8A7F76;margin:0 0 10px;font-family:-apple-system,Helvetica,Arial,sans-serif}
  .pricerow{margin-bottom:11px}
  .pchip{display:inline-block;background:#F4EBDF;color:#2A2420;font-size:13px;font-weight:700;padding:6px 12px;border-radius:20px;font-family:-apple-system,Helvetica,Arial,sans-serif}
  .pchip .was{color:#8A7F76;font-weight:400;text-decoration:line-through;margin-left:5px}
  .pchip .fmuted{color:#8A7F76;font-weight:400;margin-left:4px}
  .save{display:inline-block;background:#2E7D52;color:#fff;font-size:12px;font-weight:700;padding:6px 11px;border-radius:20px;margin-left:6px;font-family:-apple-system,Helvetica,Arial,sans-serif}
  .clink{font-size:13px;font-weight:700;letter-spacing:.3px;color:#9E4E18;text-decoration:none;font-family:-apple-system,Helvetica,Arial,sans-serif;margin-right:16px}
  .cta-wrap{padding:18px 36px 30px;text-align:center}
  .cta{background:#C4621D;color:#fff;text-decoration:none;font-size:14px;font-weight:700;padding:13px 30px;border-radius:24px;display:inline-block;font-family:-apple-system,Helvetica,Arial,sans-serif}
  .e-divider{height:1px;background:#ECE3D8;margin:6px 36px}
  .e-foot{padding:22px 36px 34px;text-align:center}
  .e-foot p{font-size:12px;line-height:1.7;color:#8A7F76;margin:0 0 6px;font-family:-apple-system,Helvetica,Arial,sans-serif}
  .e-foot a{color:#8A7F76;text-decoration:underline}
  .e-foot .pref{color:#9E4E18;font-weight:600}
  @media (max-width:480px){
    .e-head,.e-intro,.sec,.cta-wrap,.e-foot{padding-left:20px!important;padding-right:20px!important}
    .card{margin-left:20px!important;margin-right:20px!important}
    .e-divider{margin-left:20px!important;margin-right:20px!important}
  }
</style></head>
<body><div class="email">
<table class="container" role="presentation" width="100%" cellpadding="0" cellspacing="0" align="center"><tr><td>
  <div class="e-head">
    <div class="e-lockup">TREVERRA<span class="dot">.</span></div>
    <div class="e-tag">Every great trip has side quests</div>
    <div class="e-rule"></div>
  </div>
  <div class="e-intro">
    <h2>${esc(intro.h2)}</h2>
    <p>${esc(intro.p)}</p>
  </div>
  ${section1}
  ${section2}
  ${section3}
  <div class="cta-wrap"><a class="cta" href="${input.openTroveUrl}" style="${CTA}">Open your Trove</a></div>
  <div class="e-divider"></div>
  <div class="e-foot">
    <p>You're getting this because you're tracking these places on Treverra.</p>
    <p><a class="pref" href="${input.manageUrl}" style="${FOOT_PREF}">Manage your Trove &amp; email preferences</a></p>
    <p><a href="${input.unsubscribeUrl}" style="${FOOT_LINK}">Unsubscribe from the weekly digest</a></p>
    <p style="margin-top:12px">Treverra · Lisbon &amp; everywhere · hello@treverra.com</p>
  </div>
</td></tr></table>
</div></body></html>`;
}
