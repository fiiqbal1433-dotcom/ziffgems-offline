'use strict';
// ZIFF GEMS · trust & authenticity layer (loaded after app.js).
// Adds: tested/verified stone tiers, certificate panel, stone-ID + lab-report verification,
// custom-cut service, policies, FAQ and the extra home-page trust sections.

// ---- Business terms shown on the Policies / FAQ pages. Edit these to match your real policy. ----
const ZIFF_POLICY = {
  inspectionDays: 7,          // days a buyer has to inspect a delivered stone and request a return
  depositNote: 'a deposit agreed in writing before any cutting starts',
  tolerance: '±0.3 ct and ±0.3 mm',
  shipping: 'Insured shipping, with a tracking number sent on WhatsApp.',
  payment: 'Bank transfer, UPI or other methods confirmed on WhatsApp. A numbered invoice is issued for every sale.'
};

// Official lab verification pages. GIA accepts the report number in the link; the others are opened at their site.
const LABS = {
  'GIA': n => 'https://www.gia.edu/report-check' + (n ? '?reportno=' + encodeURIComponent(n) : ''),
  'IGI': () => 'https://www.igi.org/verify-your-report/',
  'SSEF': () => 'https://www.ssef.ch/',
  'GRS': () => 'https://www.gemresearch.ch/',
  'Gübelin': () => 'https://www.gubelingemlab.com/'
};
const labUrl = (lab, n) => (LABS[lab] ? LABS[lab](n) : '');
const stoneOf = id => st.products.find(p => !p.isReference && [p.id, p.stoneId].some(x => String(x || '').toUpperCase() === String(id || '').trim().toUpperCase()));

function tierLabel(p) {
  if (p.tier === 'tested') return '✓ TESTED · REPORT SHOWN';
  if (p.tier === 'verified') return '✓ TESTED · REPORT ON REQUEST';
  return p.stock === 'Limited' ? 'LIMITED · NOT YET TESTED' : 'OWNER LISTING · NOT YET TESTED';
}
function sourceText(p) { return p.testSource && p.testSource !== 'None' ? (p.testSource === 'ZIFF GEMS in-house test' ? 'ZIFF GEMS in-house test' : p.testSource + ' (independent lab)') : 'Not tested yet'; }
function reportLine(p) {
  if (p.tier === 'tested') return `${sourceText(p)}${p.reportNumber ? ' · report ' + p.reportNumber : ''}`;
  if (p.tier === 'verified') return `${sourceText(p)} · full report on request`;
  return p.certificate || 'Not tested yet';
}
function ownerSpecs(p) {
  return [['Stone ID', p.stoneId || p.id], ['Gemstone', p.type], ['Natural / synthetic', p.nature || 'Not yet determined'], ['Colour', p.color], ['Cut', p.cut], ['Shape', p.shape || '—'], ['Dimensions', p.dimensions || '—'], ['Origin', p.origin], ['Treatment', p.treatment], ['Clarity', p.clarity], ['Weight', p.carat + ' carats'], ['Status', p.stock]];
}
function certPanel(p) {
  const wa = `data-wa-text="${esc(`Hello ZIFF GEMS, please share the test report and details for stone ID ${p.stoneId || p.id} (${p.name}).`)}"`;
  if (p.tier === 'tested') {
    const lab = labUrl(p.testSource, p.reportNumber);
    return `<div class="cert-panel tested"><div class="cert-head"><span class="cert-badge">✓ TESTED · REPORT SHOWN</span><b>${esc(p.stoneId || p.id)}</b></div>
<div class="cert-grid"><div><small>Tested by</small><strong>${esc(sourceText(p))}</strong></div><div><small>Report no.</small><strong>${esc(p.reportNumber || '—')}</strong></div><div><small>Test date</small><strong>${esc(niceDate(p.testDate))}</strong></div><div><small>Natural / synthetic</small><strong>${esc(p.nature || 'Not yet determined')}</strong></div></div>
<div class="cert-actions">${lab ? `<a class="btn-primary" href="${esc(lab)}" target="_blank" rel="noopener noreferrer">Verify on ${esc(p.testSource)} ↗</a>` : ''}${p.reportImage ? `<a class="btn-outline" href="${esc(p.reportImage)}" target="_blank" rel="noopener noreferrer">View report scan ↗</a>` : ''}${p.reportUrl ? `<a class="btn-outline" href="${esc(p.reportUrl)}" target="_blank" rel="noopener noreferrer">Open report link ↗</a>` : ''}<button class="btn-outline" data-nav-path="verify/${esc(p.stoneId || p.id)}">Public record for this ID ↗</button></div>
<p class="cert-note">${p.testSource === 'ZIFF GEMS in-house test' ? 'This is ZIFF GEMS’s own test result, not an independent laboratory certificate. Ask us if you want the stone sent to GIA, IGI or another lab.' : 'Always compare the number on your paper report with the lab’s own online record. The stone, weight and details must match.'}</p></div>`;
  }
  if (p.tier === 'verified') {
    return `<div class="cert-panel verified"><div class="cert-head"><span class="cert-badge">✓ TESTED · REPORT ON REQUEST</span><b>${esc(p.stoneId || p.id)}</b></div>
<div class="cert-grid"><div><small>Tested by</small><strong>${esc(sourceText(p))}</strong></div><div><small>Test date</small><strong>${esc(niceDate(p.testDate))}</strong></div><div><small>Natural / synthetic</small><strong>${esc(p.nature || 'Not yet determined')}</strong></div></div>
<div class="cert-actions"><button class="btn-whatsapp" ${wa}>Request the test report on WhatsApp ↗</button></div><p class="cert-note">The full report is shared privately on enquiry, before any payment.</p></div>`;
  }
  return `<div class="cert-panel untested"><div class="cert-head"><span class="cert-badge">NOT YET TESTED</span><b>${esc(p.stoneId || p.id)}</b></div><p class="cert-note">This stone has no test result on file. Ask ZIFF GEMS to test it, or to send it to an independent lab, before you pay.</p><div class="cert-actions"><button class="btn-whatsapp" ${wa}>Ask for testing on WhatsApp ↗</button></div></div>`;
}

// ---- owner form: test & certificate fields ----
function testFormFields(p) {
  const sel = (name, list, cur) => `<select class="field" name="${name}">${list.map(o => `<option ${o === (cur || list[0]) ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  const tierOpts = [['untested', 'Not tested yet'], ['verified', 'Tested · report on request'], ['tested', 'Tested · report shown publicly']];
  return `<div class="full verified-panel"><b>Test & certificate</b><p>Only mark a stone Tested if a real test was done and you can show it. Report numbers must be real; buyers can check GIA numbers on gia.edu.</p></div>
<label>Stone ID (leave blank to use the system ID)<input class="field" name="stoneId" maxlength="30" value="${esc(p.stoneId || '')}" placeholder="e.g. ZG-2026-0142"></label>
<label>Listing tier<select class="field" name="tier">${tierOpts.map(([v, l]) => `<option value="${v}" ${(p.tier || 'untested') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
<label>Tested by${sel('testSource', ['None', 'GIA', 'IGI', 'SSEF', 'GRS', 'Gübelin', 'Other independent lab', 'ZIFF GEMS in-house test'], p.testSource)}</label>
<label>Natural / synthetic${sel('nature', ['Not yet determined', 'Natural', 'Natural, treated', 'Synthetic / lab-grown'], p.nature)}</label>
<label>Report number<input class="field" name="reportNumber" maxlength="30" value="${esc(p.reportNumber || '')}" placeholder="Lab report number"></label>
<label>Test date<input class="field" name="testDate" type="date" value="${esc(p.testDate || '')}"></label>
<label>Tester name (optional)<input class="field" name="testedBy" maxlength="80" value="${esc(p.testedBy || '')}" placeholder="Who ran the test"></label>
<label>Report link (https, optional)<input class="field" name="reportUrl" maxlength="400" value="${esc(p.reportUrl || '')}" placeholder="Lab's online report page"></label>
<label>Shape<input class="field" name="shape" maxlength="40" value="${esc(p.shape || '')}" placeholder="Oval, round, cushion…"></label>
<label>Dimensions<input class="field" name="dimensions" maxlength="40" value="${esc(p.dimensions || '')}" placeholder="e.g. 8.2 × 6.1 × 4.0 mm"></label>
<label>Video link (https, optional)<input class="field" name="videoUrl" maxlength="400" value="${esc(p.videoUrl || '')}" placeholder="YouTube / Instagram link of this stone"></label>
<label class="full">Report scan — upload JPG, PNG or WebP<input id="reportFile" class="field" type="file" accept="image/jpeg,image/png,image/webp"><small>Becomes public for “Tested · report shown”. For “report on request” it is kept private.</small></label><input type="hidden" name="reportImage" value="${esc(p.reportImage || '')}">`;
}

// ---- home page extras ----
function homeExtras() {
  const tested = st.products.filter(p => !p.isReference && p.tier === 'tested').slice(0, 4);
  return `<section class="section"><div class="section-head"><div>${eyebrow('HOW WE EARN YOUR TRUST')}<h2>Test first. Pay after.</h2></div><p>You should never have to take a seller’s word for what a stone is. Here is what you can check before you spend anything.</p></div>
<div class="trust-steps"><div><span>01</span><h3>We test the stone</h3><p>Species, natural or synthetic, and treatments, recorded against a unique stone ID.</p></div><div><span>02</span><h3>You see the proof</h3><p>Real photos and video of that exact stone, plus the test result.</p></div><div><span>03</span><h3>Independent lab report</h3><p>For important stones, a GIA, IGI or similar report that you can check on the lab’s own website.</p></div><div><span>04</span><h3>You verify it yourself</h3><p>Enter the stone ID or report number on our Verify page. No need to trust us blindly.</p></div></div>
<div class="trust-cta"><button class="btn-primary" data-nav="verify">Verify a stone or report ↗</button><button class="btn-outline" data-nav="custom">Custom-cut service ↗</button></div></section>
${tested.length ? `<section class="section-alt"><div class="section"><div class="section-head"><div>${eyebrow('TESTED STONES')}<h2>Stones with their proof on show.</h2></div><button class="text-link" data-scope-go="Tested Stones">SEE ALL TESTED STONES ↗</button></div>${featuredCards(tested)}</div></section>` : ''}
<section class="section"><div class="v2-dual"><div><span>CUSTOM CUT</span><h3>Need a specific size?</h3><p>Tell us the size and shape. We test the stone first, you approve, then we cut it and deliver it with its report.</p><button class="text-link" data-nav="custom">HOW IT WORKS ↗</button></div><div><span>YOUR PROTECTION</span><h3>A clear ${ZIFF_POLICY.inspectionDays}-day inspection window.</h3><p>Read our returns, shipping and authenticity terms in plain language before you buy.</p><button class="text-link" data-nav="policies">READ THE POLICIES ↗</button></div></div></section>`;
}

// ---- Verify page ----
function pageVerify() {
  const param = decodeURIComponent((location.hash.split('/')[2] || '')).trim();
  let result = '';
  if (param) {
    const p = stoneOf(param);
    result = p
      ? `<div class="verify-result ok"><b>Public record found</b><p>Stone ID <strong>${esc(p.stoneId || p.id)}</strong> is listed by ZIFF GEMS.</p>${certPanel(p)}<button class="btn-outline" data-open="${esc(p.id)}">Open the stone page ↗</button></div>`
      : `<div class="verify-result bad"><b>No public record for “${esc(param)}”</b><p>Either the ID was typed differently, the stone is not listed on the site, or it is not one of ours. Message us with the ID and we will check.</p><button class="btn-whatsapp" data-wa-text="${esc('Hello ZIFF GEMS, I could not find stone ID ' + param + ' on your Verify page. Please check it.')}">Ask on WhatsApp ↗</button></div>`;
  }
  return `${heading('VERIFY', 'Check a stone or a report', 'Two quick checks anyone can do, in under a minute.')}<div class="page-shell"><div class="verify-grid">
<div class="v2-form-panel">${eyebrow('CHECK A ZIFF GEMS STONE ID')}<h2>Is this stone really ours?</h2><form id="verifyForm" class="v2-form-grid"><label class="full">Stone ID<input class="field" name="sid" required maxlength="30" value="${esc(param)}" placeholder="e.g. ZG-2026-0142"></label><div class="full"><button class="btn-primary" type="submit">Check ID ↗</button></div></form>${result}</div>
<div class="v2-form-panel">${eyebrow('CHECK A LAB REPORT')}<h2>Check it with the lab itself.</h2><form id="labForm" class="v2-form-grid"><label>Laboratory<select class="field" name="lab">${Object.keys(LABS).map(l => `<option>${l}</option>`).join('')}</select></label><label>Report number<input class="field" name="num" maxlength="30" placeholder="Number on the report"></label><div class="full"><button class="btn-primary" type="submit">Open the lab’s official check ↗</button></div></form><p class="small muted">We open the laboratory’s own website. We never show results ourselves, so nobody has to believe us. For GIA the number is filled in for you; for other labs, enter it on their page.</p></div></div>

<section class="verify-guide"><h2>Compare your report with the lab’s record</h2><p class="muted" style="max-width:760px;line-height:1.9">Labs do not let other websites read their records, so the lab’s own page is the only true source. This tool makes the check easy and honest: open the lab’s page, type what you see on both, and we compare them for you.</p>
<form id="reportCheckForm" class="v2-form-panel"><div class="rc-top"><label>Laboratory<select class="field" name="lab">${Object.keys(LABS).map(l => `<option>${l}</option>`).join('')}<option>Other lab</option></select></label><label>Report number<input class="field" name="num" required maxlength="30" placeholder="From your paper report"></label><button type="button" class="btn-primary" id="rcOpenLab">1. Open the lab’s check ↗</button></div>
<div class="rc-cols"><div><h4>2. Printed on your report</h4><label>Report number (again)<input class="field" name="p_num" maxlength="30"></label><label>Carat weight<input class="field" name="p_ct" inputmode="decimal" placeholder="e.g. 2.15"></label><label>Shape / cut<input class="field" name="p_shape" maxlength="40" placeholder="e.g. Oval mixed cut"></label><label>Measurements<input class="field" name="p_mm" maxlength="40" placeholder="e.g. 8.2 x 6.1 x 4.0 mm"></label><label>Gem / colour / grade<input class="field" name="p_gem" maxlength="60" placeholder="e.g. Natural Sapphire, blue"></label></div>
<div><h4>3. Shown on the lab’s website</h4><label>Report number<input class="field" name="l_num" maxlength="30"></label><label>Carat weight<input class="field" name="l_ct" inputmode="decimal"></label><label>Shape / cut<input class="field" name="l_shape" maxlength="40"></label><label>Measurements<input class="field" name="l_mm" maxlength="40"></label><label>Gem / colour / grade<input class="field" name="l_gem" maxlength="60"></label></div></div>
<label class="v2-checkline"><input type="checkbox" name="norecord"> The lab’s page says it found no record for this number</label>
<div class="full"><button class="btn-primary" type="submit">4. Compare ↗</button></div><div id="rcResult" aria-live="polite"></div></form>
<form id="reviewForm" class="v2-form-panel" style="margin-top:22px">${eyebrow('WANT US TO CHECK IT FOR YOU?')}<h2>Send us the report details.</h2><div class="v2-form-grid"><label>Your name<input class="field" name="name" required minlength="2" maxlength="90"></label><label>Email<input class="field" name="email" type="email" required maxlength="160"></label><label>Phone / WhatsApp<input class="field" name="phone" maxlength="40"></label><label>Laboratory<select class="field" name="lab">${Object.keys(LABS).map(l => `<option>${l}</option>`).join('')}<option>Other lab</option></select></label><label>Report number<input class="field" name="num" required maxlength="30"></label><label>Carat weight<input class="field" name="ct" maxlength="12"></label><label class="full">Anything else (where you bought it, price, doubts)<textarea class="field" name="notes" rows="3" maxlength="500"></textarea></label><div class="full form-actions"><button class="btn-primary" type="submit">Send for review ↗</button><button type="button" class="btn-whatsapp" data-wa-text="Hello ZIFF GEMS, I would like you to check a gemstone report. I will send a photo of the report and the stone here.">Send a photo on WhatsApp ↗</button></div></div><p class="small muted">We check the number on the lab’s website and reply with what we find. We do not store report photos on the site. Use WhatsApp for those.</p><div id="rvResult" aria-live="polite"></div></form></section>
<section class="verify-guide"><h2>How to check any certificate, from any seller</h2><div class="v2-dual"><div><span>MATCH THE DETAILS</span><h3>Number, weight, measurements.</h3><p>The lab’s online record must show the same report number, carat weight, dimensions, shape and gem name as the paper report and the stone.</p></div><div><span>WATCH FOR RED FLAGS</span><h3>Things that should worry you.</h3><p>A report with no online record, a number that opens a different stone, a blurry scan, a lab you cannot find online, or pressure to pay before you can check.</p></div></div>
<div class="verified-panel"><b>What our badges mean</b><p><strong>Tested · report shown:</strong> the full report is on the stone page. <strong>Tested · report on request:</strong> we tested it and share the report privately before payment. <strong>Not yet tested:</strong> no result on file. “In-house test” means ZIFF GEMS’s own result, not an independent lab certificate.</p></div></section></div>`;
}

// ---- Custom-cut page ----
function pageCustom() {
  const steps = [['Test', 'We test the rough or sample stone and send you photos, video and the result, tied to its stone ID.'], ['Quote', 'You get a written quote with your target size and shape, and an expected finished weight as a range, because cutting always removes material.'], ['Deposit', `We start cutting after ${ZIFF_POLICY.depositNote}. It is fully refundable until cutting starts.`], ['Progress', 'You receive photos or short videos at each stage, always showing the same stone ID.'], ['Certificate', 'The finished stone goes to an independent lab where agreed. You see the report before paying the balance.'], ['Delivery', `Insured delivery with invoice and authenticity card, and a ${ZIFF_POLICY.inspectionDays}-day inspection window.`]];
  return `${heading('CUSTOM CUT', 'Your size. Tested first.', 'Tell us what you want. You see the proof before we cut, and the certificate before you pay the rest.')}<div class="page-shell">
<div class="trust-steps six">${steps.map(([t, d], i) => `<div><span>0${i + 1}</span><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
<div class="verify-grid"><div class="v2-form-panel">${eyebrow('START A CUSTOM REQUEST')}<h2>Tell us the stone you want.</h2><form id="customForm" class="v2-form-grid"><label>Gemstone<input class="field" name="gem" required maxlength="60" placeholder="e.g. Blue sapphire"></label><label>Target size / weight<input class="field" name="size" maxlength="60" placeholder="e.g. 10 × 8 mm, about 4 ct"></label><label>Shape<select class="field" name="shape"><option>Oval</option><option>Round</option><option>Cushion</option><option>Emerald cut</option><option>Pear</option><option>Cabochon</option><option>Other</option></select></label><label>Budget<input class="field" name="budget" maxlength="60" placeholder="Optional"></label><label class="full">Anything else<textarea class="field" name="notes" rows="3" maxlength="400" placeholder="Colour, origin, treatment preference, deadline…"></textarea></label><div class="full"><button class="btn-whatsapp" type="submit">Send request on WhatsApp ↗</button></div></form></div>
<div><div class="verified-panel"><b>Fair for both sides</b><p>Before cutting, we write down the species, treatment status, target size and a tolerance of ${ZIFF_POLICY.tolerance}. If the finished stone matches, the deal stands. If it does not match what we agreed, you get a full refund. If you cancel before cutting starts, your deposit is returned (less the test fee, if one was agreed).</p></div><div class="verified-panel"><b>What we will not promise</b><p>An exact finished weight or an exact shade. We promise the species, the treatment status and a weight range, and we put them in writing.</p></div><div class="verified-panel"><b>“Test report” and “certificate”</b><p>Our first test is a preliminary test report. A certificate comes from an independent laboratory on the finished stone.</p></div></div></div></div>`;
}

// ---- Policies ----
function pagePolicies() {
  const d = ZIFF_POLICY.inspectionDays;
  const sections = [
    ['Authenticity promise', `Every stone is described as it is: natural, treated or synthetic. Treatments are disclosed. If a stone you receive is not what we described, you may return it for a full refund.`],
    ['Returns & refunds', `You have ${d} days from delivery to inspect your stone. To return it, send it back unchanged and with its report and original packaging; we refund the purchase price once we have checked it. Custom-cut stones that match the agreed specification cannot be returned, because they were made for you. Return shipping is arranged with us in advance.`],
    ['Shipping & insurance', `${ZIFF_POLICY.shipping} Customs duties or import taxes for orders outside India are the buyer’s responsibility unless agreed otherwise in writing.`],
    ['Payments', `${ZIFF_POLICY.payment} Please never pay anyone claiming to be ZIFF GEMS without checking with us on our WhatsApp number first.`],
    ['Certificates & testing', 'Independent lab reports (GIA, IGI and similar) are issued by those labs, not by ZIFF GEMS. In-house test results are ZIFF GEMS’s own findings and are labelled as such. Report numbers can be checked on the Verify page.'],
    ['Privacy', 'We use your name, phone number and email only to answer your enquiry and complete your order. Saved and compared stones stay in your own browser. We do not sell your details.'],
    ['Terms', 'Prices and availability can change until a quote is confirmed in writing. Photos and videos show the exact stone listed; catalogue reference photos are labelled and do not show stock. Questions about these terms: message us on WhatsApp.']
  ];
  return `${heading('POLICIES', 'Clear terms, in plain words', 'Read these before you buy.')}<div class="page-shell"><div class="policy-list">${sections.map(([t, b], i) => `<section id="policy-${i}"><h2>${esc(t)}</h2><p>${esc(b)}</p></section>`).join('')}</div></div>`;
}

// ---- FAQ ----
function pageFaq() {
  const d = ZIFF_POLICY.inspectionDays;
  const qa = [
    ['How do I know a stone is real?', 'Look at the badge on the stone page. “Tested” stones show who tested them, when, and the report number. You can check any GIA, IGI or similar number on the lab’s own website through our Verify page.'],
    ['What is the difference between a test report and a certificate?', 'A test report from us records what we found. A certificate comes from an independent laboratory, which is more widely accepted, particularly for valuable stones.'],
    ['Why are some stones shown without a price?', 'Two stones of the same type can differ hugely in colour, clarity, size and treatment. We quote the exact stone after you ask, in writing.'],
    ['Can you cut a stone to my size?', 'Yes. See the Custom Cut page. We test first, quote in writing, and only start cutting after the agreed deposit.'],
    ['What happens if I cancel after cutting has started?', 'A stone cut to your specification is custom work, so the deposit is kept. If the finished stone does not match what was agreed, you get a full refund.'],
    ['Can I return a stone?', `Yes, within ${d} days of delivery, if it is unchanged and comes back with its report. Custom-cut stones that match the agreement are the exception.`],
    ['Are your photos of the real stone?', 'Stones listed with a stone ID show our own photographs of that exact stone. Catalogue entries marked as reference photos are illustrative and are labelled that way.'],
    ['Is the stone treated?', 'Many natural stones are heated or otherwise treated. We state the treatment on each listing. If it is not stated, ask us before buying.'],
    ['How is it shipped?', ZIFF_POLICY.shipping],
    ['How do I pay safely?', ZIFF_POLICY.payment]
  ];
  return `${heading('FAQ', 'Questions buyers ask us', 'Short, honest answers.')}<div class="page-shell"><div class="faq-list">${qa.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div><div class="trust-cta"><button class="btn-whatsapp" data-whatsapp-general>Ask us something else ↗</button></div></div>`;
}

// ---- hooks used by app.js ----
window.ZIFF = {
  after() {
    const s = st.settings || {}, fc = document.getElementById('footerContact');
    if (fc) fc.innerHTML = `<p><b>${esc(s.phone || '+91 7006356991')}</b></p>${s.email ? `<p><a href="mailto:${esc(s.email)}">${esc(s.email)}</a></p>` : ''}${s.address ? `<p>${esc(s.address)}</p>` : ''}${s.instagram ? `<p><a href="${safeUrl(s.instagram)}" target="_blank" rel="noopener noreferrer">Instagram ↗</a></p>` : ''}`;
    document.title = ({ verify: 'Verify a stone or report', custom: 'Custom-cut service', policies: 'Policies', faq: 'FAQ' }[st.page] ? ({ verify: 'Verify a stone or report', custom: 'Custom-cut service', policies: 'Policies', faq: 'FAQ' }[st.page] + ' · ZIFF GEMS') : 'ZIFF GEMS — Tested Gemstones, Lab-Report Verification & Custom Cutting');
  }
};

document.addEventListener('click', e => {
  const wa = e.target.closest('[data-wa-text]');
  if (wa) { window.open(waLink(wa.dataset.waText), '_blank', 'noopener'); return; }
  const np = e.target.closest('[data-nav-path]');
  if (np) { location.hash = '#/' + np.dataset.navPath; return; }
  const sg = e.target.closest('[data-scope-go]');
  if (sg) { st.scope = sg.dataset.scopeGo; location.hash = '#/collection'; route(); }
});
document.addEventListener('submit', e => {
  const f = e.target;
  if (f.id === 'verifyForm') { e.preventDefault(); const v = String(new FormData(f).get('sid') || '').trim(); if (v) location.hash = '#/verify/' + encodeURIComponent(v); }
  else if (f.id === 'labForm') { e.preventDefault(); const d = new FormData(f); const u = labUrl(d.get('lab'), String(d.get('num') || '').trim()); if (u) window.open(u, '_blank', 'noopener'); }
  else if (f.id === 'customForm') {
    e.preventDefault(); const d = Object.fromEntries(new FormData(f).entries());
    window.open(waLink(`Hello ZIFF GEMS, I would like a custom-cut stone.\nGemstone: ${d.gem}\nTarget size/weight: ${d.size || 'open'}\nShape: ${d.shape}\nBudget: ${d.budget || 'open'}\nNotes: ${d.notes || '-'}\nPlease test the stone first and send me the details and a written quote.`), '_blank', 'noopener');
  }
});

// ---- on-page report comparison ----
const normTxt = v => String(v || '').toLowerCase().replace(/[^a-z0-9.]+/g, '');
function compareReport(d) {
  const rows = [];
  const add = (label, a, b, kind) => {
    if (!String(a || '').trim() && !String(b || '').trim()) return;
    if (!String(a || '').trim() || !String(b || '').trim()) { rows.push([label, a, b, 'skip']); return; }
    let ok;
    if (kind === 'ct') ok = Math.abs(parseFloat(a) - parseFloat(b)) < 0.005;
    else if (kind === 'mm') { const na = String(a).match(/\d+(?:\.\d+)?/g) || [], nb = String(b).match(/\d+(?:\.\d+)?/g) || []; ok = na.length > 0 && na.length === nb.length && na.every((x, i) => Math.abs(parseFloat(x) - parseFloat(nb[i])) < 0.005); }
    else ok = normTxt(a) === normTxt(b) || (normTxt(a).length > 3 && (normTxt(a).includes(normTxt(b)) || normTxt(b).includes(normTxt(a))));
    rows.push([label, a, b, ok ? 'ok' : 'bad']);
  };
  add('Report number', d.p_num || d.num, d.l_num, 'txt');
  add('Carat weight', d.p_ct, d.l_ct, 'ct');
  add('Shape / cut', d.p_shape, d.l_shape, 'txt');
  add('Measurements', d.p_mm, d.l_mm, 'mm');
  add('Gem / colour / grade', d.p_gem, d.l_gem, 'txt');
  return rows;
}
function renderReportResult(d) {
  const waMsg = `Hello ZIFF GEMS, please help me check a ${d.lab} report, number ${d.num}. The comparison on your website showed a problem.`;
  if (d.norecord) return `<div class="verify-result bad"><b>Warning: the lab found no record</b><p>Check you typed the number exactly as printed. If it is right and the lab still has no record, do not pay for this stone until the seller explains. A real report always has a record on the lab’s own site.</p><button class="btn-whatsapp" data-wa-text="${esc(waMsg)}">Ask ZIFF GEMS to check ↗</button></div>`;
  const rows = compareReport(d), compared = rows.filter(r => r[3] !== 'skip'), bad = compared.filter(r => r[3] === 'bad');
  const table = `<table class="comparison rc-table"><thead><tr><th>Item</th><th>Your report</th><th>Lab website</th><th></th></tr></thead><tbody>${rows.map(([l, a, b, k]) => `<tr><td>${esc(l)}</td><td>${esc(a || '—')}</td><td>${esc(b || '—')}</td><td>${k === 'ok' ? '✓ matches' : k === 'bad' ? '✗ DIFFERENT' : 'not compared'}</td></tr>`).join('')}</tbody></table>`;
  if (!compared.length) return '<div class="verify-result bad"><b>Nothing to compare yet</b><p>Fill in at least the report number and carat weight in both columns.</p></div>';
  if (bad.length) return `<div class="verify-result bad"><b>${bad.length} detail${bad.length > 1 ? 's' : ''} do not match</b>${table}<p>Do not buy yet. A mismatch can be a typing slip, so re-check each number, but it is also how altered or borrowed reports look.</p><button class="btn-whatsapp" data-wa-text="${esc(waMsg)}">Ask ZIFF GEMS to check ↗</button></div>`;
  return `<div class="verify-result ok"><b>The details you typed agree</b>${table}<p>This confirms that your paper report and the lab’s record say the same thing. You still need to be sure the stone in your hand is the one described: have its weight and measurements checked by a jeweller or gem lab.</p></div>`;
}
document.addEventListener('click', e => {
  if (e.target.id !== 'rcOpenLab') return;
  const f = document.getElementById('reportCheckForm'), d = new FormData(f);
  const u = labUrl(d.get('lab'), String(d.get('num') || '').trim());
  if (u) window.open(u, '_blank', 'noopener'); else toast('Open that lab’s own website and search for your report number', true);
});
document.addEventListener('submit', async e => {
  const f = e.target;
  if (f.id === 'reportCheckForm') { e.preventDefault(); const d = Object.fromEntries(new FormData(f).entries()); d.norecord = !!f.elements.norecord.checked; document.getElementById('rcResult').innerHTML = renderReportResult(d); }
  else if (f.id === 'reviewForm') {
    e.preventDefault(); const d = Object.fromEntries(new FormData(f).entries()), btn = f.querySelector('[type=submit]'), out = document.getElementById('rvResult');
    btn.disabled = true;
    try {
      const message = `REPORT CHECK REQUEST\nLab: ${d.lab}\nReport number: ${d.num}\nCarat: ${d.ct || '-'}\nNotes: ${d.notes || '-'}`.slice(0, 1000);
      const r = await api('/api/enquiries', { method: 'POST', body: JSON.stringify({ name: d.name, email: d.email, phone: d.phone, message }) });
      f.reset(); out.innerHTML = `<div class="verify-result ok"><b>Received. Reference ${esc(r.id)}</b><p>We will check the number on the lab’s website and reply to you. This is not an order confirmation.</p></div>`;
    } catch (x) { out.innerHTML = `<div class="verify-result bad"><b>Could not send</b><p>${esc(x.message)}. You can send the details on WhatsApp instead.</p></div>`; }
    finally { btn.disabled = false; }
  }
});
