// Treverra price-alert email (approved design v3, email 3 — price-drop section).
// Inline anchor colors (Gmail strips <style>). New-route section lands in E2.

export interface AlertItem {
  now: number;
  prior: number;
  save: number;
  pct: number;
  routeLine: string;     // e.g. "New York → Athens"
  gatewayLine: string;   // e.g. "via Barcelona (BCN) gateway · watching Jul"
  belowTarget?: string | null; // e.g. "Below your $210 target"
  fareUrl: string;       // homepage search, pre-filled + UTM
}
export interface AlertEmailInput {
  displayName: string | null;
  items: AlertItem[];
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

export function alertSubject(items: AlertItem[]): string {
  if (items.length === 1) return `Fare drop: ${items[0].routeLine} now $${items[0].now}`;
  return `${items.length} fares just dropped on what you're watching`;
}

export function renderAlertEmail(input: AlertEmailInput): string {
  const name = input.displayName && input.displayName.trim() ? esc(input.displayName.trim()) : "there";
  const cards = input.items.map((it) => `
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

  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light dark">
<title>Treverra — a fare just dropped</title>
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
  .shead{font-family:-apple-system,Helvetica,Arial,sans-serif;font-size:12px;letter-spacing:1.8px;text-transform:uppercase;color:#9E4E18;font-weight:700;margin:0 0 12px}
  .card{background:#FFFFFF;border:1px solid #ECE3D8;border-radius:12px;padding:16px 18px;margin:0 36px 12px}
  .croute{font-family:-apple-system,Helvetica,Arial,sans-serif;font-size:14px;color:#2A2420;font-weight:600;margin:0 0 4px}
  .cgate{font-size:12.5px;color:#4A413B;margin:0 0 8px;font-family:-apple-system,Helvetica,Arial,sans-serif}
  .cmeta{font-size:12px;margin:0 0 10px;font-family:-apple-system,Helvetica,Arial,sans-serif}
  .target{color:#2E7D52;font-weight:700}
  .pricerow{margin-bottom:11px}
  .pchip{display:inline-block;background:#F4EBDF;color:#2A2420;font-size:13px;font-weight:700;padding:6px 12px;border-radius:20px;font-family:-apple-system,Helvetica,Arial,sans-serif}
  .pchip .was{color:#8A7F76;font-weight:400;text-decoration:line-through;margin-left:5px}
  .save{display:inline-block;background:#2E7D52;color:#fff;font-size:12px;font-weight:700;padding:6px 11px;border-radius:20px;margin-left:6px;font-family:-apple-system,Helvetica,Arial,sans-serif}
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
    <h2>Fares just dropped on what you're watching</h2>
    <p>Quick one, ${name} — prices moved on items you asked us to keep an eye on.</p>
  </div>
  <div class="sec"><p class="shead">&#8595; Price drops &middot; your alerts</p></div>
  ${cards}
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
