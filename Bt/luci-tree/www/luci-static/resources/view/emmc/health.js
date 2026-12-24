'use strict';
'require view';
'require rpc';
'require ui';
'require emmc.ui as EU';

var callStatus = rpc.declare({
	object: 'emmc-toolbox',
	method: 'status',
	expect: {}
});

function renderContent(emmc, onRefresh) {
	if (!emmc || !emmc.present) {
		return E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, '未检测到内置闪存'),
			E('p', {}, '当前设备未读取到 eMMC 硬件信息。')
		]);
	}

	var eol = emmc.pre_eol || {};
	var lifeA = emmc.life_a || {};
	var ov = emmc.overlay || {};
	var prot = emmc.protection || {};

	var wearMax = (lifeA.pct_max >= 0) ? lifeA.pct_max : 0;
	var wearLo = Math.max(0, wearMax - 10);
	var remLo = Math.max(0, 100 - wearMax);
	var remHi = Math.min(100, 100 - wearLo);
	var wearTone = wearMax <= 40 ? 'ok' : (wearMax <= 70 ? 'warn' : 'crit');

	var bannerTone = eol.level === 'ok' ? 'ok' : (eol.level === 'warn' ? 'warn' : (eol.level === 'crit' ? 'crit' : 'muted'));
	var bannerTitle = eol.level === 'ok' ? '闪存状态健康' : (eol.level === 'warn' ? '闪存已出现老化预警' : (eol.level === 'crit' ? '闪存寿命即将耗尽，请尽快备份' : '闪存状态未知'));
	var bannerSub = (lifeA.pct_max >= 0)
		? ('当前预计剩余寿命约 ' + remLo + '%–' + remHi + '%。系统日志仅在内存中运行，不频繁写入闪存，正常家用可放心长期使用。')
		: '备用块状态正常，颗粒未上报细粒度磨损百分比。';

	var availGB = ((ov.avail_mb || 0) / 1024).toFixed(2);
	var totalGB = ((ov.total_mb || 0) / 1024).toFixed(2);
	var ovPct = parseInt(String(ov.use_pct || '0').replace('%', ''), 10) || 0;
	var ovTone = ovPct <= 70 ? 'ok' : (ovPct <= 88 ? 'warn' : 'crit');

	var secOverview = E('div', { 'class': 'cbi-section' }, [
		E('h3', {}, '健康概览'),
		E('div', { 'class': 'emmc-pad' }, [
			E('div', { 'class': 'emmc-banner', 'data-tone': bannerTone }, [
				E('div', {}, [
					E('div', { 'class': 'emmc-banner-title' }, [
						E('span', { 'class': 'emmc-dot', 'data-tone': bannerTone }),
						E('span', {}, bannerTitle)
					]),
					E('div', { 'class': 'emmc-banner-sub' }, bannerSub)
				]),
				E('button', {
					'class': 'btn cbi-button cbi-button-action emmc-btn-sm',
					'click': onRefresh
				}, '刷新数据')
			]),
			E('div', { 'class': 'emmc-stats' }, [
				E('div', { 'class': 'emmc-stat' }, [
					E('div', { 'class': 'emmc-stat-label' }, '闪存已磨损'),
					E('div', { 'class': 'emmc-stat-val' }, lifeA.pct_max >= 0 ? (wearLo + '%–' + wearMax + '%') : '正常'),
					E('div', { 'class': 'emmc-bar-wrap' }, [
						E('div', { 'class': 'emmc-bar-track' }, [
							E('div', { 'class': 'emmc-bar-fill', 'data-tone': wearTone, 'style': 'width:' + Math.max(6, wearMax) + '%;' })
						])
					]),
					E('div', { 'class': 'emmc-stat-hint' }, lifeA.pct_max >= 0 ? ('剩余约 ' + remLo + '%–' + remHi + '%') : '颗粒健康')
				]),
				E('div', { 'class': 'emmc-stat' }, [
					E('div', { 'class': 'emmc-stat-label' }, '系统可用空间'),
					E('div', { 'class': 'emmc-stat-val' }, availGB + ' GB'),
					E('div', { 'class': 'emmc-bar-wrap' }, [
						E('div', { 'class': 'emmc-bar-track' }, [
							E('div', { 'class': 'emmc-bar-fill', 'data-tone': ovTone, 'style': 'width:' + Math.max(4, ovPct) + '%;' })
						])
					]),
					E('div', { 'class': 'emmc-stat-hint' }, '已用 ' + (ov.used_mb || 0) + ' MB / 共 ' + totalGB + ' GB (' + (ov.use_pct || '0%') + ')')
				]),
				E('div', { 'class': 'emmc-stat' }, [
					E('div', { 'class': 'emmc-stat-label' }, '闪存防磨损保护'),
					E('div', { 'class': 'emmc-stat-val' }, prot.logd_ram_only ? '已开启' : '未开启'),
					E('div', { 'class': 'emmc-stat-hint' }, prot.logd_ram_only ? '系统日志仅写入内存，减少闪存擦写' : '建议保持 logd 运行在内存模式')
				])
			])
		])
	]);

	var rows = [
		['颗粒厂商', EU.vendorCN(emmc.vendor)],
		['颗粒型号', emmc.name || '-'],
		['闪存总容量', emmc.total_gib || '-'],
		['出厂生产日期', EU.formatDateCN(emmc.date)],
		['备用块状态', eol.level === 'ok' ? EU.pill('正常（未触发磨损预警）', 'ok') : EU.pill(eol.label || '未知', bannerTone)],
		['异常重启日志 (pstore)', prot.pstore_enabled ? EU.pill('已开启（断电/重启后可查日志）', 'ok') : EU.pill('未开启', 'muted')]
	];

	var secDetail = E('div', { 'class': 'cbi-section' }, [
		E('h3', {}, '闪存硬件信息'),
		E('table', { 'class': 'table' }, rows.map(function(r) {
			return E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td', 'style': 'width:34%;font-weight:600;' }, r[0]),
				E('td', { 'class': 'td' }, r[1])
			]);
		}))
	]);

	return E('div', {}, [ secOverview, secDetail ]);
}

return view.extend({
	load: function() {
		EU.injectStyle();
		return callStatus();
	},

	render: function(data) {
		var container = E('div', {});
		var doRefresh = ui.createHandlerFn(this, function() {
			return callStatus().then(function(fresh) {
				container.innerHTML = '';
				container.appendChild(renderContent(fresh && fresh.emmc, doRefresh));
			});
		});

		container.appendChild(renderContent(data && data.emmc, doRefresh));

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, 'eMMC 闪存健康度'),
			E('div', { 'class': 'cbi-map-descr' }, '直接读取路由器内置闪存的健康状态、磨损程度与可用空间（零写入开销）。'),
			container
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
