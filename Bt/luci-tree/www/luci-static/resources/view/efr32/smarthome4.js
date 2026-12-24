'use strict';
'require view';
'require rpc';
'require ui';
'require poll';

var callStatus = rpc.declare({ object: 'efr32-toolbox', method: 'smarthome_status', expect: {} });
var callSetEnabled = rpc.declare({ object: 'efr32-toolbox', method: 'smarthome_set_enabled', params: ['enabled'], expect: {} });
var callSkipHomekit = rpc.declare({ object: 'efr32-toolbox', method: 'smarthome_skip_homekit', params: ['skip'], expect: {} });
var callBtToggle = rpc.declare({ object: 'efr32-toolbox', method: 'smarthome_bt_toggle', params: ['enabled'], expect: {} });
var callBtScan = rpc.declare({ object: 'efr32-toolbox', method: 'smarthome_bt_scan', expect: {} });
var callDeploy = rpc.declare({ object: 'efr32-toolbox', method: 'smarthome_deploy', params: ['mode', 'mirror', 'proxy_name', 'proxy_port'], expect: {} });
var callSyncProxies = rpc.declare({ object: 'efr32-toolbox', method: 'smarthome_sync_proxies', expect: {} });
var callSyncHomekit = rpc.declare({ object: 'efr32-toolbox', method: 'smarthome_sync_homekit', expect: {} });
var callResetHomekit = rpc.declare({ object: 'efr32-toolbox', method: 'smarthome_reset_homekit', expect: {} });
var callAction = rpc.declare({ object: 'efr32-toolbox', method: 'smarthome_action', params: ['action'], expect: {} });

var MI_MODELS = {
	'xiaomi.switch.w1': '小米智能开关（单开）',
	'xiaomi.switch.w2': '小米智能开关（双开）',
	'xiaomi.switch.w3': '小米智能开关（三开）',
	'xiaomi.switch.2wpro2': '小米智能开关 Pro（双开）',
	'xiaomi.switch.2wpro3': '小米智能开关 Pro（三开）',
	'xiaomi.switch.l1': '小米智能开关（单火单开）',
	'xiaomi.switch.l2': '小米智能开关（单火双开）',
	'xiaomi.motion.pir1': '小米人体传感器',
	'xiaomi.sensor_ht.mini': '米家温湿度计 3 mini',
	'xiaomi.remote.mcn002': '小米无线开关',
	'ihealth.bpm.bpx1': '九安血压计（蓝牙）',
	'yeelink.light': 'Yeelight 智能灯'
};

function friendlyBleName(name) {
	if (!name) return { label: '未知蓝牙设备', isMi: false };
	for (var k in MI_MODELS) {
		if (name.indexOf(k) === 0) return { label: MI_MODELS[k], isMi: true };
	}
	if (/^(xiaomi|mi|mijia|yeelink|lumi|qingping|linp)/i.test(name)) {
		return { label: name, isMi: true };
	}
	return { label: name, isMi: false };
}

function signalBars(rssi) {
	var lvl = 0;
	if (typeof rssi === 'number') {
		if (rssi >= -55) lvl = 4;
		else if (rssi >= -70) lvl = 3;
		else if (rssi >= -85) lvl = 2;
		else lvl = 1;
	}
	var bars = [];
	for (var i = 1; i <= 4; i++)
		bars.push(E('span', { 'class': 'w4-ble-bar' + (i <= lvl ? ' on' : ''), style: 'height:' + (3 + i * 2) + 'px' }));
	return E('span', { 'class': 'w4-ble-bars', title: (typeof rssi === 'number') ? (rssi + ' dBm') : '信号未知' }, bars);
}

function parseDeployStage(logText) {
	var t = logText || '';
	if (/4\/4|全部完成|已启动/.test(t)) return { pct: 92, label: '4/4 正在释放预装插件并启动智能中枢...' };
	if (/3\/4|Home Assistant/i.test(t)) return { pct: 66, label: '3/4 正在离线导入 Home Assistant 智能中枢镜像...' };
	if (/2\/4|蓝牙 Mesh/i.test(t)) return { pct: 38, label: '2/4 正在离线导入蓝牙 Mesh 2.0 代理镜像...' };
	return { pct: 15, label: '1/4 正在校验离线安装包并准备底层环境...' };
}

function copyText(text) {
	if (navigator.clipboard && navigator.clipboard.writeText) {
		navigator.clipboard.writeText(text).then(function() {
			ui.addNotification(null, E('p', '已复制：' + text), 'info');
		});
	} else {
		var ta = document.createElement('textarea');
		ta.value = text;
		document.body.appendChild(ta);
		ta.select();
		document.execCommand('copy');
		document.body.removeChild(ta);
		ui.addNotification(null, E('p', '已复制：' + text), 'info');
	}
}

function domReplace(parent, nodes) {
	while (parent.firstChild) parent.removeChild(parent.firstChild);
	for (var i = 0; i < nodes.length; i++) {
		if (nodes[i]) parent.appendChild(nodes[i]);
	}
}

function statusPill(text, cls) {
	return E('span', { 'class': 'w4-pill ' + cls }, [
		E('span', { 'class': 'w4-dot' }),
		text
	]);
}

function injectStyles() {
	if (document.getElementById('efr32-sh4-css')) return;
	var st = document.createElement('style');
	st.id = 'efr32-sh4-css';
	st.textContent = [
		'.w4-wrap{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","PingFang SC","Helvetica Neue",sans-serif;max-width:980px;margin:0 auto;padding:10px 6px 44px;color:#1d1d1f;box-sizing:border-box}',
		'.w4-wrap *,.w4-wrap *::before,.w4-wrap *::after{box-sizing:border-box}',
		/* Top Fixed Header */
		'.w4-topbar{display:flex;align-items:center;justify-content:space-between;gap:16px;background:rgba(255,255,255,.95);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border:1px solid rgba(0,0,0,.07);border-radius:20px;padding:16px 22px;margin-bottom:18px;box-shadow:0 4px 18px rgba(0,0,0,.04)}',
		'.w4-title{font-size:20px;font-weight:700;letter-spacing:-.3px;color:#1d1d1f;margin:0;line-height:1.25}',
		'.w4-sub{font-size:13px;color:#6e6e73;margin:3px 0 0;line-height:1.4}',
		'.w4-top-right{display:flex;align-items:center;gap:12px;flex-shrink:0}',
		/* iOS Switch */
		'.w4-switch{position:relative;display:inline-block;width:50px;height:30px;cursor:pointer;flex-shrink:0}',
		'.w4-switch input{opacity:0;width:0;height:0;position:absolute}',
		'.w4-slider{position:absolute;inset:0;background:#d1d1d6;border-radius:999px;transition:background .22s ease}',
		'.w4-slider::before{content:"";position:absolute;width:24px;height:24px;left:3px;top:3px;background:#fff;border-radius:50%;box-shadow:0 2px 5px rgba(0,0,0,.22);transition:transform .22s cubic-bezier(.34,1.56,.64,1)}',
		'.w4-switch input:checked + .w4-slider{background:#34c759}',
		'.w4-switch input:checked + .w4-slider::before{transform:translateX(20px)}',
		/* Base Card */
		'.w4-card{background:#fff;border:1px solid rgba(0,0,0,.07);border-radius:22px;padding:24px 26px;box-shadow:0 6px 24px rgba(0,0,0,.045);margin-bottom:18px}',
		'.w4-center-card{text-align:center;padding:44px 26px}',
		/* Pill Buttons */
		'.w4-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:999px !important;padding:0 18px !important;height:38px;font-size:13px !important;font-weight:600 !important;border:none !important;cursor:pointer;transition:all .16s ease;text-decoration:none !important;line-height:1 !important;white-space:nowrap;box-shadow:none !important}',
		'.w4-btn-sm{height:32px;padding:0 14px !important;font-size:12px !important}',
		'.w4-btn-lg{height:42px;padding:0 24px !important;font-size:14px !important}',
		'.w4-btn:hover{filter:brightness(.95);transform:translateY(-.5px)}',
		'.w4-btn:active{transform:scale(.97)}',
		'.w4-btn:disabled{opacity:.5;cursor:not-allowed;transform:none}',
		'.w4-btn-blue{background:#0071e3 !important;color:#ffffff !important}',
		'.w4-btn-green{background:#28a745 !important;color:#ffffff !important}',
		'.w4-btn-gray{background:#f2f2f7 !important;color:#1d1d1f !important}',
		'.w4-btn-red{background:#ff3b30 !important;color:#ffffff !important}',
		'.w4-btn-link{background:transparent !important;color:#6e6e73 !important;padding:0 10px !important}',
		'.w4-btn-link:hover{color:#1d1d1f !important;filter:none;transform:none}',
		/* Status Pill */
		'.w4-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap;flex-shrink:0}',
		'.w4-st-ok{background:#e8f8ed;color:#1b873f}',
		'.w4-st-warn{background:#fff4e5;color:#b25000}',
		'.w4-st-off{background:#f2f2f7;color:#8e8e93}',
		'.w4-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex-shrink:0}',
		'.w4-st-ok .w4-dot{background:#34c759;box-shadow:0 0 0 3px rgba(52,199,89,.24)}',
		'.w4-st-warn .w4-dot{background:#ff9500;box-shadow:0 0 0 3px rgba(255,149,0,.22)}',
		'.w4-st-off .w4-dot{background:#aeaeb2}',
		/* Welcome Role Picker */
		'.w4-role-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin:20px 0}',
		'@media(max-width:720px){.w4-role-grid{grid-template-columns:1fr}}',
		'.w4-role{border:2px solid #e5e5ea;border-radius:18px;padding:20px;cursor:pointer;background:#fafafa;transition:all .16s;display:flex;flex-direction:column;gap:8px}',
		'.w4-role:hover{border-color:#0071e3}',
		'.w4-role.active{border-color:#0071e3;background:#f0f7ff;box-shadow:0 4px 16px rgba(0,113,227,.1)}',
		'.w4-role-head{display:flex;align-items:center;justify-content:space-between;gap:8px}',
		'.w4-role-t{font-size:16px;font-weight:700;color:#1d1d1f}',
		'.w4-role-tag{font-size:11px;font-weight:600;padding:3px 10px;border-radius:999px;background:#e5f1ff;color:#0071e3}',
		'.w4-role-tag-g{background:#e8f8ed;color:#1b873f}',
		'.w4-role-d{font-size:13px;color:#515154;line-height:1.6}',
		'.w4-deploy-bar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding-top:16px;border-top:1px solid #f0f0f5}',
		'.w4-select{border:1px solid #d2d2d7 !important;border-radius:999px !important;padding:0 16px !important;height:38px !important;font-size:13px !important;background:#fff !important;color:#1d1d1f !important;min-width:210px}',
		/* Progress bar */
		'.w4-prog-track{width:100%;height:10px;background:#e5e5ea;border-radius:999px;overflow:hidden;margin:16px 0 10px}',
		'.w4-prog-fill{height:100%;background:linear-gradient(90deg,#0071e3,#34c759);border-radius:999px;transition:width .5s ease}',
		'.w4-log{background:#1c1c1e;color:#e5e5ea;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.55;padding:14px 16px;border-radius:14px;max-height:200px;overflow:auto;white-space:pre-wrap;margin-top:12px;text-align:left}',
		/* Proxy Ready Metrics */
		'.w4-metric-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:20px 0}',
		'@media(max-width:720px){.w4-metric-row{grid-template-columns:1fr}}',
		'.w4-metric{background:#f5f5f7;border-radius:14px;padding:14px 16px;text-align:center}',
		'.w4-metric-k{font-size:12px;color:#86868b;margin-bottom:4px}',
		'.w4-metric-v{font-size:14px;font-weight:700;color:#1d1d1f}',
		/* 4-Step Wizard */
		'.w4-stepper{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:20px}',
		'@media(max-width:720px){.w4-stepper{grid-template-columns:repeat(2,minmax(0,1fr))}}',
		'.w4-step{display:flex;align-items:center;gap:9px;padding:11px 14px;border-radius:14px;border:1.5px solid #e5e5ea;background:#fafafa;cursor:pointer;transition:all .15s}',
		'.w4-step.active{border-color:#0071e3;background:#f0f7ff}',
		'.w4-step.done{border-color:#b7ebc4;background:#f2fbf4}',
		'.w4-step-n{width:24px;height:24px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;flex-shrink:0;background:#e5e5ea;color:#6e6e73}',
		'.w4-step.active .w4-step-n{background:#0071e3;color:#fff}',
		'.w4-step.done .w4-step-n{background:#34c759;color:#fff}',
		'.w4-step-l{font-size:13px;font-weight:600;color:#1d1d1f;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
		'.w4-focus-box{background:#f8f9fb;border:1px solid rgba(0,0,0,.06);border-radius:18px;padding:24px 26px}',
		'.w4-focus-h{font-size:18px;font-weight:700;color:#1d1d1f;margin:0 0 8px}',
		'.w4-focus-p{font-size:14px;color:#515154;line-height:1.7;margin:0 0 20px}',
		'.w4-auto-hint{font-size:12px;color:#86868b;margin-left:10px}',
		/* HomeKit QR Split Layout */
		'.w4-qr-grid{display:grid;grid-template-columns:240px 1fr;gap:24px;align-items:center}',
		'@media(max-width:720px){.w4-qr-grid{grid-template-columns:1fr}}',
		'.w4-qr-card{background:#fff;border:1px solid rgba(0,0,0,.08);border-radius:18px;padding:16px;text-align:center;box-shadow:0 4px 14px rgba(0,0,0,.05)}',
		'.w4-qr-img{width:196px;height:196px;display:block;margin:0 auto;border-radius:8px}',
		'.w4-pin-box{margin-top:10px;display:inline-flex;align-items:center;gap:8px;background:#f5f5f7;border:1.5px solid #1d1d1f;border-radius:10px;padding:6px 14px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:17px;font-weight:800;letter-spacing:1.5px;color:#1d1d1f}',
		'.w4-app-box{background:#fff;border:1px solid rgba(0,0,0,.07);border-radius:14px;padding:14px 16px;margin-top:14px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}',
		'.w4-url-code{font-family:ui-monospace,monospace;font-size:13px;font-weight:700;color:#0071e3}',
		/* Daily Clean 2-Card Dashboard */
		'.w4-dash-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin-bottom:18px;align-items:stretch}',
		'@media(max-width:760px){.w4-dash-grid{grid-template-columns:1fr}}',
		'.w4-dash-card{background:#fff;border:1px solid rgba(0,0,0,.07);border-radius:22px;padding:22px 24px;box-shadow:0 6px 24px rgba(0,0,0,.045);display:flex;flex-direction:column;height:100%}',
		'.w4-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:16px;flex-wrap:nowrap}',
		'.w4-card-t{font-size:16px;font-weight:700;color:#1d1d1f;margin:0;white-space:nowrap}',
		'.w4-kpi-row{display:flex;align-items:baseline;gap:10px;margin-bottom:14px}',
		'.w4-kpi-num{font-size:34px;font-weight:800;letter-spacing:-1px;color:#1d1d1f;line-height:1}',
		'.w4-kpi-lbl{font-size:13px;color:#6e6e73;font-weight:600}',
		'.w4-node-list{display:flex;flex-direction:column;gap:8px;margin-bottom:16px;flex:1}',
		'.w4-node-row{display:flex;align-items:center;justify-content:space-between;background:#f5f5f7;border-radius:12px;padding:10px 14px;font-size:13px}',
		'.w4-node-left{display:flex;align-items:center;gap:8px;font-weight:600;color:#1d1d1f}',
		'.w4-node-tag{font-size:11px;font-weight:600;color:#6e6e73}',
		'.w4-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:auto;padding-top:8px}',
		/* Sub-page Tabs */
		'.w4-tabs{display:flex;gap:4px;margin:0 0 18px;padding:4px;background:#eef0f4;border-radius:12px;width:fit-content;max-width:100%}',
		'.w4-tab{border:0;background:transparent;color:#6e6e73;font-size:13px;font-weight:600;padding:8px 18px;border-radius:9px;cursor:pointer;white-space:nowrap}',
		'.w4-tab-on{background:#fff;color:#1d1d1f;box-shadow:0 1px 4px rgba(0,0,0,.08)}',
		'.w4-adv-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-items:stretch}',
		'@media(max-width:860px){.w4-adv-grid{grid-template-columns:1fr}}',
		'.w4-adv-card{background:#fff;border:1px solid rgba(0,0,0,.07);border-radius:18px;padding:16px 18px;display:flex;flex-direction:column;height:100%;box-shadow:0 2px 12px rgba(0,0,0,.03)}',
		'.w4-kv-list{display:flex;flex-direction:column;gap:7px;margin-bottom:14px;flex:1}',
		'.w4-kv{display:flex;justify-content:space-between;gap:8px;font-size:12px;line-height:1.4}',
		'.w4-k{color:#86868b;white-space:nowrap}',
		'.w4-v{color:#1d1d1f;font-weight:600;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
		/* BLE Scan Grid */
		'.w4-ble-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px;margin-top:14px}',
		'.w4-ble-item{background:#f5f5f7;border-radius:12px;padding:10px 12px}',
		'.w4-ble-top{display:flex;align-items:center;justify-content:space-between;gap:6px}',
		'.w4-ble-name{font-size:13px;font-weight:600;color:#1d1d1f;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
		'.w4-mi-tag{font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:#ffefe5;color:#ff6900;flex-shrink:0}',
		'.w4-ble-mac{font-size:11px;color:#86868b;font-family:ui-monospace,monospace;margin-top:2px}',
		/* BLE scan details + merged Bluetooth status */
		'.w4-ble-line{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:7px}',
		'.w4-ble-rssi{font-size:11px;font-weight:700;font-family:ui-monospace,monospace;color:#1d1d1f}',
		'.w4-ble-bars{display:inline-flex;align-items:flex-end;gap:2px;height:11px}',
		'.w4-ble-bar{width:3px;background:#d2d2d7;border-radius:1px}',
		'.w4-ble-bar.on{background:#34c759}',
		'.w4-ble-badge{display:inline-block;font-size:10px;font-weight:700;padding:2px 6px;border-radius:999px;background:#e8f5ec;color:#1a7f37;margin-top:6px}',
		'.w4-ble-badge.conn{background:#e5f0ff;color:#0066cc}',
		'.w4-ble-meta{font-size:10px;color:#86868b;margin-top:5px;line-height:1.35}',
		'.w4-scan-err{font-size:12px;color:#c0392b;background:#fff2f0;border-radius:10px;padding:9px 12px;margin-top:12px}',
		'.w4-scan-sum{font-size:11px;color:#86868b;font-weight:400;margin-left:8px}',
		'.w4-bt-log{white-space:pre-wrap;margin:10px 0 0;padding:9px 11px;border-radius:10px;background:#f5f5f7;color:#48484a;font-size:11px;line-height:1.45;max-height:180px;overflow:auto}',
		'.w4-ble-tip{font-size:11px;color:#86868b;margin-top:10px;line-height:1.45}'
	].join('');
	document.head.appendChild(st);
}

return view.extend({
	handleSaveApply: null,
	handleSave: null,
	handleReset: null,
	selectedMode: null,
	manualStep: null,
	forceWizard: false,
	forceRolePick: false,
	activeTab: 'overview',
	showDeployLog: false,
	showQrModal: false,
	lastScanDevices: null,
	lastScanError: null,
	lastScanDuration: 0,
	showBtLog: false,
	selectedFile: null,
	uploading: false,
	uploadCancel: false,
	uploadPct: 0,
	uploadSpeed: '',
	uploadDetail: '',

	load: function() {
		return callStatus();
	},

	render: function(data) {
		injectStyles();
		this.rootEl = E('div', { 'class': 'w4-wrap' });
		this.renderContent(data);

		var self = this;
		poll.add(function() {
			return callStatus().then(function(d) {
				self.renderContent(d);
			});
		}, 3);

		return this.rootEl;
	},

	renderQrWidget: function(wiz) {
		if (wiz.homekit_qr_svg) {
			var src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(wiz.homekit_qr_svg);
			return E('div', { 'class': 'w4-qr-card' }, [
				E('img', { 'class': 'w4-qr-img', src: src, alt: 'Apple HomeKit QR Code' }),
				wiz.homekit_pin ? E('div', { 'class': 'w4-pin-box' }, [
					E('span', { style: 'font-size:13px' }, '⌂'),
					wiz.homekit_pin
				]) : ''
			]);
		}
		return E('div', { 'class': 'w4-qr-card', style: 'padding:36px 16px' }, [
			E('div', { style: 'font-size:13px;font-weight:600;color:#1d1d1f;margin-bottom:6px' }, '正在生成苹果家庭配对码...'),
			E('div', { style: 'font-size:12px;color:#86868b;line-height:1.5' }, '中枢启动完成后（约 15~30 秒）将自动在此显示二维码，无需刷新页面。')
		]);
	},

	renderContent: function(data) {
		var self = this;
		this.lastData = data;
		var enabled = (data && data.enabled !== false);
		var bt = (data && data.bt) || {};
		var dk = (data && data.docker) || {};
		var cfg = (data && data.config) || {};
		var sys = (data && data.system) || {};
		var dep = (data && data.deploy) || {};
		var wiz = (data && data.wizard) || {};
		var proxies = (data && data.ha_proxies) || [];

		var haRunning = dk.ha_state === 'running';
		var haPresent = dk.ha_state && dk.ha_state !== 'absent';
		var proxyRunning = dk.proxy_state === 'running';
		var proxyPresent = dk.proxy_state && dk.proxy_state !== 'absent';
		var isDeploying = dep.state === 'running';
		var lanIp = cfg.lan_ip || '192.168.30.1';
		var haUrl = dk.ha_url || ('http://' + lanIp + ':8123');

		var isDeployed = (cfg.mode === 'proxy') ? proxyPresent : haPresent;
		var deployFailed = (dep.state === 'error' || dep.state === 'failed');
		if (!this.selectedMode) this.selectedMode = (cfg.mode === 'proxy') ? 'proxy' : 'hub';

		// Subtitle summary
		var subText = '内置蓝牙 5.3 · 小米 Mesh 2.0 本地控灯 · 苹果家庭桥接';
		if (!enabled) {
			subText = '已关闭 · 蓝牙与后台容器均已停止，零内存占用';
		} else if (isDeploying) {
			subText = '正在部署智能家居运行环境...';
		} else if (cfg.mode === 'proxy' && proxyRunning) {
			subText = '蓝牙扩展节点运行中 · 约占 24 MB 内存 · 已自动接入主中枢';
		} else if (haRunning) {
			subText = '主中枢运行中 · 全屋 ' + (proxies.length || 1) + ' 台蓝牙节点 · 已归类 ' + (wiz.homekit_count || 0) + ' 台核心设备';
		}

		var children = [];

		/* === 0. Global Top Bar === */
		var masterChk = E('input', {
			type: 'checkbox',
			checked: enabled ? 'checked' : null,
			change: function(ev) {
				var on = ev.target.checked;
				ev.target.disabled = true;
				ui.addNotification(null, E('p', on ? '正在开启智能家居中枢...' : '正在关闭智能家居中枢并释放资源...'), 'info');
				callSetEnabled(on).then(function() { return callStatus(); }).then(function(d) { self.renderContent(d); });
			}
		});

		children.push(E('div', { 'class': 'w4-topbar' }, [
			E('div', {}, [
				E('h2', { 'class': 'w4-title' }, '智能家居中枢'),
				E('p', { 'class': 'w4-sub' }, subText)
			]),
			E('div', { 'class': 'w4-top-right' }, [
				E('label', { 'class': 'w4-switch', title: '启用或关闭智能家居中枢' }, [
					masterChk,
					E('span', { 'class': 'w4-slider' })
				])
			])
		]));

		/* === Sub-page Navigation (one main menu, multiple sub-pages) === */
		children.push(E('div', { 'class': 'w4-tabs' }, [
			[ 'overview', '总览' ],
			[ 'bt', '蓝牙 5.3' ],
			[ 'ops', '高级设置' ]
		].map(function(t) {
			return E('button', {
				'class': 'w4-tab' + (self.activeTab === t[0] ? ' w4-tab-on' : ''),
				click: function() { self.activeTab = t[0]; self.renderContent(self.lastData || data); }
			}, t[1]);
		})));

		/* === OFF State === */
		if (!enabled) {
			children.push(E('div', { 'class': 'w4-card w4-center-card' }, [
				E('h3', { style: 'font-size:18px;font-weight:700;margin:0 0 8px' }, '智能家居中枢已关闭'),
				E('p', { style: 'font-size:13px;color:#6e6e73;margin:0 0 22px' }, '内置蓝牙芯片与后台容器已全部停止，当前零后台资源占用。'),
				E('button', {
					'class': 'w4-btn w4-btn-blue w4-btn-lg',
					click: function() {
						callSetEnabled(true).then(function() { return callStatus(); }).then(function(d) { self.renderContent(d); });
					}
				}, '开启智能家居中枢')
			]));
			domReplace(this.rootEl, children);
			return;
		}

		/* === STATE A: Welcome Role Picker / Uploading / Deploying === */
		if (!isDeployed || this.forceRolePick || isDeploying || this.uploading) {
			if (this.uploading) {
				children.push(E('div', { 'class': 'w4-card' }, [
					E('div', { 'class': 'w4-card-head' }, [
						E('h3', { 'class': 'w4-card-t' }, '正在分片上传离线安装包（支持断点续传）'),
						statusPill(this.uploadPct + '%', 'w4-st-warn')
					]),
					E('div', { style: 'font-size:14px;font-weight:600;color:#1d1d1f' },
						(this.uploadDetail || ('正在流式写入 eMMC：' + this.uploadPct + '%')) + (this.uploadSpeed ? (' · ' + this.uploadSpeed) : '')),
					E('div', { 'class': 'w4-prog-track' }, [
						E('div', { 'class': 'w4-prog-fill', style: 'width:' + this.uploadPct + '%' })
					]),
					E('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px' }, [
						E('span', { style: 'font-size:12px;color:#86868b' }, '每 8 MB 自动分片校验并落盘 eMMC，若网络波动会自动重试；中断后重新选同一文件可断点续传。'),
						E('button', {
							'class': 'w4-btn w4-btn-gray w4-btn-sm',
							click: function() { self.uploadCancel = true; }
						}, '暂停 / 取消')
					])
				]));
			} else if (isDeploying) {
				var stg = parseDeployStage(dep.log);
				children.push(E('div', { 'class': 'w4-card' }, [
					E('div', { 'class': 'w4-card-head' }, [
						E('h3', { 'class': 'w4-card-t' }, '正在离线解压部署，请稍候 1~2 分钟'),
						statusPill('离线安装中', 'w4-st-warn')
					]),
					E('div', { style: 'font-size:14px;font-weight:600;color:#1d1d1f' }, stg.label),
					E('div', { 'class': 'w4-prog-track' }, [
						E('div', { 'class': 'w4-prog-fill', style: 'width:' + stg.pct + '%' })
					]),
					E('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, [
						E('span', { style: 'font-size:12px;color:#86868b' }, '安装完成后会自动清理安装包释放空间并进入下一步引导'),
						E('button', {
							'class': 'w4-btn w4-btn-link w4-btn-sm',
							click: function() { self.showDeployLog = !self.showDeployLog; self.renderContent(data); }
						}, this.showDeployLog ? '隐藏详细日志 ▴' : '查看详细日志 ▾')
					]),
					this.showDeployLog ? E('pre', { 'class': 'w4-log' }, dep.log || '准备中...') : ''
				]));
			} else {
				var fileInput = E('input', {
					type: 'file',
					accept: '.efr32,.tar,.gz',
					style: 'display:none',
					change: function(ev) {
						self.selectedFile = (ev.target.files && ev.target.files[0]) || null;
						self.renderContent(data);
					}
				});

				var fileLabel = self.selectedFile
					? (self.selectedFile.name + ' (' + (self.selectedFile.size / 1048576).toFixed(1) + ' MB)')
					: '尚未选择文件（支持 .efr32 / .tar.gz 离线包）';

				children.push(E('div', { 'class': 'w4-card' }, [
					E('div', { 'class': 'w4-card-head', style: 'margin-bottom:6px' }, [
						E('h3', { 'class': 'w4-card-t', style: 'font-size:18px' }, '选择角色并上传离线扩展包'),
						this.forceRolePick ? E('button', {
							'class': 'w4-btn w4-btn-gray w4-btn-sm',
							click: function() { self.forceRolePick = false; self.renderContent(data); }
						}, '返回') : ''
					]),
					E('p', { style: 'font-size:13px;color:#6e6e73;margin:0' }, '本固件已预置 EFR32MG21 蓝牙 5.3 驱动。全屋只需 1 台选「主中枢」，其余子路由选「蓝牙扩展节点」，上传离线包即可免外网一键离线部署。'),
					E('div', { 'class': 'w4-role-grid' }, [
						E('div', {
							'class': 'w4-role' + (this.selectedMode === 'hub' ? ' active' : ''),
							click: function() { self.selectedMode = 'hub'; self.renderContent(data); }
						}, [
							E('div', { 'class': 'w4-role-head' }, [
								E('span', { 'class': 'w4-role-t' }, '🏠 设为主中枢'),
								E('span', { 'class': 'w4-role-tag' }, '全屋选 1 台')
							]),
							E('div', { 'class': 'w4-role-d' }, '离线导入 Home Assistant 中枢 + 蓝牙 Mesh 2.0 代理 + 米家/苹果家庭双引擎，全程零外网依赖。')
						]),
						E('div', {
							'class': 'w4-role' + (this.selectedMode === 'proxy' ? ' active' : ''),
							click: function() { self.selectedMode = 'proxy'; self.renderContent(data); }
						}, [
							E('div', { 'class': 'w4-role-head' }, [
								E('span', { 'class': 'w4-role-t' }, '📡 设为蓝牙扩展节点'),
								E('span', { 'class': 'w4-role-tag w4-role-tag-g' }, '子路由专用 · 仅 24MB')
							]),
							E('div', { 'class': 'w4-role-d' }, '仅导入轻量蓝牙代理放大房间蓝牙信号，主中枢自动接管，部署完即结束，无需注册与扫码。')
						])
					]),
					E('div', { 'class': 'w4-deploy-bar' }, [
						fileInput,
						E('div', { style: 'display:flex;align-items:center;gap:10px;flex-wrap:wrap' }, [
							E('button', {
								'class': 'w4-btn w4-btn-gray',
								click: function() { fileInput.click(); }
							}, '选择离线安装包 (.efr32)'),
							E('span', { style: 'font-size:12px;color:#515154;font-weight:600' }, fileLabel)
						]),
						E('button', {
							'class': 'w4-btn w4-btn-blue w4-btn-lg',
							disabled: self.selectedFile ? null : 'disabled',
							click: function() {
								if (!self.selectedFile) return;
								var file = self.selectedFile;
								var mode = self.selectedMode;
								var proxyName = cfg.proxy_name || '';
								var CHUNK = 8 * 1024 * 1024;
								var fid = String(file.size) + '_' + String(file.lastModified || 0);
								var sid = (typeof rpc.getSessionID === 'function' && rpc.getSessionID()) || (window.L && L.env && L.env.sessionid) || '';
								var sidQ = '&sid=' + encodeURIComponent(sid);
								var totalMb = (file.size / 1048576).toFixed(1);

								self.uploading = true;
								self.uploadCancel = false;
								self.uploadPct = 0;
								self.uploadSpeed = '';
								self.uploadDetail = '正在检查断点续传进度...';
								self.forceRolePick = false;
								self.renderContent(data);

								function apiReq(method, url, body, onProg) {
									return new Promise(function(resolve, reject) {
										var xhr = new XMLHttpRequest();
										xhr.open(method, url, true);
										xhr.timeout = 45000;
										if (body) xhr.setRequestHeader('Content-Type', 'application/octet-stream');
										if (onProg && xhr.upload) xhr.upload.onprogress = onProg;
										xhr.onload = function() {
											try {
												var j = JSON.parse(xhr.responseText || '{}');
												if (xhr.status >= 200 && xhr.status < 300 && j.ok) resolve(j);
												else reject(new Error(j.error || ('HTTP ' + xhr.status)));
											} catch (e) {
												reject(new Error('响应解析失败 (HTTP ' + xhr.status + ')'));
											}
										};
										xhr.onerror = function() { reject(new Error('网络波动')); };
										xhr.ontimeout = function() { reject(new Error('分片超时')); };
										xhr.send(body || null);
									});
								}

								function sleepMs(ms) {
									return new Promise(function(r) { setTimeout(r, ms); });
								}

								(async function() {
									try {
										var pr = await apiReq('GET', '/cgi-bin/efr32-smarthome-upload?action=probe&fid=' + encodeURIComponent(fid) + sidQ);
										var offset = Number(pr.offset || 0);
										if (offset > file.size) offset = 0;
										var startOffset = offset;
										var tStart = Date.now();
										if (offset > 0) {
											self.uploadPct = Math.round((offset / file.size) * 100);
											self.uploadDetail = '检测到断点，从 ' + (offset / 1048576).toFixed(1) + ' / ' + totalMb + ' MB 继续续传...';
											self.renderContent(data);
										}

										while (offset < file.size) {
											if (self.uploadCancel) {
												throw new Error('已暂停上传（断点已保存在路由器，下次选同一文件可继续续传）');
											}
											var end = Math.min(file.size, offset + CHUNK);
											var slice = file.slice(offset, end);
											var tries = 0;
											var res = null;
											while (tries < 5) {
												try {
													var curBase = offset;
													res = await apiReq(
														'POST',
														'/cgi-bin/efr32-smarthome-upload?action=chunk&fid=' + encodeURIComponent(fid) + '&offset=' + curBase + sidQ,
														slice,
														function(ev) {
															if (!ev.lengthComputable) return;
															var doneBytes = curBase + ev.loaded;
															self.uploadPct = Math.min(99, Math.round((doneBytes / file.size) * 100));
															var sec = Math.max(0.2, (Date.now() - tStart) / 1000);
															self.uploadSpeed = ((doneBytes - startOffset) / 1048576 / sec).toFixed(1) + ' MB/s';
															self.uploadDetail = '已传 ' + (doneBytes / 1048576).toFixed(1) + ' / ' + totalMb + ' MB';
															self.renderContent(data);
														}
													);
													break;
												} catch (err) {
													tries++;
													if (tries >= 5) throw err;
													self.uploadDetail = '网络波动，正在自动重试当前分片（第 ' + tries + '/5 次）...';
													self.renderContent(data);
													await sleepMs(1500);
													try {
														var rp = await apiReq('GET', '/cgi-bin/efr32-smarthome-upload?action=probe&fid=' + encodeURIComponent(fid) + sidQ);
														if (rp && typeof rp.offset === 'number' && rp.offset <= file.size) {
															offset = rp.offset;
															end = Math.min(file.size, offset + CHUNK);
															slice = file.slice(offset, end);
														}
													} catch (e2) {}
												}
											}
											offset = (res && typeof res.offset === 'number') ? res.offset : end;
											self.uploadPct = Math.min(99, Math.round((offset / file.size) * 100));
											self.uploadDetail = '已传 ' + (offset / 1048576).toFixed(1) + ' / ' + totalMb + ' MB';
											self.renderContent(data);
										}

										self.uploadPct = 100;
										self.uploadDetail = '上传完毕，正在校验离线包并启动部署...';
										self.renderContent(data);
										await apiReq('POST', '/cgi-bin/efr32-smarthome-upload?action=finish&mode=' + encodeURIComponent(mode) + '&proxy_name=' + encodeURIComponent(proxyName) + sidQ);
										self.uploading = false;
										self.selectedFile = null;
										ui.addNotification(null, E('p', '离线包上传校验通过，已开始离线部署！'), 'info');
									} catch (e) {
										self.uploading = false;
										ui.addNotification(null, E('p', '上传暂停/失败：' + (e && e.message ? e.message : e) + '（再次点击上传可自动断点续传）'), 'warning');
									}
									callStatus().then(function(d) { self.renderContent(d); });
								})();
							}
						}, this.selectedMode === 'hub' ? '上传并离线部署主中枢' : '上传并部署蓝牙扩展节点')
					]),
					E('p', { style: 'font-size:12px;color:#86868b;margin:12px 0 0' }, '提示：离线包为包含 homeassistant.tar.gz / ble-proxy.tar.gz / plugins.tar.gz / manifest.json 的 tar 归档，可在无外网环境一键导入。'),
					(deployFailed && dep.log) ? E('div', { style: 'margin-top:14px;background:#fff2f0;border:1px solid #ffccc7;border-radius:14px;padding:12px 14px' }, [
						E('div', { style: 'font-size:13px;font-weight:700;color:#cf1322;margin-bottom:6px' }, '上次离线部署未完成，请查看以下日志：'),
						E('pre', { 'class': 'w4-log', style: 'margin-top:0' }, dep.log)
					]) : ''
				]));
			}
			domReplace(this.rootEl, children);
			return;
		}

		/* === STATE B: Proxy-Only Minimal Ready Screen === */
		if (cfg.mode === 'proxy' && !haPresent) {
			children.push(E('div', { 'class': 'w4-card' }, [
				E('div', { 'class': 'w4-card-head' }, [
					E('h3', { 'class': 'w4-card-t', style: 'font-size:18px' }, '本机蓝牙信号扩展已生效'),
					proxyRunning ? statusPill('运行中 · :6053', 'w4-st-ok') : statusPill('已停止', 'w4-st-warn')
				]),
				E('div', { 'class': 'w4-metric-row' }, [
					E('div', { 'class': 'w4-metric' }, [ E('div', { 'class': 'w4-metric-k' }, '内置蓝牙芯片'), E('div', { 'class': 'w4-metric-v' }, bt.up ? '在线 (BLE 5.3)' : '未启动') ]),
					E('div', { 'class': 'w4-metric' }, [ E('div', { 'class': 'w4-metric-k' }, '本机代理地址'), E('div', { 'class': 'w4-metric-v' }, dk.proxy_addr || (lanIp + ':6053')) ]),
					E('div', { 'class': 'w4-metric' }, [ E('div', { 'class': 'w4-metric-k' }, '资源占用'), E('div', { 'class': 'w4-metric-v' }, '约 24 MB 内存') ])
				]),
				E('p', { style: 'font-size:13px;color:#515154;line-height:1.65;margin:0 0 18px' }, '主中枢会自动发现并接管本机的蓝牙信号覆盖，本机无需创建账号、无需扫码。日常控制设备或扫码接入苹果家庭，请前往主中枢的路由器后台。'),
				E('div', { 'class': 'w4-actions' }, [
					!proxyRunning ? E('button', {
						'class': 'w4-btn w4-btn-blue',
						click: function() { callAction('start_proxy').then(function() { return callStatus(); }).then(function(d) { self.renderContent(d); }); }
					}, '启动蓝牙代理') : '',
					E('button', {
						'class': 'w4-btn w4-btn-gray',
						click: function() { self.forceRolePick = true; self.renderContent(data); }
					}, '切换本机角色')
				])
			]));
		} else {
			/* === STATE C: Hub Mode (C1 4-Step Wizard OR C2 Clean 2-Card Dashboard) === */
			var st1 = !!wiz.ha_onboarded;
			var st2 = !!wiz.xiaomi_home_ready;
			var st3 = !!wiz.xiaomi_mesh_ready;
			var st4 = !!wiz.homekit_paired || !!wiz.skip_homekit;
			var hubAllDone = st1 && st2 && st3 && st4;

			if (!hubAllDone || this.forceWizard) {
				/* Determine current auto step */
				var autoStep = !st1 ? 1 : (!st2 ? 2 : (!st3 ? 3 : 4));
				var curStep = this.manualStep || autoStep;
				// If user finished the step they were looking at, auto-advance!
				if (this.manualStep === 1 && st1) { curStep = autoStep; this.manualStep = null; }
				if (this.manualStep === 2 && st2) { curStep = autoStep; this.manualStep = null; }
				if (this.manualStep === 3 && st3) { curStep = autoStep; this.manualStep = null; }

				var stepsInfo = [
					{ id: 1, title: '创建本地账号', done: st1 },
					{ id: 2, title: '扫码绑米家', done: st2 },
					{ id: 3, title: '扫码绑蓝牙', done: st3 },
					{ id: 4, title: '苹果家庭直扫', done: st4 }
				];

				var stepper = E('div', { 'class': 'w4-stepper' }, stepsInfo.map(function(s) {
					var cls = 'w4-step' + (curStep === s.id ? ' active' : '') + (s.done ? ' done' : '');
					return E('div', {
						'class': cls,
						click: function() { self.manualStep = s.id; self.renderContent(data); }
					}, [
						E('span', { 'class': 'w4-step-n' }, s.done ? '✓' : String(s.id)),
						E('span', { 'class': 'w4-step-l' }, s.title)
					]);
				}));

				var focusBox = null;
				if (curStep === 1) {
					focusBox = E('div', { 'class': 'w4-focus-box' }, [
						E('h4', { 'class': 'w4-focus-h' }, '第 1 步：创建本地管理员账号' + (st1 ? '（已完成 ✓）' : '')),
						E('p', { 'class': 'w4-focus-p' }, '这是保存在你家路由器本地的隐私账号（数据不上传云端）。点击下方按钮打开页面后，点「创建我的智能家居」设置好用户名和密码即可，全屋只需要建 1 次。'),
						E('div', { 'class': 'w4-actions' }, [
							E('a', { 'class': 'w4-btn w4-btn-blue w4-btn-lg', href: haUrl, target: '_blank' }, '打开中枢创建账号 ↗'),
							E('span', { 'class': 'w4-auto-hint' }, '创建完成后，本页将在 3 秒内自动进入下一步')
						])
					]);
				} else if (curStep === 2) {
					focusBox = E('div', { 'class': 'w4-focus-box' }, [
						E('h4', { 'class': 'w4-focus-h' }, '第 2 步（第 1 次扫码）：绑定小米米家账号' + (st2 ? '（已完成 ✓）' : '')),
						E('p', { 'class': 'w4-focus-p' }, '点击下方按钮直接弹出米家官方绑定窗口（无需手搜插件名），用手机米家 App 扫码登录并勾选你的家庭，即可同步家里的灯、空调、开关与传感器。'),
						E('div', { 'class': 'w4-actions' }, [
							E('a', { 'class': 'w4-btn w4-btn-blue w4-btn-lg', href: haUrl + '/_my_redirect/config_flow_start?domain=xiaomi_home', target: '_blank' }, '弹出米家扫码窗口 ↗'),
							E('span', { 'class': 'w4-auto-hint' }, '扫码完成后，本页自动跳到下一步')
						])
					]);
				} else if (curStep === 3) {
					focusBox = E('div', { 'class': 'w4-focus-box' }, [
						E('h4', { 'class': 'w4-focus-h' }, '第 3 步（第 2 次扫码）：激活本地蓝牙直控' + (st3 ? '（已完成 ✓）' : '')),
						E('p', { 'class': 'w4-focus-p' }, '点击下方按钮直接弹出蓝牙 Mesh 密钥授权窗口，用米家 App 再扫一次码。完成后路由器将自动串联全屋 SBE1V1K 蓝牙节点，并自动为您智能归类苹果家庭设备，从此断外网也能毫秒级本地控灯。'),
						E('div', { 'class': 'w4-actions' }, [
							E('a', { 'class': 'w4-btn w4-btn-blue w4-btn-lg', href: haUrl + '/_my_redirect/config_flow_start?domain=esphome_xiaomi_mesh', target: '_blank' }, '弹出蓝牙密钥扫码窗口 ↗'),
							E('span', { 'class': 'w4-auto-hint' }, '扫码完成后自动串联全屋节点并进入最后一步')
						])
					]);
				} else {
					focusBox = E('div', { 'class': 'w4-focus-box' }, [
						E('div', { 'class': 'w4-qr-grid' }, [
							this.renderQrWidget(wiz),
							E('div', {}, [
								E('h4', { 'class': 'w4-focus-h' }, '最后一步：用 iPhone 直接扫左侧二维码接入「家庭」'),
								E('p', { 'class': 'w4-focus-p', style: 'margin-bottom:14px' }, '打开 iPhone 系统自带「家庭」App → 点击右上角「+」→ 选择「添加配件」→ 直接扫左边二维码（或手动输入下方 8 位码）。本机已自动帮您将零散开关去重合并为 ' + (wiz.homekit_count || 0) + ' 个核心设备，绝不触发 150 上限！'),
								E('div', { 'class': 'w4-app-box' }, [
									E('div', {}, [
										E('div', { style: 'font-size:12px;color:#6e6e73;margin-bottom:2px' }, '手机 Home Assistant App 连接地址'),
										E('span', { 'class': 'w4-url-code' }, haUrl)
									]),
									E('button', { 'class': 'w4-btn w4-btn-gray w4-btn-sm', click: function() { copyText(haUrl); } }, '复制地址')
								]),
								E('div', { 'class': 'w4-actions', style: 'margin-top:16px' }, [
									E('button', {
										'class': 'w4-btn w4-btn-green',
										click: function(ev) {
											ev.target.disabled = true;
											ev.target.textContent = '归类中...';
											callSyncHomekit().then(function(r) {
												ev.target.disabled = false;
												ev.target.textContent = '重新智能归类设备';
												ui.addNotification(null, E('p', (r && r.ok) ? ('已智能归类 ' + r.count + ' 个核心设备') : '归类失败'), 'info');
												return callStatus();
											}).then(function(d) { self.renderContent(d); });
										}
									}, '重新智能归类设备'),
									E('button', {
										'class': 'w4-btn w4-btn-link',
										click: function() {
											callSkipHomekit(true).then(function() {
												self.forceWizard = false;
												return callStatus();
											}).then(function(d) { self.renderContent(d); });
										}
									}, '不用苹果家庭，跳过此步')
								])
							])
						])
					]);
				}

				children.push(E('div', { 'class': 'w4-card' }, [
					E('div', { 'class': 'w4-card-head', style: 'margin-bottom:14px' }, [
						E('h3', { 'class': 'w4-card-t' }, '4 步直通车配置向导'),
						hubAllDone ? E('button', {
							'class': 'w4-btn w4-btn-gray w4-btn-sm',
							click: function() { self.forceWizard = false; self.renderContent(data); }
						}, '返回日常控制台') : statusPill('跟着点 4 下即可完成', 'w4-st-warn')
					]),
					stepper,
					focusBox
				]));
			} else {
				/* === STATE C2: Daily Clean 2-Card Console === */
				var leftDash = E('div', { 'class': 'w4-dash-card' }, [
					E('div', { 'class': 'w4-card-head' }, [
						E('h3', { 'class': 'w4-card-t' }, '全屋智能与苹果家庭'),
						wiz.homekit_paired ? statusPill('苹果家庭已连接', 'w4-st-ok') : statusPill('待扫码连接家庭', 'w4-st-warn')
					]),
					E('div', { 'class': 'w4-kpi-row' }, [
						E('span', { 'class': 'w4-kpi-num' }, String(wiz.homekit_count || 0)),
						E('span', { 'class': 'w4-kpi-lbl' }, '台核心设备已智能归类')
					]),
					E('div', { 'class': 'w4-app-box', style: 'margin-top:0;margin-bottom:16px' }, [
						E('div', {}, [
							E('div', { style: 'font-size:11px;color:#86868b' }, '手机 HA App 地址'),
							E('span', { 'class': 'w4-url-code' }, haUrl)
						]),
						E('button', { 'class': 'w4-btn w4-btn-gray w4-btn-sm', click: function() { copyText(haUrl); } }, '复制')
					]),
					E('div', { 'class': 'w4-actions' }, [
						E('a', { 'class': 'w4-btn w4-btn-blue', href: haUrl, target: '_blank' }, '打开智能家居面板 ↗'),
						!wiz.homekit_paired ? E('button', {
							'class': 'w4-btn w4-btn-green',
							click: function() {
								callSkipHomekit(false).then(function() {
									self.forceWizard = true;
									self.manualStep = 4;
									return callStatus();
								}).then(function(d) { self.renderContent(d); });
							}
						}, '扫码连苹果家庭') : '',
						E('button', {
							'class': 'w4-btn w4-btn-gray',
							click: function(ev) {
								ev.target.disabled = true;
								callSyncHomekit().then(function(r) {
									ev.target.disabled = false;
									ui.addNotification(null, E('p', (r && r.ok) ? ('已刷新归类，共 ' + r.count + ' 个核心设备') : '刷新失败'), 'info');
									return callStatus();
								}).then(function(d) { self.renderContent(d); });
							}
						}, '刷新设备归类'),
						E('button', {
							'class': 'w4-btn w4-btn-gray',
							click: function(ev) {
								if (!confirm('确定重置苹果「家庭」配对并重新生成二维码？重置前请先在 iPhone 家庭设置里移除旧的 EFR32 家庭中枢。')) return;
								ev.target.disabled = true;
								ui.addNotification(null, E('p', '正在重置苹果家庭配对，约 25 秒后自动显示新二维码...'), 'info');
								callResetHomekit().then(function() {
									self.forceWizard = true;
									self.manualStep = 4;
									return callStatus();
								}).then(function(d) { self.renderContent(d); });
							}
						}, '重新配对家庭')
					])
				]);

				var nodeItems = proxies.length > 0 ? proxies.map(function(p) {
					var isLocal = (p.indexOf(lanIp + ':') === 0);
					return E('div', { 'class': 'w4-node-row' }, [
						E('div', { 'class': 'w4-node-left' }, [
							E('span', { 'class': 'w4-dot', style: 'background:#34c759;box-shadow:0 0 0 3px rgba(52,199,89,.22)' }),
							p
						]),
						E('span', { 'class': 'w4-node-tag' }, isLocal ? '主中枢 · 本机' : '蓝牙扩展节点')
					]);
				}) : [
					E('div', { 'class': 'w4-node-row', style: 'color:#86868b' }, '暂未同步节点，点击下方扫描按钮自动拉入')
				];

				var rightDash = E('div', { 'class': 'w4-dash-card' }, [
					E('div', { 'class': 'w4-card-head' }, [
						E('h3', { 'class': 'w4-card-t' }, '全屋蓝牙 AiMesh 网'),
						statusPill((proxies.length || 1) + ' 台节点在线', 'w4-st-ok')
					]),
					E('div', { 'class': 'w4-node-list' }, nodeItems),
					E('div', { 'class': 'w4-actions' }, [
						E('button', {
							'class': 'w4-btn w4-btn-green',
							click: function(ev) {
								ev.target.disabled = true;
								callSyncProxies().then(function(r) {
									ev.target.disabled = false;
									ui.addNotification(null, E('p', (r && r.ok) ? ('已同步全屋 ' + ((r.proxies && r.proxies.length) || 0) + ' 台蓝牙节点') : '同步失败'), 'info');
									return callStatus();
								}).then(function(d) { self.renderContent(d); });
							}
						}, '扫描并同步新节点'),
						E('button', {
							'class': 'w4-btn w4-btn-gray',
							click: function() { self.forceWizard = true; self.manualStep = 4; self.renderContent(data); }
						}, '打开配置向导')
					])
				]);

				children.push(E('div', { 'class': 'w4-dash-grid' }, [ leftDash, rightDash ]));
			}
		}

		/* === Sub-page: 蓝牙 5.3 (EFR32MG21) === */
		if (this.activeTab === 'bt') {
			var btRows = [
				[ '蓝牙开关', bt.enabled ? '开启' : '关闭' ],
				[ '/dev/vhci (内核 VHCI)', bt.vhci ? '存在' : '缺失' ],
				[ 'hci0 控制器', bt.hci ? '已注册' : '未出现' ],
				[ 'hci0 状态', bt.up ? 'UP RUNNING' : (bt.hci ? 'DOWN' : '-') ],
				[ 'BD Address', bt.mac || '-' ],
				[ 'cpcd', bt.cpcd ? '运行中' : '未运行' ],
				[ 'cpc-hci-bridge', bt.bridge ? '运行中' : '未运行' ],
				[ 'bluetoothd', bt.daemon ? '运行中' : '未运行' ],
				[ 'ECDH 绑定密钥', bt.key ? '已生成' : '未生成（首次启动自动创建）' ]
			];
			var advBt = E('div', { 'class': 'w4-adv-card' }, [
				E('div', { 'class': 'w4-card-head', style: 'margin-bottom:12px' }, [
					E('span', { 'class': 'w4-card-t', style: 'font-size:14px' }, '内置蓝牙 5.3（EFR32MG21）'),
					bt.up ? statusPill('hci0 在线', 'w4-st-ok') : statusPill('未启动', 'w4-st-off')
				]),
				E('div', { 'class': 'w4-kv-list' }, btRows.map(function(r) {
					return E('div', { 'class': 'w4-kv' }, [
						E('span', { 'class': 'w4-k' }, r[0]),
						E('span', { 'class': 'w4-v' }, r[1])
					]);
				})),
				E('div', { 'class': 'w4-actions' }, [
					E('button', {
						'class': 'w4-btn w4-btn-blue w4-btn-sm',
						disabled: bt.up ? null : 'disabled',
						click: function(ev) {
							ev.target.disabled = true;
							ev.target.textContent = '扫描中...';
							callBtScan().then(function(res) {
								ev.target.disabled = false;
								ev.target.textContent = '扫描周边';
								self.lastScanDevices = (res && res.devices) || [];
								self.lastScanError = (res && !res.ok) ? (res.error || '扫描失败，请检查 hci0 与 bluetoothd 状态') : null;
								self.lastScanDuration = (res && res.duration) || 0;
								self.renderContent(data);
							}).catch(function(e) {
								ev.target.disabled = false;
								ev.target.textContent = '扫描周边';
								self.lastScanError = '扫描请求失败：' + ((e && e.message) ? e.message : 'ubus 调用异常');
								self.renderContent(data);
							});
						}
					}, '扫描周边'),
					E('button', {
						'class': 'w4-btn w4-btn-gray w4-btn-sm',
						click: function() { callBtToggle(!bt.enabled).then(function() { return callStatus(); }).then(function(d) { self.renderContent(d); }); }
					}, bt.enabled ? '关闭蓝牙' : '开启蓝牙'),
					E('button', {
						'class': 'w4-btn w4-btn-gray w4-btn-sm',
						click: function() { self.showBtLog = !self.showBtLog; self.renderContent(data); }
					}, self.showBtLog ? '收起蓝牙日志 ▴' : '蓝牙日志 ▾')
				]),
				self.showBtLog ? E('pre', { 'class': 'w4-bt-log' }, bt.log || '(暂无相关日志)') : '',
				E('div', { 'class': 'w4-ble-tip' }, '链路：/dev/ttyMSM2 → CPC → cpcd → cpc-hci-bridge → /dev/vhci → hci0 → bluetoothd。首次刷机约需 10~30 秒完成 ECDH 绑定并出现 hci0；关闭蓝牙会把 EFR32 保持在复位状态。')
			]);

			children.push(advBt);
			children.push((this.lastScanDevices !== null || this.lastScanError) ? E('div', { 'class': 'w4-card', style: 'margin-top:16px' }, [
					E('div', { 'class': 'w4-card-head', style: 'margin-bottom:10px' }, [
						E('span', { 'class': 'w4-card-t', style: 'font-size:15px' }, '周边蓝牙扫描结果（共 ' + (this.lastScanDevices || []).length + ' 台）'),
						E('span', { 'class': 'w4-scan-sum' }, this.lastScanDuration ? ('耗时 ' + this.lastScanDuration + ' 秒 · 按信号强度排序') : '')
					]),
					this.lastScanError ? E('div', { 'class': 'w4-scan-err' }, this.lastScanError) : '',
					E('div', { 'class': 'w4-ble-grid' }, (this.lastScanDevices || []).slice().sort(function(a, b) {
						var ra = (typeof a.rssi === 'number') ? a.rssi : -999;
						var rb = (typeof b.rssi === 'number') ? b.rssi : -999;
						return rb - ra;
					}).map(function(d) {
						var f = friendlyBleName(d.name || d.alias);
						var svc = (d.uuids || '').split(';').filter(function(x) { return x; });
						var meta = [];
						if (svc.length) meta.push(svc.length + ' 项服务');
						if (d.manufacturer) meta.push('厂商 ' + d.manufacturer);
						if (d.appearance) meta.push(d.appearance);
						if (typeof d.txpower === 'number') meta.push('发射功率 ' + d.txpower + ' dBm');
						return E('div', { 'class': 'w4-ble-item' }, [
							E('div', { 'class': 'w4-ble-top' }, [
								E('span', { 'class': 'w4-ble-name', title: (d.name || d.alias || d.mac) }, f.label),
								f.isMi ? E('span', { 'class': 'w4-mi-tag' }, '小米') : ''
							]),
							E('div', { 'class': 'w4-ble-mac' }, d.mac),
							E('div', { 'class': 'w4-ble-line' }, [
								E('span', { 'class': 'w4-ble-rssi' }, (typeof d.rssi === 'number') ? (d.rssi + ' dBm') : '信号未知'),
								signalBars(d.rssi)
							]),
							d.connected ? E('span', { 'class': 'w4-ble-badge conn' }, '已连接') : (d.paired ? E('span', { 'class': 'w4-ble-badge' }, '已配对') : ''),
							meta.length ? E('div', { 'class': 'w4-ble-meta' }, meta.join(' · ')) : ''
						]);
					}))
				]) : '');
		}

		/* === Sub-page: 高级设置 === */
		if (this.activeTab === 'ops') {
			var advHa = E('div', { 'class': 'w4-adv-card' }, [
				E('div', { 'class': 'w4-card-head', style: 'margin-bottom:12px' }, [
					E('span', { 'class': 'w4-card-t', style: 'font-size:14px' }, 'Home Assistant'),
					haRunning ? statusPill(':8123', 'w4-st-ok') : statusPill(dk.ha_state || '未部署', 'w4-st-off')
				]),
				E('div', { 'class': 'w4-kv-list' }, [
					E('div', { 'class': 'w4-kv' }, [ E('span', { 'class': 'w4-k' }, '剩余内存'), E('span', { 'class': 'w4-v' }, (sys.mem_avail_mb || 0) + ' MB') ]),
					E('div', { 'class': 'w4-kv' }, [ E('span', { 'class': 'w4-k' }, 'eMMC 剩余'), E('span', { 'class': 'w4-v' }, ((sys.disk_avail_mb || 0) / 1024).toFixed(2) + ' GB (' + (dk.storage_driver || 'overlay2') + ')') ])
				]),
				E('div', { 'class': 'w4-actions' }, haRunning ? [
					E('button', { 'class': 'w4-btn w4-btn-gray w4-btn-sm', click: function() { callAction('restart_ha').then(function() { return callStatus(); }).then(function(d) { self.renderContent(d); }); } }, '重启'),
					E('button', { 'class': 'w4-btn w4-btn-red w4-btn-sm', click: function() { callAction('stop_ha').then(function() { return callStatus(); }).then(function(d) { self.renderContent(d); }); } }, '停止')
				] : (haPresent ? [
					E('button', { 'class': 'w4-btn w4-btn-blue w4-btn-sm', click: function() { callAction('start_ha').then(function() { return callStatus(); }).then(function(d) { self.renderContent(d); }); } }, '启动')
				] : [ E('span', { style: 'font-size:12px;color:#86868b' }, '扩展节点不安装') ]))
			]);

			var advProxy = E('div', { 'class': 'w4-adv-card' }, [
				E('div', { 'class': 'w4-card-head', style: 'margin-bottom:12px' }, [
					E('span', { 'class': 'w4-card-t', style: 'font-size:14px' }, '蓝牙 Mesh 代理'),
					proxyRunning ? statusPill(':6053', 'w4-st-ok') : statusPill(dk.proxy_state || '未部署', 'w4-st-off')
				]),
				E('div', { 'class': 'w4-kv-list' }, [
					E('div', { 'class': 'w4-kv' }, [ E('span', { 'class': 'w4-k' }, '地址'), E('span', { 'class': 'w4-v' }, dk.proxy_addr || '--') ]),
					E('div', { 'class': 'w4-kv' }, [ E('span', { 'class': 'w4-k' }, '节点名'), E('span', { 'class': 'w4-v' }, cfg.proxy_name || '--') ])
				]),
				E('div', { 'class': 'w4-actions' }, proxyRunning ? [
					E('button', { 'class': 'w4-btn w4-btn-gray w4-btn-sm', click: function() { callAction('restart_proxy').then(function() { return callStatus(); }).then(function(d) { self.renderContent(d); }); } }, '重启'),
					E('button', { 'class': 'w4-btn w4-btn-red w4-btn-sm', click: function() { callAction('stop_proxy').then(function() { return callStatus(); }).then(function(d) { self.renderContent(d); }); } }, '停止')
				] : [
					E('button', { 'class': 'w4-btn w4-btn-blue w4-btn-sm', click: function() { callAction('start_proxy').then(function() { return callStatus(); }).then(function(d) { self.renderContent(d); }); } }, '启动')
				])
			]);

			children.push(E('div', { 'class': 'w4-card', style: 'background:#f8f9fb' }, [
				E('div', { 'class': 'w4-card-head', style: 'margin-bottom:14px' }, [
					E('span', { 'class': 'w4-card-t', style: 'font-size:15px' }, '高级运维与硬件诊断'),
					E('button', {
						'class': 'w4-btn w4-btn-gray w4-btn-sm',
						click: function() { self.forceRolePick = true; self.renderContent(self.lastData || data); }
					}, '重新部署 / 切换角色')
				]),
				E('div', { 'class': 'w4-adv-grid' }, [ advHa, advProxy ])
			]));
		}

		domReplace(this.rootEl, children);
	}
});
