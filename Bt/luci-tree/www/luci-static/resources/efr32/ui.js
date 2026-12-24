'use strict';
'require baseclass';

function injectStyle() {
	if (document.getElementById('efr32-argon-style'))
		return;
	document.head.appendChild(E('style', { 'id': 'efr32-argon-style' }, [
		'.efr32-pad { padding:4px 24px 18px; }',
		'@media (max-width: 768px) { .efr32-pad { padding:4px 14px 14px; } }',
		'.efr32-sec-head { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; padding:14px 24px 8px; }',
		'.efr32-sec-head h3 { margin:0 !important; padding:0 !important; }',
		'.efr32-sec-sub { font-size:12.5px; opacity:0.72; margin-top:3px; }',
		'.efr32-banner { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; padding:14px 18px; border-radius:8px; background:var(--background-color-low, rgba(128,128,128,0.06)); border:1px solid var(--border-color-low, rgba(128,128,128,0.14)); border-left:4px solid var(--primary, #5e72e4); margin-bottom:14px; max-width:960px; }',
		'.efr32-banner[data-tone="ok"] { border-left-color:#2dce89; }',
		'.efr32-banner[data-tone="warn"] { border-left-color:#fb6340; }',
		'.efr32-banner[data-tone="crit"] { border-left-color:#f5365c; }',
		'.efr32-banner[data-tone="muted"] { border-left-color:#8898aa; }',
		'.efr32-banner-title { font-size:15px; font-weight:700; display:flex; align-items:center; gap:8px; }',
		'.efr32-banner-sub { font-size:13px; opacity:0.78; margin-top:4px; line-height:1.5; }',
		'.efr32-dot { width:9px; height:9px; border-radius:50%; display:inline-block; flex-shrink:0; background:#8898aa; }',
		'.efr32-dot[data-tone="ok"] { background:#2dce89; box-shadow:0 0 0 3px rgba(45,206,137,0.2); }',
		'.efr32-dot[data-tone="warn"] { background:#fb6340; box-shadow:0 0 0 3px rgba(251,99,64,0.2); }',
		'.efr32-dot[data-tone="crit"] { background:#f5365c; box-shadow:0 0 0 3px rgba(245,54,92,0.2); }',
		'.efr32-dot[data-tone="info"] { background:#11cdef; box-shadow:0 0 0 3px rgba(17,205,239,0.2); }',
		'.efr32-stats { display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:12px; max-width:960px; }',
		'.efr32-stat { padding:14px 16px; border-radius:8px; background:var(--background-color-low, rgba(128,128,128,0.05)); border:1px solid var(--border-color-low, rgba(128,128,128,0.14)); }',
		'.efr32-stat-label { font-size:12px; opacity:0.72; margin-bottom:6px; }',
		'.efr32-stat-val { font-size:20px; font-weight:700; line-height:1.2; font-variant-numeric:tabular-nums; }',
		'.efr32-stat-hint { font-size:12px; opacity:0.7; margin-top:6px; }',
		'.efr32-bar-wrap { margin-top:8px; }',
		'.efr32-bar-track { height:7px; border-radius:999px; background:var(--border-color-low, rgba(128,128,128,0.18)); overflow:hidden; }',
		'.efr32-bar-fill { height:100%; border-radius:999px; transition:width .35s ease; background:linear-gradient(90deg, #2dce89, #2dcecc); }',
		'.efr32-bar-fill[data-tone="warn"] { background:linear-gradient(90deg, #fb6340, #fbb140); }',
		'.efr32-bar-fill[data-tone="crit"] { background:linear-gradient(90deg, #f5365c, #f56036); }',
		'.efr32-pill { display:inline-block; padding:2px 8px; border-radius:999px; font-size:12px; font-weight:600; line-height:1.4; white-space:nowrap; }',
		'.efr32-pill[data-tone="ok"] { background:rgba(45,206,137,0.16); color:#1aae6f; }',
		'.efr32-pill[data-tone="info"] { background:rgba(94,114,228,0.16); color:#5e72e4; }',
		'.efr32-pill[data-tone="warn"] { background:rgba(251,99,64,0.16); color:#d9532f; }',
		'.efr32-pill[data-tone="crit"] { background:rgba(245,54,92,0.16); color:#d9254a; }',
		'.efr32-pill[data-tone="muted"] { background:rgba(136,152,170,0.15); color:inherit; opacity:0.85; }',
		'.efr32-choices { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px; max-width:680px; width:100%; margin:2px 0 4px; }',
		'@media (max-width: 720px) { .efr32-choices { grid-template-columns:1fr; } }',
		'.efr32-choice { cursor:pointer; padding:10px 12px; border-radius:8px; border:1.5px solid var(--border-color-low, rgba(128,128,128,0.24)); background:var(--background-color-low, rgba(128,128,128,0.03)); transition:border-color .16s, background .16s; user-select:none; text-align:left; }',
		'.efr32-choice:hover { border-color:var(--primary, #5e72e4); }',
		'.efr32-choice.is-active { border-color:var(--primary, #5e72e4); background:rgba(94,114,228,0.08); box-shadow:0 0 0 1px rgba(94,114,228,0.25); }',
		'.efr32-choice-head { display:flex; align-items:center; justify-content:space-between; gap:6px; font-size:13.5px; font-weight:700; margin-bottom:4px; }',
		'.efr32-choice-desc { font-size:12px; opacity:0.75; line-height:1.45; }',
		'.efr32-btn-sm { padding:4px 12px !important; font-size:12.5px !important; line-height:1.5 !important; min-width:auto !important; height:auto !important; }',
		'.efr32-actions { padding:12px 24px 18px; display:flex; justify-content:flex-start; gap:10px; }',
		'.efr32-tips { margin:0; padding-left:20px; line-height:1.85; font-size:13px; opacity:0.85; }',
		'.efr32-modal-kv { width:100%; border-collapse:collapse; margin-bottom:16px; font-size:13px; }',
		'.efr32-modal-kv tr { border-bottom:1px solid var(--border-color-low, rgba(128,128,128,0.14)); }',
		'.efr32-modal-kv td { padding:8px 6px; text-align:left !important; vertical-align:middle; }',
		'.efr32-modal-kv td:first-child { width:112px; opacity:0.72; font-weight:600; white-space:nowrap; }',
		'.efr32-modal-field { margin-bottom:14px; text-align:left; }',
		'.efr32-modal-label { display:block; font-size:13px; font-weight:600; margin-bottom:6px; text-align:left; }',
		'.efr32-modal-input { width:100% !important; max-width:100% !important; box-sizing:border-box; }',
		'.efr32-modal-hint { font-size:12px; opacity:0.7; margin-top:4px; line-height:1.45; }'
	].join('\n')));
}

function pill(text, tone) {
	return E('span', { 'class': 'efr32-pill', 'data-tone': tone || 'muted' }, text);
}

function signalInfo(rssi) {
	if (rssi == null || rssi === 0)
		return { text: '未知', tone: 'muted' };
	if (rssi >= -60)
		return { text: '极佳 (' + rssi + ' dBm)', tone: 'ok' };
	if (rssi >= -72)
		return { text: '良好 (' + rssi + ' dBm)', tone: 'info' };
	if (rssi >= -80)
		return { text: '较弱 (' + rssi + ' dBm)', tone: 'warn' };
	return { text: '很弱 (' + rssi + ' dBm)', tone: 'crit' };
}

function formatRate(raw) {
	if (!raw) return '-';
	var m = String(raw).match(/([\d.]+)\s*MBit\/s/i);
	if (!m) return raw;
	var mbps = parseFloat(m[1]);
	var speed = mbps >= 1000 ? (mbps / 1000).toFixed(2) + ' Gbps' : Math.round(mbps) + ' Mbps';
	var gen = '';
	if (/EHT-MCS/i.test(raw)) gen = 'Wi-Fi 7';
	else if (/HE-MCS/i.test(raw)) gen = 'Wi-Fi 6';
	else if (/VHT-MCS/i.test(raw)) gen = 'Wi-Fi 5';
	var bw = String(raw).match(/(\d+MHz)/i);
	var extra = [];
	if (gen) extra.push(gen);
	if (bw) extra.push(bw[1]);
	return extra.length ? (speed + ' (' + extra.join(' · ') + ')') : speed;
}

function formatDateCN(mmYYYY) {
	var m = String(mmYYYY || '').match(/^(\d{1,2})\/(\d{4})$/);
	if (m) return m[2] + ' 年 ' + m[1] + ' 月';
	return mmYYYY || '-';
}

function sameLabel(a, b) {
	return String(a || '').replace(/\s+/g, '').toLowerCase() === String(b || '').replace(/\s+/g, '').toLowerCase();
}

return baseclass.extend({
	injectStyle: injectStyle,
	pill: pill,
	signalInfo: signalInfo,
	formatRate: formatRate,
	formatDateCN: formatDateCN,
	sameLabel: sameLabel
});
