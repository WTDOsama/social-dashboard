import PDFDocument from 'pdfkit';

const INK = '#17211c'; const MUTED = '#5d6a63'; const LINE = '#d9dfdb'; const ACCENT = '#0b6b4b';
const NAMES = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', x: 'X', bluesky: 'Bluesky' };
const num = (n) => (n === null || n === undefined ? 'n/a' : Math.round(n).toLocaleString('en'));
const pct = (n) => (n === null || n === undefined ? 'n/a' : `${n.toFixed(n > 0 && n < 0.1 ? 3 : 1)}%`);
// The built-in PDF fonts only cover Latin text, so other scripts fall back to a description.
const latin = (s) => s.replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, '').replace(/\s+/g, ' ').trim();
const readable = (s) => /^[\u0020-\u00ff\u2013\u2014\u2018-\u201d\u2022\u2026]+$/.test(s);

export function writePdf(report, user, out) {
  const { totals, previous, platforms, series, topPosts } = report.data;
  const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: `${report.period} report` } });
  doc.pipe(out);
  const L = 48; const W = doc.page.width - 96;

  doc.fillColor(INK).font('Helvetica-Bold').fontSize(24).text(`${report.period[0].toUpperCase()}${report.period.slice(1)} report`);
  const owner = readable(user.name) ? `${user.name}  |  ` : '';
  doc.font('Helvetica').fontSize(10).fillColor(MUTED)
    .text(`${owner}${report.from} to ${report.to}  |  ${report.platform ? NAMES[report.platform] : 'All platforms'}`).moveDown(1.6);

  const cells = [
    ['Followers', num(totals.followers), totals.growth === null ? '' : `${totals.growth >= 0 ? '+' : ''}${num(totals.growth)} in period`],
    ['Total reach', num(totals.reach), delta(totals.reach, previous?.reach)],
    ['Impressions', num(totals.impressions), delta(totals.impressions, previous?.impressions)],
    ['Engagement', pct(totals.engagement), delta(totals.engagement, previous?.engagement)],
    ['Likes', num(totals.likes), delta(totals.likes, previous?.likes)],
    ['Comments', num(totals.comments), delta(totals.comments, previous?.comments)],
    ['Shares', num(totals.shares), delta(totals.shares, previous?.shares)],
    ['Posts', num(totals.posts), delta(totals.posts, previous?.posts)],
  ];
  const top = doc.y;
  cells.forEach(([label, value, note], i) => {
    const x = L + (i % 4) * (W / 4); const y = top + Math.floor(i / 4) * 66;
    doc.fillColor(MUTED).font('Helvetica').fontSize(9).text(label, x, y);
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(18).text(value, x, y + 13);
    doc.fillColor(MUTED).font('Helvetica').fontSize(8).text(note, x, y + 36);
  });
  doc.y = top + 144;

  if (series.length > 1) {
    heading(doc, L, `Likes, comments and shares per ${report.data.range.bucket}`);
    const y = doc.y; const h = 110; const step = W / series.length;
    const sum = (r) => r.likes + r.comments + r.shares;
    const max = Math.max(...series.map(sum), 1);
    series.forEach((r, i) => {
      const bar = (sum(r) / max) * h;
      if (bar) doc.rect(L + i * step + step * 0.15, y + h - bar, step * 0.7, bar).fill(ACCENT);
    });
    doc.moveTo(L, y + h).lineTo(L + W, y + h).lineWidth(0.5).stroke(LINE);
    doc.font('Helvetica').fillColor(MUTED).fontSize(8).text(series[0].date, L, y + h + 5);
    doc.text(series.at(-1).date, L, y + h + 5, { width: W, align: 'right' });
    doc.y = y + h + 32;
  }

  heading(doc, L, 'By platform');
  table(doc, L, W, ['Platform', 'Followers', 'Net change', 'Posts', 'Reach', 'Engagement'],
    platforms.map((p) => [NAMES[p.name], num(p.followers), num(p.growth), num(p.posts), num(p.reach), pct(p.engagement)]));

  if (topPosts.length) {
    doc.moveDown(1.5);
    heading(doc, L, 'Top posts by engagement');
    for (const p of topPosts) {
      const text = latin(p.caption);
      const label = readable(text) ? text : `${NAMES[p.platform]} ${p.type} post`;
      const y = doc.y;
      doc.fillColor(INK).font('Helvetica').fontSize(10).text(label.length > 84 ? `${label.slice(0, 83).trim()}\u2026` : label, L, y, { width: W - 70, height: 13, ...(p.permalink && { link: p.permalink }) });
      doc.font('Helvetica-Bold').text(pct(p.engagementRate), L, y, { width: W, align: 'right' });
      doc.fillColor(MUTED).font('Helvetica').fontSize(8)
        .text(`${NAMES[p.platform]}  |  ${new Date(p.publishedAt).toISOString().slice(0, 10)}  |  ${num(p.likes)} likes, ${num(p.comments)} comments, ${num(p.shares)} shares`, L, y + 14);
      doc.y = y + 31;
    }
  }
  doc.end();
}

function delta(now, before) {
  if (!before || now === null) return '';
  const d = (now / before - 1) * 100;
  return `${d >= 0 ? '+' : ''}${d.toFixed(0)}% vs previous`;
}
function heading(doc, x, text) {
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(12).text(text, x).moveDown(0.6);
}
function table(doc, x, w, head, rows) {
  const col = w / head.length;
  const line = (cells, bold) => {
    const y = doc.y;
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).fillColor(bold ? MUTED : INK);
    cells.forEach((c, i) => doc.text(c, x + i * col, y, { width: col, align: i ? 'right' : 'left' }));
    doc.moveTo(x, y + 15).lineTo(x + w, y + 15).lineWidth(0.5).stroke(LINE);
    doc.y = y + 21;
  };
  line(head, true);
  rows.forEach((r) => line(r));
}
