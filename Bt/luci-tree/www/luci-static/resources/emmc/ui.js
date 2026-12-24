'use strict';
'require baseclass';

function injectStyle() {
	if (document.getElementById('emmc-style'))
		return;
	document.head.appendChild(E('style', { 'id': 'emmc-style' }, [
		'.emmc-pad { padding:4px 24px 18px; }',
		'@media (max-width: 768px) { .emmc-pad { padding:4px 14px 14px; } }',
		'.emmc-banner { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; padding:14px 18px; border-radius:8px; background:var(--background-color-low, rgba(128,128,128,0.06)); border:1px solid var(--border-color-low, rgba(128,128,128,0.14)); border-left:4px solid var(--primary, #5e72e4); margin-bottom:14px; max-width:960px; }',
		'.emmc-banner[data-tone="ok"] { border-left-color:#2dce89; }',
		'.emmc-banner[data-tone="warn"] { border-left-color:#fb6340; }',
		'.emmc-banner[data-tone="crit"] { border-left-color:#f5365c; }',
		'.emmc-banner[data-tone="muted"] { border-left-color:#8898aa; }',
		'.emmc-banner-title { font-size:15px; font-weight:700; display:flex; align-items:center; gap:8px; }',
		'.emmc-banner-sub { font-size:13px; opacity:0.78; margin-top:4px; line-height:1.5; }',
		'.emmc-dot { width:9px; height:9px; border-radius:50%; display:inline-block; flex-shrink:0; background:#8898aa; }',
		'.emmc-dot[data-tone="ok"] { background:#2dce89; box-shadow:0 0 0 3px rgba(45,206,137,0.2); }',
		'.emmc-dot[data-tone="warn"] { background:#fb6340; box-shadow:0 0 0 3px rgba(251,99,64,0.2); }',
		'.emmc-dot[data-tone="crit"] { background:#f5365c; box-shadow:0 0 0 3px rgba(245,54,92,0.2); }',
		'.emmc-stats { display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:12px; max-width:960px; }',
		'.emmc-stat { padding:14px 16px; border-radius:8px; background:var(--background-color-low, rgba(128,128,128,0.05)); border:1px solid var(--border-color-low, rgba(128,128,128,0.14)); }',
		'.emmc-stat-label { font-size:12px; opacity:0.72; margin-bottom:6px; }',
		'.emmc-stat-val { font-size:20px; font-weight:700; line-height:1.2; font-variant-numeric:tabular-nums; }',
		'.emmc-stat-hint { font-size:12px; opacity:0.7; margin-top:6px; }',
		'.emmc-bar-wrap { margin-top:8px; }',
		'.emmc-bar-track { height:7px; border-radius:999px; background:var(--border-color-low, rgba(128,128,128,0.18)); overflow:hidden; }',
		'.emmc-bar-fill { height:100%; border-radius:999px; transition:width .35s ease; background:linear-gradient(90deg, #2dce89, #2dcecc); }',
		'.emmc-bar-fill[data-tone="warn"] { background:linear-gradient(90deg, #fb6340, #fbb140); }',
		'.emmc-bar-fill[data-tone="crit"] { background:linear-gradient(90deg, #f5365c, #f56036); }',
		'.emmc-pill { display:inline-block; padding:2px 8px; border-radius:999px; font-size:12px; font-weight:600; line-height:1.4; white-space:nowrap; }',
		'.emmc-pill[data-tone="ok"] { background:rgba(45,206,137,0.16); color:#1aae6f; }',
		'.emmc-pill[data-tone="warn"] { background:rgba(251,99,64,0.16); color:#d9532f; }',
		'.emmc-pill[data-tone="crit"] { background:rgba(245,54,92,0.16); color:#d9254a; }',
		'.emmc-pill[data-tone="muted"] { background:rgba(136,152,170,0.15); color:inherit; opacity:0.85; }',
		'.emmc-btn-sm { padding:4px 12px !important; font-size:12.5px !important; line-height:1.5 !important; min-width:auto !important; height:auto !important; }'
	].join('\n')));
}

function pill(text, tone) {
	return E('span', { 'class': 'emmc-pill', 'data-tone': tone || 'muted' }, text);
}

function formatDateCN(mmYYYY) {
	var m = String(mmYYYY || '').match(/^(\d{1,2})\/(\d{4})$/);
	if (m) return m[2] + ' 年 ' + m[1] + ' 月';
	return mmYYYY || '-';
}

function vendorCN(v) {
	if (!v) return '-';
	if (v.indexOf('Toshiba') >= 0) return '东芝 / 铠侠 (Toshiba / Kioxia)';
	if (v.indexOf('Samsung') >= 0) return '三星 (Samsung)';
	if (v.indexOf('SK Hynix') >= 0) return '海力士 (SK Hynix)';
	if (v.indexOf('Micron') >= 0) return '美光 (Micron)';
	if (v.indexOf('SanDisk') >= 0) return '闪迪 / 西部数据';
	if (v.indexOf('Kingston') >= 0) return '金士顿 (Kingston)';
	return v;
}

return baseclass.extend({
	injectStyle: injectStyle,
	pill: pill,
	formatDateCN: formatDateCN,
	vendorCN: vendorCN
});
