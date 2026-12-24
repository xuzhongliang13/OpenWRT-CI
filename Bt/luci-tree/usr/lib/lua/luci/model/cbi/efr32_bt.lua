--[[
	LuCI CBI model - EFR32MG21 Bluetooth (SBE1V1K / IPQ95XX)
	Chain: /dev/ttyMSM2 -> CPC -> cpcd -> cpc-hci-bridge -> /dev/vhci -> hci0 -> bluetoothd
	Loaded by dispatcher action {"type":"cbi","path":"efr32_bt"}
--]]

local sys = require "luci.sys"

local function trim(s)
	return (tostring(s or ""):gsub("^%s+", ""):gsub("%s+$", ""))
end

local function esc(s)
	return (tostring(s or ""):gsub("&", "&amp;"):gsub("<", "&lt;"):gsub(">", "&gt;"))
end

local function sh(cmd)
	return trim(sys.exec(cmd .. " 2>/dev/null"))
end

local function mark(ok, good, bad)
	if ok then
		return '<span style="color:#2e7d32;font-weight:bold">' .. good .. '</span>'
	end
	return '<span style="color:#c62828;font-weight:bold">' .. (bad or "异常") .. '</span>'
end

local m = Map("efr32_smarthome", translate("EFR32MG21 蓝牙"),
	translate("板载 EFR32MG21 通过 CPC 提供 BLE 控制器 hci0，由 BlueZ (bluetoothd) 接管；" ..
		"关闭开关会把 EFR32 保持在复位状态并停止 CPC / BlueZ 链路。"))

local s = m:section(NamedSection, "main", "main", translate("蓝牙开关"))
s.addremove = false

local en = s:option(Flag, "bt_enabled", translate("启用蓝牙"),
	translate("保存并应用后自动重启 efr32-bt 服务，无需手动敲命令。"))
en.rmempty = false
en.default = "1"

local st = s:option(DummyValue, "_bt_status", translate("运行状态"))
st.rawhtml = true
function st.cfgvalue(self, section)
	local vhci = sh("test -c /dev/vhci && echo ok") == "ok"
	local hci  = sh("test -d /sys/class/bluetooth/hci0 && echo ok") == "ok"
	local up   = sh("hciconfig hci0 2>/dev/null | grep -q 'UP RUNNING' && echo ok") == "ok"
	local addr = sh("hciconfig hci0 2>/dev/null | awk '/BD Address/ {print $3}'")
	local pcpd = sh("pgrep -f '[c]pcd -c /etc/cpcd/cpcd.conf' >/dev/null && echo ok") == "ok"
	local pbrg = sh("pgrep -f '[c]pc-hci-bridge' >/dev/null && echo ok") == "ok"
	local pbtd = sh("pgrep -f '[b]luetoothd' >/dev/null && echo ok") == "ok"
	local key  = sh("test -s /etc/cpcd/binding.key && echo ok") == "ok"
	local cur  = m.uci:get("efr32_smarthome", "main", "bt_enabled") or "1"

	local rows = {
		{ "配置开关 (bt_enabled)", cur == "1" and "开启" or "关闭" },
		{ "/dev/vhci (内核 VHCI)", mark(vhci, "存在", "缺失") },
		{ "hci0 控制器", mark(hci, "已注册", "未出现") },
		{ "hci0 状态", up and mark(true, "UP RUNNING") or (hci and "DOWN" or "-") },
		{ "BD Address", addr ~= "" and esc(addr) or "-" },
		{ "cpcd", mark(pcpd, "运行中", "未运行") },
		{ "cpc-hci-bridge", mark(pbrg, "运行中", "未运行") },
		{ "bluetoothd", mark(pbtd, "运行中", "未运行") },
		{ "ECDH 绑定密钥", key and mark(true, "已生成") or "未生成（首次启动自动创建）" },
	}
	local out = { '<table class="table" style="width:100%;border-collapse:collapse">' }
	for _, r in ipairs(rows) do
		out[#out + 1] = string.format(
			'<tr><td style="width:42%%;padding:3px 8px;border-bottom:1px solid #eee">%s</td>' ..
			'<td style="padding:3px 8px;border-bottom:1px solid #eee">%s</td></tr>', r[1], r[2])
	end
	out[#out + 1] = '</table>'
	out[#out + 1] = '<p style="margin:8px 0 0;color:#777;font-size:12px">' ..
		'状态在页面加载时读取一次，改动开关后请刷新本页。首次刷机后约需 10~30 秒完成 ECDH 绑定并出现 hci0。</p>'
	return table.concat(out, "\n")
end

local lg = s:option(DummyValue, "_bt_log", translate("最近日志"))
lg.rawhtml = true
function lg.cfgvalue(self, section)
	local out = sys.exec("logread 2>/dev/null | grep -iE 'efr32-bt|cpcd|cpc-hci-bridge|bluetoothd' | tail -12")
	if out == nil or trim(out) == "" then
		out = "(暂无相关日志)"
	end
	return '<pre style="white-space:pre-wrap;margin:0;font-size:12px">' .. esc(out) .. '</pre>'
end

function m.on_after_commit(self)
	-- 先把 UCI 落盘，避免 dispatcher 把 apply 委派给 XHR 后钩子读到旧值
	self.uci:commit("efr32_smarthome")
	-- 后台异步重启：首次绑定含复位与 ECDH 握手，不能阻塞 LuCI 页面响应
	sys.call("(/etc/init.d/efr32-bt restart >/dev/null 2>&1) >/dev/null 2>&1 &")
end

return m
