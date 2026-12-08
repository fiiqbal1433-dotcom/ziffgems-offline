'use strict';
// Shared by the Vercel API (api/index.js) and the local server (server/server.js).
// Test / certificate fields for owner-listed stones, with honesty rules enforced on the server.

const TIERS = ['tested', 'verified', 'untested'];
const SOURCES = ['None', 'GIA', 'IGI', 'SSEF', 'GRS', 'Gübelin', 'Other independent lab', 'ZIFF GEMS in-house test'];
const NATURES = ['Not yet determined', 'Natural', 'Natural, treated', 'Synthetic / lab-grown'];

const clean = (s, n) => String(s ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const httpsUrl = (s, n = 400) => {
  const v = clean(s, n);
  if (!v) return '';
  try { const u = new URL(v); return u.protocol === 'https:' ? u.toString() : ''; } catch { return ''; }
};
const isLab = s => !['None', 'ZIFF GEMS in-house test'].includes(s);

// reportImageOK: backend-specific check that a report scan was uploaded to this site's own storage.
function testFields(b, reportImageOK) {
  const tier = TIERS.includes(b.tier) ? b.tier : 'untested';
  const testSource = SOURCES.includes(b.testSource) ? b.testSource : 'None';
  const nature = NATURES.includes(b.nature) ? b.nature : 'Not yet determined';
  const reportNumber = clean(b.reportNumber, 30);
  const reportImage = clean(b.reportImage, 900);
  const reportUrl = httpsUrl(b.reportUrl);
  const testDate = /^\d{4}-\d{2}-\d{2}$/.test(String(b.testDate || '')) ? String(b.testDate) : '';
  const testedBy = clean(b.testedBy, 80);

  if (reportNumber && !/^[A-Za-z0-9][A-Za-z0-9\-\/ ]{2,29}$/.test(reportNumber)) throw new Error('Report number may contain only letters, digits, spaces, - and /');
  if (reportImage && !reportImageOK(reportImage)) throw new Error('Report scans must be uploaded to ZIFF GEMS itself (JPG, PNG or WebP)');

  if (tier !== 'untested') {
    if (testSource === 'None') throw new Error('Choose who tested the stone before marking it Tested or Verified');
    if (!testDate) throw new Error('Enter the test date for a Tested or Verified stone');
    if (isLab(testSource) && !reportNumber) throw new Error('A stone tested by an independent lab needs its report number');
  }
  if (tier === 'tested' && !reportNumber && !reportImage) throw new Error('A stone shown as Tested needs a report number or a report scan');
  return {
    tier, testSource, nature, reportNumber, reportImage, reportUrl, testDate, testedBy,
    stoneId: clean(b.stoneId, 30).toUpperCase().replace(/[^A-Z0-9\-]/g, ''),
    shape: clean(b.shape, 40),
    dimensions: clean(b.dimensions, 40),
    videoUrl: httpsUrl(b.videoUrl)
  };
}

// "Verified, report on request" stones must not publish the report itself.
function publicView(p) {
  if (p && p.tier === 'verified') { const { reportNumber, reportImage, reportUrl, ...rest } = p; return { ...rest, reportOnRequest: true }; }
  return p;
}

module.exports = { testFields, publicView, TIERS, SOURCES, NATURES };
