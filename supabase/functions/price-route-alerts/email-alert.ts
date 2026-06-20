// Treverra price-alert email (approved design v3, email 3).
// Sections: price drops (E1) + new ways in (E2) + we-found-fares (E3). Inline colors (Gmail).

export interface AlertItem {
  now: number; prior: number; save: number; pct: number;
  routeLine: string; gatewayLine: string;
  belowTarget?: string | null;
  fareUrl: string;
}
export interface NewRouteItem { destLabel: string; gateway: string; routeUrl: string; guideUrl?: string | null; }
export interface FoundFaresItem { destLabel: string; from: number | null; fareUrl: string; }
export interface AlertEmailInput {
  displayName: string | null;
  items: AlertItem[];
  newRoutes: NewRouteItem[];
  foundFares: FoundFaresItem[];
  seeAllUrl: string;
  manageUrl: string;
  turnOffUrl: string;
}

const esc = (s: string): string =>
  (s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const LINK = "color:#9E4E18;text-decoration:none;font-weight:700;font-family:-apple-system,BlinkMacSystemFont,Helvetica,Arial,sans-serif";
const CTA = "background:#C4621D;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:13px 30px;border-radius:24px;display:inline-block;font-family:-apple-system,BlinkMacSystemFont,Helvetica,Arial,sans-serif";
const FOOT_PREF = "color:#9E4E18;font-weight:600;text-decoration:underline";
const FOOT_LINK = "color:#8A7F76;text-decoration:underline";

export function alertSubject(items: AlertItem[], newRoutes: NewRouteItem[], foundFares: FoundFaresItem[]): string {
  const sections = [items.length > 0, newRoutes.length > 0, foundFares.length > 0].filter(Boolean).length;
  if (sections > 1) return "Updates on the trips you're watching";
  if (items.length) return items.length === 1 ? `Fare drop: ${items[0].routeLine} now $${items[0].now}` : `${items.length} fares just dropped on what you're watching`;
  if (newRoutes.length) return newRoutes.length === 1 ? `A new way in to ${newRoutes[0].destLabel} just opened` : `${newRoutes.length} new ways in just opened`;
  if (foundFares.length) return foundFares.length === 1 ? `We found fares for ${foundFares[0].destLabel}` : `We found fares for ${foundFares.length} places you're watching`;
  return "Updates on the trips you're watching";
}

export function renderAlertEmail(input: AlertEmailInput): string {
  const name = input.displayName && input.displayName.trim() ? esc(input.displayName.trim()) : "there";
  const nSec = [input.items.length, input.newRoutes.length, input.foundFares.length].filter((n) => n > 0).length;
  const h2 = nSec > 1 ? "Updates on what you're watching"
    : input.items.length ? "Fares just dropped on what you're watching"
    : input.newRoutes.length ? "A new way in just opened"
    : "We found fares for a place you're watching";

  const dropCards = input.items.map((it) => `
      <div class="card">
        <div class="pricerow">
          <span class="pchip">$${it.now} <span class="was">$${it.prior}</span></span>
          <span class="save">Save $${it.save} &middot; ${it.pct}%</span>
        </div>
        <p class="croute">${esc(it.routeLine)}</p>
        <p class="cgate">${esc(it.gatewayLine)}</p>
        ${it.belowTarget ? `<p class="cmeta"><span class="target">${esc(it.belowTarget)}</span></p>` : ""}
        <a class="clink" href="${it.fareUrl}" style="${LINK}">Book this fare &rarr;</a>
      </div>`).join("");
  const newCards = input.newRoutes.map((n) => `
      <div class="card">
        <p class="ctitle">${esc(n.destLabel)} — now via ${esc(n.gateway)}</p>
        <p class="cgate">A new gateway &middot; you're watching ${esc(n.destLabel)}</p>
        <a class="clink" href="${n.routeUrl}" style="${LINK}">See the route &rarr;</a>
        ${n.guideUrl ? `<a class="clink" href="${n.guideUrl}" style="${LINK}">Read the guide &rarr;</a>` : ""}
      </div>`).join("");
  const foundCards = input.foundFares.map((f) => `
      <div class="card">
        <p class="ctitle">${esc(f.destLabel)}${f.from != null ? ` — from $${f.from}` : ""}</p>
        <p class="cgate">We weren't seeing fares for this — now we are.</p>
        <a class="clink" href="${f.fareUrl}" style="${LINK}">See fares &rarr;</a>
      </div>`).join("");

  const dropSection = input.items.length ? `<div class="sec"><p class="shead">&#8595; Price drops &middot; your alerts</p></div>${dropCards}` : "";
  const newSection = input.newRoutes.length ? `<div class="sec"><p class="shead">&#10022; A new way in opened</p><p class="ssub">New gateways into places you're watching — routes that weren't there when you saved.</p></div>${newCards}` : "";
  const foundSection = input.foundFares.length ? `<div class="sec"><p class="shead">&#10022; We found fares</p><p class="ssub">Places you're watching that we couldn't price before — now we can.</p></div>${foundCards}` : "";

  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light dark">
<title>Treverra — your watch list moved</title>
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
  .cmeta{font-size:12px;margin:0 0 10px;font-family:-apple-system,Helvetica,Arial,sans-serif}
  .target{color:#2E7D52;font-weight:700}
  .pricerow{margin-bottom:11px}
  .pchip{display:inline-block;background:#F4EBDF;color:#2A2420;font-size:13px;font-weight:700;padding:6px 12px;border-radius:20px;font-family:-apple-system,Helvetica,Arial,sans-serif}
  .pchip .was{color:#8A7F76;font-weight:400;text-decoration:line-through;margin-left:5px}
  .save{display:inline-block;background:#2E7D52;color:#fff;font-size:12px;font-weight:700;padding:6px 11px;border-radius:20px;margin-left:6px;font-family:-apple-system,Helvetica,Arial,sans-serif}
  .clink{margin-right:16px}
  .cta-wrap{padding:18px 36px 30px;text-align:center}
  .e-divider{height:1px;background:#ECE3D8;margin:6px 36px}
  .e-foot{padding:22px 36px 34px;text-align:center}
  .e-foot p{font-size:12px;line-height:1.7;color:#8A7F76;margin:0 0 6px;font-family:-apple-system,Helvetica,Arial,sans-serif}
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
    <h2>${h2}</h2>
    <p>Quick one, ${name} — here's what moved on the items you asked us to watch.</p>
  </div>
  ${dropSection}
  ${newSection}
  ${foundSection}
  <div class="cta-wrap"><a href="${input.seeAllUrl}" style="${CTA}">See all your fares</a></div>
  <div class="e-divider"></div>
  <div class="e-foot">
    <p>You're getting this because you turned on alerts for these items.</p>
    <p><a href="${input.manageUrl}" style="${FOOT_PREF}">Manage your price alerts &amp; thresholds</a></p>
    <p><a href="${input.turnOffUrl}" style="${FOOT_LINK}">Turn off price alerts</a></p>
    <p style="margin-top:12px">Treverra · Lisbon &amp; everywhere · hello@treverra.com</p>
  </div>
</td></tr></table>
</div></body></html>`;
}
